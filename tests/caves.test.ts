import { describe, expect, it } from 'vitest'
import { World } from '../src/world/World'
import { BlockId } from '../src/world/blocks'

describe('versioned cave terrain', () => {
  it('keeps legacy terrain unchanged and carves reachable entrances in new worlds', () => {
    const legacy = new World('cave-compatibility')
    const current = new World('cave-compatibility', 2)
    legacy.generateRegion(-3, 2, -3, 2)
    current.generateRegion(-3, 2, -3, 2)
    const entrances = [-1, 0].flatMap(cellX => [-1, 0].map(cellZ => current.caveEntrance(cellX, cellZ))).filter(entrance => entrance !== null)
    expect(entrances.length).toBeGreaterThan(0)
    for (const entrance of entrances) {
      expect(legacy.getBlock(entrance.x, entrance.ground, entrance.z)).toBe(BlockId.Grass)
      expect(current.getBlock(entrance.x, entrance.ground, entrance.z)).toBe(BlockId.Air)
      expect(current.getBlock(entrance.x, entrance.ground - 1, entrance.z)).toBe(BlockId.Air)
      expect(current.getBlock(entrance.x, entrance.ground - 2, entrance.z)).not.toBe(BlockId.Air)
    }
    expect(current.getBlock(0, current.surfaceHeight(0, 0), 0)).toBe(legacy.getBlock(0, legacy.surfaceHeight(0, 0), 0))
  })

  it('generates the same cave cells across negative chunk edges regardless of load order', () => {
    const direct = new World('cave-order', 2)
    const gradual = new World('cave-order', 2)
    direct.generateRegion(-3, 0, -3, 0)
    gradual.generateRegion(-1, 0, -1, 0)
    gradual.generateRegion(-3, 0, -3, 0)
    for (let z = -64; z < 0; z += 3) for (let x = -64; x < 0; x += 3) {
      for (let y = 2; y < 24; y++) expect(gradual.getBlock(x, y, z)).toBe(direct.getBlock(x, y, z))
    }
  })

  it('connects a seeded surface entrance to its underground chamber', () => {
    const world = new World('chipotle-bowl', 2)
    const entrance = world.caveEntrance(-1, 0)!
    expect(entrance).not.toBeNull()
    world.generateRegion(-4, 0, 0, 3)
    const start: [number, number, number] = [entrance.x, entrance.ground - 1, entrance.z]
    const endX = entrance.x + entrance.directionX * 22
    const endZ = entrance.z + entrance.directionZ * 22
    const queue: Array<[number, number, number]> = [start]
    const visited = new Set([start.join(',')])
    let reached = false
    for (let head = 0; head < queue.length && !reached; head++) {
      const [x, y, z] = queue[head]
      if (Math.hypot(x - endX, z - endZ) <= 3 && y <= entrance.ground - 8) {
        reached = true
        break
      }
      for (const [dx, dy, dz] of [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]]) {
        const nx = x + dx
        const ny = y + dy
        const nz = z + dz
        const key = `${nx},${ny},${nz}`
        if (visited.has(key) || ny < 2 || ny > entrance.ground ||
          Math.hypot(nx - entrance.x, nz - entrance.z) > 30 ||
          ny >= world.surfaceHeight(nx, nz) || world.getBlock(nx, ny, nz) !== BlockId.Air) continue
        visited.add(key)
        queue.push([nx, ny, nz])
      }
    }
    expect(reached).toBe(true)
  })
})
