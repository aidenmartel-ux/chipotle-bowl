import { describe, expect, it, vi } from 'vitest'
import { BlockId } from '../src/world/blocks'
import { World } from '../src/world/World'
import { canPlaceBlock, placeSelectedBlock, raycastBlocks } from '../src/player/BlockInteraction'
import { Hotbar } from '../src/items/Hotbar'
import { ItemId } from '../src/items/ItemRegistry'

function emptyWorld(): World {
  const world = new World('interaction')
  world.generateRegion(-1, 0, -1, 0)
  for (let x = -3; x <= 3; x++) {
    for (let z = -3; z <= 3; z++) {
      for (let y = 0; y < 30; y++) world.setBlock(x, y, z, BlockId.Air)
    }
  }
  return world
}

describe('voxel targeting', () => {
  it('targets the nearest block, correct entry face, and respects reach', () => {
    const world = emptyWorld()
    world.setBlock(0, 2, -2, BlockId.Stone)
    world.setBlock(0, 2, -3, BlockId.Dirt)
    const origin = { x: 0.5, y: 2.5, z: 0.5 }
    const direction = { x: 0, y: 0, z: -1 }
    expect(raycastBlocks(world, origin, direction, 1)).toBeNull()
    expect(raycastBlocks(world, origin, direction, 6)).toMatchObject({ x: 0, y: 2, z: -2, normalZ: 1 })
    world.setBlock(0, 2, -2, BlockId.Air)
    expect(raycastBlocks(world, origin, direction, 6)).toMatchObject({ x: 0, y: 2, z: -3, normalZ: 1 })
  })

  it('finds blocks across negative chunk boundaries', () => {
    const world = emptyWorld()
    world.setBlock(-1, 2, 0, BlockId.Stone)
    expect(raycastBlocks(world, { x: 0.5, y: 2.5, z: 0.5 }, { x: -1, y: 0, z: 0 }))
      .toMatchObject({ x: -1, y: 2, z: 0, normalX: 1 })
  })

  it('targets solids through water without mining the water itself', () => {
    const world = emptyWorld()
    world.setBlock(0, 2, -1, BlockId.Water)
    world.setBlock(0, 2, -2, BlockId.Stone)
    expect(raycastBlocks(world, { x: 0.5, y: 2.5, z: 0.5 }, { x: 0, y: 0, z: -1 }))
      .toMatchObject({ x: 0, y: 2, z: -2 })
  })

  it('returns the intended face from each approach angle', () => {
    const world = emptyWorld()
    world.setBlock(0, 2, 0, BlockId.Stone)
    const approaches = [
      [{ x: 2.5, y: 2.5, z: 0.5 }, { x: -1, y: 0, z: 0 }, 'normalX', 1],
      [{ x: -1.5, y: 2.5, z: 0.5 }, { x: 1, y: 0, z: 0 }, 'normalX', -1],
      [{ x: 0.5, y: 4.5, z: 0.5 }, { x: 0, y: -1, z: 0 }, 'normalY', 1],
      [{ x: 0.5, y: 1.5, z: 0.5 }, { x: 0, y: 1, z: 0 }, 'normalY', -1],
      [{ x: 0.5, y: 2.5, z: 2.5 }, { x: 0, y: 0, z: -1 }, 'normalZ', 1],
      [{ x: 0.5, y: 2.5, z: -1.5 }, { x: 0, y: 0, z: 1 }, 'normalZ', -1],
    ] as const
    for (const [origin, direction, axis, expected] of approaches) {
      expect(raycastBlocks(world, origin, direction, 6)?.[axis]).toBe(expected)
    }
  })
})

describe('block placement', () => {
  it('rejects occupied and player-overlapping cells without changing world state', () => {
    const world = emptyWorld()
    const player = { x: 0.5, y: 1, z: 0.5 }
    world.setBlock(1, 1, 0, BlockId.Stone)
    expect(canPlaceBlock(world, player, 1, 1, 0)).toBe(false)
    expect(canPlaceBlock(world, player, 0, 1, 0)).toBe(false)
    expect(canPlaceBlock(world, player, 0, 2, 0)).toBe(false)
    expect(canPlaceBlock(world, player, 0, 3, 0)).toBe(true)
    expect(canPlaceBlock(world, player, 0, 48, 0)).toBe(false)
    expect(canPlaceBlock(world, player, 48, 3, 0)).toBe(false)
    expect(world.getBlock(0, 1, 0)).toBe(BlockId.Air)
  })

  it('charges exactly one selected block only after successful placement', () => {
    const world = emptyWorld()
    const hotbar = new Hotbar()
    const player = { x: 0.5, y: 1, z: 0.5 }
    hotbar.add(ItemId.Stone, 1)
    expect(placeSelectedBlock(world, hotbar, player, 0, 2, 0)).toBe(false)
    expect(hotbar.selectedStack?.count).toBe(1)
    expect(placeSelectedBlock(world, hotbar, player, 1, 1, 0)).toBe(true)
    expect(world.getBlock(1, 1, 0)).toBe(BlockId.Stone)
    expect(hotbar.selectedStack).toBeNull()
    expect(placeSelectedBlock(world, hotbar, player, 2, 1, 0)).toBe(false)
    expect(world.getBlock(2, 1, 0)).toBe(BlockId.Air)
  })

  it('never places or consumes a material or tool as a world block', () => {
    const world = emptyWorld()
    const player = { x: 0.5, y: 1, z: 0.5 }
    for (const item of [ItemId.Stick, ItemId.WoodenAxe, ItemId.WoodenPickaxe, ItemId.WoodenSword, ItemId.WoodenShovel, ItemId.WoodenHoe]) {
      const hotbar = new Hotbar()
      hotbar.add(item, 1)
      expect(placeSelectedBlock(world, hotbar, player, 1, 1, 0)).toBe(false)
      expect(hotbar.selectedStack).toMatchObject({ item, count: 1 })
      expect(world.getBlock(1, 1, 0)).toBe(BlockId.Air)
    }
  })

  it('places furnace, smooth stone, and glass as their own blocks', () => {
    const world = emptyWorld()
    const player = { x: 0.5, y: 1, z: 0.5 }
    for (const [item, block] of [[ItemId.Furnace, BlockId.Furnace], [ItemId.SmoothStone, BlockId.SmoothStone], [ItemId.Glass, BlockId.Glass], [ItemId.Lantern, BlockId.Lantern], [ItemId.Chest, BlockId.Chest], [ItemId.IronOre, BlockId.IronOre], [ItemId.IronBlock, BlockId.IronBlock]] as const) {
      const hotbar = new Hotbar()
      hotbar.add(item, 1)
      expect(placeSelectedBlock(world, hotbar, player, 1, 1, 0)).toBe(true)
      expect(world.getBlock(1, 1, 0)).toBe(block)
      expect(hotbar.selectedStack).toBeNull()
      world.setBlock(1, 1, 0, BlockId.Air)
    }
  })

  it('places into water and restores the water if inventory consumption fails', () => {
    const world = emptyWorld()
    const hotbar = new Hotbar()
    const player = { x: 0.5, y: 1, z: 0.5 }
    hotbar.add(ItemId.Stone, 2)
    world.setBlock(1, 1, 0, BlockId.Water)
    expect(canPlaceBlock(world, player, 1, 1, 0)).toBe(true)
    expect(placeSelectedBlock(world, hotbar, player, 1, 1, 0)).toBe(true)
    expect(world.getBlock(1, 1, 0)).toBe(BlockId.Stone)
    expect(hotbar.selectedStack?.count).toBe(1)

    world.setBlock(2, 1, 0, BlockId.Water)
    const consume = vi.spyOn(hotbar, 'consumeSelected').mockReturnValue(null)
    expect(placeSelectedBlock(world, hotbar, player, 2, 1, 0)).toBe(false)
    expect(world.getBlock(2, 1, 0)).toBe(BlockId.Water)
    expect(hotbar.selectedStack?.count).toBe(1)
    consume.mockRestore()
  })
})
