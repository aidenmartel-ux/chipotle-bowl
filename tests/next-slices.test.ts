import { describe, expect, it } from 'vitest'
import { Hotbar } from '../src/items/Hotbar'
import { ItemId } from '../src/items/ItemRegistry'
import { RecipeId, recipeById } from '../src/items/Crafting'
import { SmeltRecipeId, smeltRecipeById } from '../src/items/Smelting'
import { minedDropBlock } from '../src/items/ToolRules'
import { BlockId } from '../src/world/blocks'
import { World } from '../src/world/World'
import { itemForBlock } from '../src/items/ItemRegistry'

describe('iron building and charcoal fuel', () => {
  it('compresses nine ingots into a recoverable iron block and reverses exactly', () => {
    const inventory = new Hotbar()
    const compress = recipeById(RecipeId.IronBlock)!
    const unpack = recipeById(RecipeId.IronIngots)!
    inventory.add(ItemId.IronIngot, 9)
    expect(inventory.craft(compress)).toBe(true)
    expect(inventory.count(ItemId.IronIngot)).toBe(0)
    expect(inventory.count(ItemId.IronBlock)).toBe(1)
    expect(minedDropBlock(BlockId.IronBlock, ItemId.StonePickaxe)).toBeNull()
    expect(minedDropBlock(BlockId.IronBlock, ItemId.IronPickaxe)).toBe(BlockId.IronBlock)
    expect(inventory.craft(unpack)).toBe(true)
    expect(inventory.count(ItemId.IronBlock)).toBe(0)
    expect(inventory.count(ItemId.IronIngot)).toBe(9)
    expect(inventory.craft(unpack)).toBe(false)
  })

  it('turns one log plus one wood fuel into eight charcoal, then spends one as fuel', () => {
    const inventory = new Hotbar()
    const charcoal = smeltRecipeById(SmeltRecipeId.Charcoal)!
    const iron = smeltRecipeById(SmeltRecipeId.IronIngot)!
    inventory.add(ItemId.Log, 1)
    expect(inventory.smelt(charcoal)).toBe(false)
    inventory.add(ItemId.Planks, 1)
    expect(inventory.smelt(charcoal)).toBe(true)
    expect(inventory.count(ItemId.Log)).toBe(0)
    expect(inventory.count(ItemId.Planks)).toBe(0)
    expect(inventory.count(ItemId.Charcoal)).toBe(8)
    inventory.add(ItemId.IronOre, 1)
    expect(inventory.smelt(iron)).toBe(true)
    expect(inventory.count(ItemId.Charcoal)).toBe(7)
    expect(inventory.count(ItemId.IronOre)).toBe(0)
    expect(inventory.count(ItemId.IronIngot)).toBe(1)
  })

  it('rejects charcoal output atomically when every inventory slot stays occupied', () => {
    const inventory = new Hotbar()
    const view = inventory.view
    const occupied = { item: ItemId.Dirt, count: 64 }
    inventory.restore({
      ...view,
      slots: [{ item: ItemId.Log, count: 3 }, { item: ItemId.Planks, count: 2 }, ...Array(6).fill(occupied)],
      inventory: Array(24).fill(occupied),
    })
    const before = inventory.view
    expect(inventory.smelt(smeltRecipeById(SmeltRecipeId.Charcoal)!)).toBe(false)
    expect(inventory.view).toEqual(before)
  })

  it('tracks only changed chunks and neighbors for streaming remeshes', () => {
    const world = new World('dirty-edge')
    world.generateRegion(-1, 0, -1, 0)
    world.consumeDirtyChunks()
    const y = world.surfaceHeight(-16, -1) + 1
    expect(world.setBlock(-16, y, -1, BlockId.IronBlock)).toBe(true)
    const changed = world.consumeDirtyChunks()
    expect(changed.has('-1,-1')).toBe(true)
    expect(changed.has('-2,-1')).toBe(true)
    expect(changed.has('-1,0')).toBe(true)
    expect(changed.has('0,0')).toBe(false)
    expect(world.setBlock(-16, y, -1, BlockId.IronBlock)).toBe(true)
    expect(world.consumeDirtyChunks().size).toBe(0)
    world.generateChunk(1, 0)
    const generated = world.consumeDirtyChunks()
    expect(generated.has('1,0')).toBe(true)
    expect(generated.has('0,0')).toBe(true)
  })

  it('crafts new building materials with exact counts and reversible charcoal storage', () => {
    const inventory = new Hotbar()
    inventory.add(ItemId.SmoothStone, 4)
    inventory.add(ItemId.Sand, 4)
    inventory.add(ItemId.Charcoal, 9)
    expect(inventory.craft(recipeById(RecipeId.StoneBricks)!)).toBe(true)
    expect(inventory.craft(recipeById(RecipeId.Sandstone)!)).toBe(true)
    expect(inventory.craft(recipeById(RecipeId.CharcoalBlock)!)).toBe(true)
    expect(inventory.count(ItemId.StoneBricks)).toBe(4)
    expect(inventory.count(ItemId.Sandstone)).toBe(4)
    expect(inventory.count(ItemId.Charcoal)).toBe(0)
    expect(inventory.count(ItemId.CharcoalBlock)).toBe(1)
    expect(itemForBlock(BlockId.StoneBricks)).toBe(ItemId.StoneBricks)
    expect(itemForBlock(BlockId.Sandstone)).toBe(ItemId.Sandstone)
    expect(itemForBlock(BlockId.CharcoalBlock)).toBe(ItemId.CharcoalBlock)
    expect(inventory.craft(recipeById(RecipeId.Charcoal)!)).toBe(true)
    expect(inventory.count(ItemId.Charcoal)).toBe(9)
    expect(inventory.count(ItemId.CharcoalBlock)).toBe(0)
    expect(inventory.craft(recipeById(RecipeId.Charcoal)!)).toBe(false)
    expect(inventory.craft(recipeById(RecipeId.CutSandstone)!)).toBe(true)
    expect(inventory.craft(recipeById(RecipeId.StoneTiles)!)).toBe(true)
    expect(inventory.count(ItemId.CutSandstone)).toBe(4)
    expect(inventory.count(ItemId.StoneTiles)).toBe(4)
  })
})
