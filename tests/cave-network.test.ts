import { describe, expect, it } from 'vitest'
import { World } from '../src/world/World'
import { BlockId } from '../src/world/blocks'
import { chunkCoordinate } from '../src/world/coordinates'

describe('version 3 cave network', () => {
  it('offers multiple seeded surface openings and a deeper cave reached by mining', () => {
    const world = new World('chipotle-demo', 3)
    const entrances = []
    for (let z = -4; z <= 3; z++) for (let x = -4; x <= 3; x++) {
      const entrance = world.caveEntrance(x, z)
      if (entrance) entrances.push(entrance)
    }
    expect(entrances.length).toBeGreaterThanOrEqual(2)
    const entry = entrances[0]
    world.generateRegion(chunkCoordinate(entry.x) - 1, chunkCoordinate(entry.x + 20) + 1,
      chunkCoordinate(entry.z) - 1, chunkCoordinate(entry.z) + 1)
    for (let step = 0; step <= 20; step++) {
      const floor = entry.ground - Math.floor(step / 2)
      expect(world.getBlock(entry.x + step, floor, entry.z)).toBe(BlockId.Air)
      expect(world.getBlock(entry.x + step, floor + 1, entry.z)).toBe(BlockId.Air)
    }
    expect(world.getBlock(entry.x + 20, 8, entry.z)).toBe(BlockId.Air)
    const mineX = 32
    const mineZ = 32
    world.generateRegion(1, 2, 1, 2)
    expect(world.getBlock(mineX, 8, mineZ)).toBe(BlockId.Air)
    expect(world.getBlock(mineX, world.surfaceHeight(mineX, mineZ), mineZ)).not.toBe(BlockId.Air)
  })

  it('keeps tunnels continuous across negative chunk edges and preserves edits', () => {
    const first = new World('cave-network-order', 3)
    const staged = new World('cave-network-order', 3)
    first.generateRegion(-2, 0, 1, 2)
    staged.generateRegion(0, 0, 1, 2)
    staged.generateRegion(-2, 0, 1, 2)
    for (let x = -18; x <= 1; x++) for (let z = 29; z <= 35; z++) for (let y = 5; y <= 12; y++) {
      expect(staged.getBlock(x, y, z)).toBe(first.getBlock(x, y, z))
    }
    const tunnel = Array.from({ length: 7 }, (_, offset) => offset + 29).find(z => first.getBlock(-1, 8, z) === BlockId.Air && first.getBlock(0, 8, z) === BlockId.Air)
    expect(tunnel).toBeDefined()
    expect(first.setBlock(-1, 8, tunnel!, BlockId.StoneBricks)).toBe(true)
    first.generateRegion(-2, 0, 1, 2)
    expect(first.getBlock(-1, 8, tunnel!)).toBe(BlockId.StoneBricks)
  })
})
