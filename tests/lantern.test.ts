import { describe, expect, it } from 'vitest'
import { LanternIndex } from '../src/render/LanternIndex'
import { BlockId } from '../src/world/blocks'
import { Hotbar } from '../src/items/Hotbar'
import { ItemId, itemForBlock } from '../src/items/ItemRegistry'
import { RecipeId, recipeById } from '../src/items/Crafting'

describe('lantern progression', () => {
  it('spends exactly one of each ingredient and yields one placeable lantern', () => {
    const hotbar = new Hotbar()
    const recipe = recipeById(RecipeId.Lantern)!
    expect(hotbar.craft(recipe)).toBe(false)
    hotbar.add(ItemId.Glass, 1)
    hotbar.add(ItemId.Stick, 1)
    hotbar.add(ItemId.SmoothStone, 1)
    expect(hotbar.craft(recipe)).toBe(true)
    expect(hotbar.craft(recipe)).toBe(false)
    expect(hotbar.count(ItemId.Lantern)).toBe(1)
    for (const input of recipe.inputs) expect(hotbar.count(input.item)).toBe(0)
    expect(itemForBlock(BlockId.Lantern)).toBe(ItemId.Lantern)
  })

  it('indexes edits across negative chunk edges and caps nearby lights', () => {
    const index = new LanternIndex()
    for (let x = -17; x <= 17; x++) index.update(x, 19, -1, BlockId.Lantern)
    const near = index.near({ x: -16.5, y: 19.5, z: -0.5 })
    expect(near).toHaveLength(8)
    expect(near[0]).toEqual({ x: -17, y: 19, z: -1 })
    expect(near.every(lamp => lamp.x < 0)).toBe(true)
    expect(index.update(-17, 19, -1, BlockId.Lantern)).toBe(false)
    expect(index.update(-17, 19, -1, BlockId.Air)).toBe(true)
    expect(index.update(-17, 19, -1, BlockId.Air)).toBe(false)
    expect(index.near({ x: -16.5, y: 19.5, z: -0.5 })[0].x).toBe(-16)
    expect(index.near({ x: 100, y: 19, z: 0 })).toEqual([])
  })
})
