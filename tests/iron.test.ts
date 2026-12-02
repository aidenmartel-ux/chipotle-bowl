import { describe, expect, it } from 'vitest'
import { World } from '../src/world/World'
import { BlockId } from '../src/world/blocks'
import { Hotbar } from '../src/items/Hotbar'
import { ItemId, itemForBlock } from '../src/items/ItemRegistry'
import { RecipeId, canUseRecipe, recipeById } from '../src/items/Crafting'
import { SmeltRecipeId, smeltRecipeById } from '../src/items/Smelting'
import { IRON_TOOL_DURABILITY, isEffectiveTool, minedDropBlock, miningSeconds } from '../src/items/ToolRules'
import { parseSave, type SaveData } from '../src/persistence/SaveStore'

describe('first iron tier', () => {
  it('generates deterministic underground ore across negative chunk coordinates', () => {
    const first = new World('iron-seed')
    const second = new World('iron-seed')
    first.generateRegion(-2, 1, -2, 1)
    second.generateRegion(0, 1, 0, 1)
    second.generateRegion(-2, -1, -2, -1)
    second.generateRegion(-2, 1, -2, 1)
    let ore = 0
    let negativeOre = 0
    for (let z = -32; z < 32; z++) for (let x = -32; x < 32; x++) for (let y = 0; y <= 18; y++) {
      const block = first.getBlock(x, y, z)
      if (second.getBlock(x, y, z) !== block) throw new Error(`Ore changed with generation order at ${x},${y},${z}`)
      if (block === BlockId.IronOre) {
        ore++
        if (x < 0 || z < 0) negativeOre++
        expect(y).toBeGreaterThanOrEqual(2)
        expect(y).toBeLessThanOrEqual(15)
      }
    }
    expect(ore).toBeGreaterThan(30)
    expect(negativeOre).toBeGreaterThan(10)
    expect(first.getBlock(0, 0, 0)).toBe(BlockId.Stone)
  })

  it('requires stone or iron to collect ore, then smelts and crafts without duplication', () => {
    expect(minedDropBlock(BlockId.IronOre, null)).toBeNull()
    expect(minedDropBlock(BlockId.IronOre, ItemId.WoodenPickaxe)).toBeNull()
    expect(minedDropBlock(BlockId.IronOre, ItemId.StonePickaxe)).toBe(BlockId.IronOre)
    expect(minedDropBlock(BlockId.IronOre, ItemId.IronPickaxe)).toBe(BlockId.IronOre)
    expect(itemForBlock(BlockId.IronOre)).toBe(ItemId.IronOre)
    expect(miningSeconds(BlockId.IronOre, ItemId.IronPickaxe)).toBeLessThan(miningSeconds(BlockId.IronOre, ItemId.StonePickaxe))
    const inventory = new Hotbar()
    const smelt = smeltRecipeById(SmeltRecipeId.IronIngot)!
    const pickaxe = recipeById(RecipeId.IronPickaxe)!
    expect(canUseRecipe(pickaxe, false)).toBe(false)
    inventory.add(ItemId.IronOre, 3)
    inventory.add(ItemId.Planks, 3)
    inventory.add(ItemId.Stick, 2)
    for (let i = 0; i < 3; i++) expect(inventory.smelt(smelt)).toBe(true)
    expect(inventory.smelt(smelt)).toBe(false)
    expect(inventory.count(ItemId.IronOre)).toBe(0)
    expect(inventory.count(ItemId.Planks)).toBe(0)
    expect(inventory.count(ItemId.IronIngot)).toBe(3)
    expect(inventory.craft(pickaxe)).toBe(true)
    expect(inventory.craft(pickaxe)).toBe(false)
    expect(inventory.count(ItemId.IronIngot)).toBe(0)
    const tool = inventory.view.slots.find(stack => stack?.item === ItemId.IronPickaxe)
    expect(tool?.durability).toBe(IRON_TOOL_DURABILITY)
  })

  it('accepts iron ore edits and restores a worn iron pickaxe', () => {
    const inventory = new Hotbar().view
    const slots = [...inventory.slots]
    slots[0] = { item: ItemId.IronPickaxe, count: 1, durability: 71 }
    const saved: SaveData = {
      version: 1, seed: 'iron-save', edits: [[-16, 8, -1, BlockId.IronOre]],
      inventory: { ...inventory, slots }, player: { x: -15.5, y: 18, z: -0.5, yaw: 0, pitch: 0 }, drops: [],
    }
    expect(parseSave(JSON.stringify(saved), saved.seed)).toEqual(saved)
    const restored = new Hotbar()
    restored.restore(saved.inventory)
    expect(restored.selectedStack?.durability).toBe(71)
  })

  it('crafts working iron axe and shovel with correct speed and wear', () => {
    for (const [recipeId, item, block, stoneItem, ingots] of [
      [RecipeId.IronAxe, ItemId.IronAxe, BlockId.Log, ItemId.StoneAxe, 3],
      [RecipeId.IronShovel, ItemId.IronShovel, BlockId.Dirt, ItemId.StoneShovel, 1],
    ] as const) {
      const inventory = new Hotbar()
      const recipe = recipeById(recipeId)!
      expect(canUseRecipe(recipe, false)).toBe(false)
      inventory.add(ItemId.IronIngot, ingots)
      inventory.add(ItemId.Stick, 2)
      expect(inventory.craft(recipe)).toBe(true)
      expect(inventory.count(ItemId.IronIngot)).toBe(0)
      expect(inventory.count(ItemId.Stick)).toBe(0)
      expect(inventory.count(item)).toBe(1)
      expect(isEffectiveTool(block, item)).toBe(true)
      expect(miningSeconds(block, item)).toBeLessThan(miningSeconds(block, stoneItem))
      expect(inventory.selectedStack?.durability).toBe(IRON_TOOL_DURABILITY)
      expect(inventory.damageSelectedTool(item)).toBe(true)
      expect(inventory.selectedStack?.durability).toBe(IRON_TOOL_DURABILITY - 1)
      const restored = new Hotbar()
      restored.restore(inventory.view)
      expect(restored.selectedStack?.durability).toBe(IRON_TOOL_DURABILITY - 1)
    }
    expect(isEffectiveTool(BlockId.Stone, ItemId.IronAxe)).toBe(false)
    expect(isEffectiveTool(BlockId.Log, ItemId.IronShovel)).toBe(false)
  })
})
