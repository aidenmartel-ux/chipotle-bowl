import { describe, expect, it } from 'vitest'
import { Hotbar, type ItemStack } from '../src/items/Hotbar'
import { ItemId, itemForBlock } from '../src/items/ItemRegistry'
import { RecipeId, canUseRecipe, recipeById } from '../src/items/Crafting'
import { BlockId } from '../src/world/blocks'
import { CHEST_SLOTS, SaveStore, parseSave, type SaveData } from '../src/persistence/SaveStore'

describe('chest storage', () => {
  it('crafts eight planks around an empty center only near a workbench', () => {
    const recipe = recipeById(RecipeId.Chest)!
    expect(recipe.pattern[4]).toBeNull()
    expect(canUseRecipe(recipe, false)).toBe(false)
    expect(canUseRecipe(recipe, true)).toBe(true)
    const inventory = new Hotbar()
    inventory.add(ItemId.Planks, 8)
    expect(inventory.craft(recipe)).toBe(true)
    expect(inventory.count(ItemId.Planks)).toBe(0)
    expect(inventory.count(ItemId.Chest)).toBe(1)
    expect(itemForBlock(BlockId.Chest)).toBe(ItemId.Chest)
  })

  it('moves whole stacks and single items in both directions without loss', () => {
    const inventory = new Hotbar()
    const chest: Array<ItemStack | null> = Array(CHEST_SLOTS).fill(null)
    inventory.add(ItemId.Planks, 5)
    expect(inventory.transferToContainer(chest, 0, true)).toBe(true)
    expect(chest[0]).toEqual({ item: ItemId.Planks, count: 1 })
    expect(inventory.count(ItemId.Planks)).toBe(4)
    expect(inventory.transferToContainer(chest, 0)).toBe(true)
    expect(chest[0]?.count).toBe(5)
    expect(inventory.count(ItemId.Planks)).toBe(0)
    expect(inventory.transferFromContainer(chest, 0, true)).toBe(true)
    expect(inventory.count(ItemId.Planks)).toBe(1)
    expect(chest[0]?.count).toBe(4)
    expect(inventory.transferFromContainer(chest, 0)).toBe(true)
    expect(inventory.count(ItemId.Planks)).toBe(5)
    expect(chest.every(stack => stack === null)).toBe(true)
  })

  it('rejects a full destination atomically and preserves worn tools', () => {
    const inventory = new Hotbar()
    inventory.add(ItemId.Planks, 3)
    const full: Array<ItemStack | null> = Array.from({ length: CHEST_SLOTS }, () => ({ item: ItemId.Dirt, count: 64 }))
    const before = inventory.view
    expect(inventory.transferToContainer(full, 0)).toBe(false)
    expect(inventory.view).toEqual(before)
    expect(full.every(stack => stack?.count === 64)).toBe(true)
    inventory.add(ItemId.StonePickaxe, 1)
    inventory.select(1)
    inventory.damageSelectedTool(ItemId.StonePickaxe)
    const chest: Array<ItemStack | null> = Array(CHEST_SLOTS).fill(null)
    expect(inventory.transferToContainer(chest, 1)).toBe(true)
    expect(chest[0]?.durability).toBe(131)
    expect(inventory.transferFromContainer(chest, 0)).toBe(true)
    expect(inventory.view.slots[1]?.durability).toBe(131)
    expect(inventory.transferFromContainer(chest, 0)).toBe(false)
  })

  it('validates saved contents and accepts older saves without chest data', () => {
    const inventory = new Hotbar().view
    const saved: SaveData = {
      version: 1, seed: 'storage', edits: [[-16, 19, -1, BlockId.Chest]], inventory,
      player: { x: -15.5, y: 19, z: -0.5, yaw: 0, pitch: 0 }, drops: [],
    }
    expect(parseSave(JSON.stringify(saved), 'storage')).toEqual(saved)
    saved.chests = [{ x: -16, y: 19, z: -1, slots: [{ item: ItemId.StonePickaxe, count: 1, durability: 25 }, ...Array(CHEST_SLOTS - 1).fill(null)] }]
    expect(parseSave(JSON.stringify(saved), 'storage')).toEqual(saved)
    const duplicate = { ...saved, chests: [saved.chests[0], saved.chests[0]] }
    expect(parseSave(JSON.stringify(duplicate), 'storage')).toBeNull()
    const wrongBlock = { ...saved, edits: [[-16, 19, -1, BlockId.Air]] }
    expect(parseSave(JSON.stringify(wrongBlock), 'storage')).toBeNull()
    const badStack = structuredClone(saved)
    badStack.chests![0].slots[0] = { item: ItemId.Planks, count: 65 }
    expect(parseSave(JSON.stringify(badStack), 'storage')).toBeNull()
  })

  it('preserves exact quantities after repeated transfers and reload', () => {
    const inventory = new Hotbar()
    const chest: Array<ItemStack | null> = Array(CHEST_SLOTS).fill(null)
    inventory.add(ItemId.Planks, 12)
    inventory.add(ItemId.StonePickaxe, 1)
    inventory.select(1)
    inventory.damageSelectedTool(ItemId.StonePickaxe)
    expect(inventory.transferToContainer(chest, 0, true)).toBe(true)
    expect(inventory.transferToContainer(chest, 0)).toBe(true)
    expect(inventory.transferFromContainer(chest, 0, true)).toBe(true)
    expect(inventory.transferToContainer(chest, 1)).toBe(true)
    expect(inventory.transferFromContainer(chest, 0)).toBe(true)
    expect(inventory.transferFromContainer(chest, 1)).toBe(true)
    expect(inventory.count(ItemId.Planks)).toBe(12)
    expect(inventory.count(ItemId.StonePickaxe)).toBe(1)
    expect(chest.every(stack => stack === null)).toBe(true)

    expect(inventory.transferToContainer(chest, 0)).toBe(true)
    const values = new Map<string, string>()
    const store = new SaveStore({
      getItem: key => values.get(key) ?? null,
      setItem: (key, value) => { values.set(key, value) },
    })
    const saved: SaveData = {
      version: 1, seed: 'repeated-transfers', edits: [[-16, 19, -1, BlockId.Chest]],
      inventory: inventory.view, player: { x: -15.5, y: 19, z: -0.5, yaw: 0, pitch: 0 }, drops: [],
      chests: [{ x: -16, y: 19, z: -1, slots: chest }],
    }
    expect(store.save(saved)).toBe(true)
    const loaded = store.load(saved.seed).data!
    const restored = new Hotbar()
    restored.restore(loaded.inventory)
    expect(restored.count(ItemId.Planks)).toBe(0)
    expect(loaded.chests?.[0].slots[0]).toEqual({ item: ItemId.Planks, count: 12 })
    expect(restored.selectedStack).toEqual({ item: ItemId.StonePickaxe, count: 1, durability: 131 })
    expect(restored.transferFromContainer(loaded.chests![0].slots, 0)).toBe(true)
    expect(restored.count(ItemId.Planks)).toBe(12)
  })
})
