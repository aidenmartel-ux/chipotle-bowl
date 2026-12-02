import { describe, expect, it } from 'vitest'
import { WorldEditIndex } from '../src/persistence/WorldEditIndex'
import { BlockId } from '../src/world/blocks'
import { World } from '../src/world/World'

describe('saved edit chunk index', () => {
  it('reserves only new unique cells at a save limit, including negative coordinates', () => {
    const index = new WorldEditIndex()
    index.set([-16, 20, -1, BlockId.Stone])
    index.set([0, 20, 0, BlockId.Stone])
    expect(index.canAdd([[-16, 20, -1], [-16, 20, -1]], 2)).toBe(true)
    expect(index.canAdd([[1, 20, 0]], 2)).toBe(false)
    expect(index.canAdd([[1, 20, 0], [1, 20, 0]], 3)).toBe(true)
    expect(index.canAdd([[1, 20, 0], [2, 20, 0]], 3)).toBe(false)
    index.set([-16, 20, -1, BlockId.Air])
    expect([...index.values()]).toHaveLength(2)
  })

  it('keeps negative chunk edges separate and applies the latest edit once', () => {
    const index = new WorldEditIndex()
    index.set([-17, 20, -16, BlockId.DarkLog])
    index.set([-16, 20, -16, BlockId.DarkLeaves])
    index.set([-1, 20, -1, BlockId.Workbench])
    index.set([0, 20, 0, BlockId.Furnace])
    index.set([-16, 20, -16, BlockId.Air])
    expect([...index.inChunk(-2, -1)]).toEqual([[-17, 20, -16, BlockId.DarkLog]])
    expect([...index.inChunk(-1, -1)]).toEqual([[-16, 20, -16, BlockId.Air], [-1, 20, -1, BlockId.Workbench]])
    expect([...index.inChunk(0, 0)]).toEqual([[0, 20, 0, BlockId.Furnace]])
    expect([...index.inChunk(1, 1)]).toEqual([])
    expect([...index.values()]).toHaveLength(4)
  })

  it('ignores distant edits when restoring the active chunk window', () => {
    const index = new WorldEditIndex()
    for (let x = 64; x < 96; x++) index.set([x, 20, -64, BlockId.Stone])
    index.set([15, 20, 15, BlockId.Glass])
    index.set([16, 20, 15, BlockId.Lantern])
    expect([...index.inChunk(0, 0)]).toEqual([[15, 20, 15, BlockId.Glass]])
    expect([...index.inChunk(1, 0)]).toEqual([[16, 20, 15, BlockId.Lantern]])
    expect([...index.values()]).toHaveLength(34)
  })

  it('restores the latest saved block when a negative chunk enters the world', () => {
    const world = new World('streamed-edit')
    world.generateRegion(-1, 0, -1, 0)
    const y = world.surfaceHeight(-33, -1) + 1
    const index = new WorldEditIndex()
    index.set([-33, y, -1, BlockId.DarkLog])
    index.set([-33, y, -1, BlockId.DarkLeaves])
    expect(world.containsCell(-33, y, -1)).toBe(false)
    world.generateRegion(-3, 0, -1, 0)
    for (const edit of index.inChunk(-3, -1)) expect(world.setBlock(...edit)).toBe(true)
    expect(world.getBlock(-33, y, -1)).toBe(BlockId.DarkLeaves)
    expect([...index.values()]).toHaveLength(1)
  })
})
