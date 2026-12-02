import { describe, expect, it } from 'vitest'
import { World } from '../src/world/World'
import { BlockId } from '../src/world/blocks'
import { chunkCoordinate } from '../src/world/coordinates'

describe('new-world village structures', () => {
  it('builds two usable houses and a path without changing legacy worlds', () => {
    const world = new World('chipotle-bowl', 2)
    const site = world.villageSite(-1, -1)
    expect(site).not.toBeNull()
    world.generateRegion(-3, -1, -3, -1)
    const { x, z, base } = site!
    for (const start of [x, x + 8]) {
      expect(world.getBlock(start + 2, base, z + 2)).toBe(BlockId.StoneBricks)
      expect(world.getBlock(start + 2, base + 4, z + 2)).toBe(BlockId.StoneTiles)
      expect(world.getBlock(start + 2, base + 1, z + 4)).toBe(BlockId.Air)
      expect(world.getBlock(start + 1, base + 1, z + 1)).toBe(BlockId.Workbench)
      expect(world.getBlock(start, base + 2, z + 2)).toBe(BlockId.Glass)
    }
    expect(world.getBlock(x + 6, base, z + 2)).toBe(BlockId.StoneBricks)
    const legacy = new World('chipotle-bowl')
    legacy.generateRegion(-3, -1, -3, -1)
    expect(legacy.villageSite(-1, -1)).toBeNull()
    expect(legacy.getBlock(x + 2, base + 4, z + 2)).not.toBe(BlockId.StoneTiles)
  })

  it('keeps cross-chunk houses deterministic and does not regrow edited walls', () => {
    const direct = new World('village-order', 2)
    const site = direct.villageSite(-1, -1)!
    const minX = chunkCoordinate(site.x)
    const maxX = chunkCoordinate(site.x + 12)
    const minZ = chunkCoordinate(site.z)
    const maxZ = chunkCoordinate(site.z + 4)
    direct.generateRegion(minX - 1, maxX + 1, minZ - 1, maxZ + 1)
    const staged = new World('village-order', 2)
    staged.generateRegion(maxX, maxX + 1, maxZ, maxZ + 1)
    staged.generateRegion(minX - 1, maxX + 1, minZ - 1, maxZ + 1)
    for (let z = minZ; z <= maxZ; z++) for (let x = minX; x <= maxX; x++) {
      expect(staged.getChunk(x, z)!.blocks).toEqual(direct.getChunk(x, z)!.blocks)
    }
    const wallX = site.x
    const wallY = site.base + 1
    const wallZ = site.z
    expect(staged.getBlock(wallX, wallY, wallZ)).toBe(BlockId.DarkPlanks)
    expect(staged.setBlock(wallX, wallY, wallZ, BlockId.Air)).toBe(true)
    staged.generateRegion(minX - 1, maxX + 1, minZ - 1, maxZ + 1)
    expect(staged.getBlock(wallX, wallY, wallZ)).toBe(BlockId.Air)
  })

  it('places newer houses on a dry, nearly level meadow with roofs and walkable doors', () => {
    const world = new World('chipotle-bowl', 4)
    const site = world.villageSite(-1, -1)
    expect(site).not.toBeNull()
    const { x, z, base } = site!
    world.generateRegion(chunkCoordinate(x - 2) - 1, chunkCoordinate(x + 18) + 1,
      chunkCoordinate(z - 2) - 1, chunkCoordinate(z + 12) + 1)
    for (const [sx, sz] of [[x, z], [x + 10, z + 2]]) {
      expect(world.getBlock(sx + 3, base + 6, sz + 3)).toBe(BlockId.StoneTiles)
      expect(world.getBlock(sx + 3, base + 1, sz + 6)).toBe(BlockId.Air)
      expect(world.getBlock(sx + 3, base + 2, sz + 6)).toBe(BlockId.Air)
      expect(world.getBlock(sx + 1, base + 1, sz + 1)).toBe(BlockId.Workbench)
      expect(world.getBlock(sx, base + 2, sz + 3)).toBe(BlockId.Glass)
    }
    expect(world.getBlock(x + 8, base, z + 10)).toBe(BlockId.StoneTiles)
    expect(world.getBlock(x + 8, base - 3, z + 16)).toBe(BlockId.StoneTiles)
    const heights = [0, 4, 8, 12, 16].flatMap(dx => [0, 4, 8].map(dz => world.surfaceHeight(x + dx, z + dz)))
    expect(Math.max(...heights) - Math.min(...heights)).toBeLessThanOrEqual(3)
    expect(Math.min(...heights)).toBeGreaterThanOrEqual(13)
    const older = new World('chipotle-bowl', 3)
    expect(older.villageSite(-1, -1)).not.toEqual(site)
    const oldSite = older.villageSite(-1, -1)!
    older.generateRegion(chunkCoordinate(oldSite.x), chunkCoordinate(oldSite.x + 12), chunkCoordinate(oldSite.z), chunkCoordinate(oldSite.z + 4))
    expect(older.getBlock(oldSite.x + 2, oldSite.base + 4, oldSite.z + 2)).toBe(BlockId.StoneTiles)
  })

  it('keeps refined houses deterministic across chunks and preserves edits', () => {
    const direct = new World('chipotle-bowl', 4)
    const site = direct.villageSite(-1, -1)!
    const minX = chunkCoordinate(site.x - 1), maxX = chunkCoordinate(site.x + 17)
    const minZ = chunkCoordinate(site.z - 1), maxZ = chunkCoordinate(site.z + 16)
    direct.generateRegion(minX, maxX, minZ, maxZ)
    const staged = new World('chipotle-bowl', 4)
    staged.generateRegion(maxX, maxX, maxZ, maxZ)
    staged.generateRegion(minX, maxX, minZ, maxZ)
    for (let z = minZ; z <= maxZ; z++) for (let x = minX; x <= maxX; x++) {
      expect(staged.getChunk(x, z)!.blocks).toEqual(direct.getChunk(x, z)!.blocks)
    }
    const roof = { x: site.x + 3, y: site.base + 6, z: site.z + 3 }
    expect(staged.getBlock(roof.x, roof.y, roof.z)).toBe(BlockId.StoneTiles)
    expect(staged.setBlock(roof.x, roof.y, roof.z, BlockId.Air)).toBe(true)
    staged.generateRegion(minX, maxX, minZ, maxZ)
    expect(staged.getBlock(roof.x, roof.y, roof.z)).toBe(BlockId.Air)
  }, 15000)
})
