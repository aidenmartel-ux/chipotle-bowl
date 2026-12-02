import { describe, expect, it } from 'vitest'
import { BlockId, isBlockId, isSolid } from '../src/world/blocks'
import { Chunk } from '../src/world/Chunk'
import { chunkCoordinate, chunksAffectedByEdit, localCoordinate } from '../src/world/coordinates'
import { WATER_LEVEL, World } from '../src/world/World'
import { meshChunk, visibleFaceCount } from '../src/render/ChunkMesher'
import { ATLAS_COLUMNS, atlasUV, textureTile } from '../src/render/TextureAtlas'

describe('world coordinates', () => {
  it.each([
    [-17, -2, 15], [-16, -1, 0], [-1, -1, 15],
    [0, 0, 0], [15, 0, 15], [16, 1, 0],
  ])('maps block %i to chunk %i local %i', (global, chunk, local) => {
    expect(chunkCoordinate(global)).toBe(chunk)
    expect(localCoordinate(global)).toBe(local)
  })

  it('invalidates both sides of positive and negative chunk borders', () => {
    expect(chunksAffectedByEdit(15, 15)).toEqual([[0, 0], [1, 0], [0, 1]])
    expect(chunksAffectedByEdit(-16, -16)).toEqual([[-1, -1], [-2, -1], [-1, -2]])
    expect(chunksAffectedByEdit(3, 4)).toEqual([[0, 0]])
  })
})

describe('chunk storage', () => {
  it('keeps independent cells and rejects out-of-bounds writes', () => {
    const chunk = new Chunk(0, 0)
    expect(chunk.set(15, 47, 15, BlockId.Stone)).toBe(true)
    expect(chunk.get(15, 47, 15)).toBe(BlockId.Stone)
    expect(chunk.get(14, 47, 15)).toBe(BlockId.Air)
    expect(chunk.set(16, 47, 15, BlockId.Dirt)).toBe(false)
  })

  it('rejects fractional coordinates and unknown block values without changing storage', () => {
    const chunk = new Chunk(-1, 0)
    expect(chunk.set(15, 2, 0, BlockId.DarkLog)).toBe(true)
    const before = chunk.blocks.slice()
    expect(chunk.set(15.5, 2, 0, BlockId.Dirt)).toBe(false)
    expect(chunk.set(Number.NaN, 2, 0, BlockId.Dirt)).toBe(false)
    expect(chunk.set(15, 2, 0, 34 as BlockId)).toBe(false)
    expect(chunk.set(15, 2, 0, 1.5 as BlockId)).toBe(false)
    expect(chunk.get(15.5, 2, 0)).toBe(BlockId.Air)
    expect(chunk.get(Number.NaN, 2, 0)).toBe(BlockId.Air)
    expect(chunk.blocks).toEqual(before)
  })
})

describe('seeded terrain', () => {
  it('fills low sand basins with deterministic, non-solid water across negative chunks', () => {
    const world = new World('chipotle-bowl')
    world.generateRegion(-4, 3, -4, 3)
    let waterColumns = 0
    let negativeColumns = 0
    for (let z = -64; z < 64; z++) {
      for (let x = -64; x < 64; x++) {
        const ground = world.surfaceHeight(x, z)
        if (ground >= WATER_LEVEL) continue
        waterColumns++
        if (x < 0 && z < 0) negativeColumns++
        expect(world.getBlock(x, ground, z)).toBe(BlockId.Sand)
        expect(world.getBlock(x, ground + 1, z)).toBe(BlockId.Water)
        expect(world.getBlock(x, WATER_LEVEL, z)).toBe(BlockId.Water)
        expect(world.naturalFluidAt(x, ground, z)).toBe(BlockId.Air)
        expect(world.naturalFluidAt(x, ground + 1, z)).toBe(BlockId.Water)
      }
    }
    expect(waterColumns).toBeGreaterThan(0)
    expect(negativeColumns).toBeGreaterThan(0)
    expect(isSolid(BlockId.Water)).toBe(false)
  })

  it('adds deeper water pockets to new terrain while preserving older pond floors', () => {
    const older = new World('chipotle-bowl', 4)
    const newer = new World('chipotle-bowl', 5)
    const repeated = new World('chipotle-bowl', 5)
    let deep: { x: number; z: number; floor: number } | null = null
    let negativeDeep = 0
    let deepColumns = 0
    let waterColumns = 0
    let deepenedColumns = 0
    let lowestOld = WATER_LEVEL
    let lowestNew = WATER_LEVEL
    for (let z = -64; z < 64; z++) {
      for (let x = -64; x < 64; x++) {
        const oldFloor = older.surfaceHeight(x, z)
        const floor = newer.surfaceHeight(x, z)
        if (oldFloor < WATER_LEVEL) {
          waterColumns++
          if (floor < oldFloor) deepenedColumns++
          lowestOld = Math.min(lowestOld, oldFloor)
          lowestNew = Math.min(lowestNew, floor)
        }
        expect(floor).toBe(repeated.surfaceHeight(x, z))
        expect(floor).toBeLessThanOrEqual(oldFloor)
        if (oldFloor >= WATER_LEVEL) expect(floor).toBe(oldFloor)
        if (WATER_LEVEL - floor < 6) continue
        deepColumns++
        deep ??= { x, z, floor }
        if (x < 0 && z < 0) negativeDeep++
      }
    }
    expect(deep, `Lowest pond floor: old ${lowestOld}, new ${lowestNew}`).not.toBeNull()
    expect(negativeDeep).toBeGreaterThan(0)
    expect(deepColumns).toBeGreaterThan(50)
    expect(deepColumns).toBeLessThan(waterColumns / 2)
    expect(deepenedColumns).toBeGreaterThan(deepColumns)
    const { x, z, floor } = deep!
    newer.generateChunk(chunkCoordinate(x), chunkCoordinate(z))
    expect(newer.getBlock(x, floor, z)).toBe(BlockId.Sand)
    for (let y = floor + 1; y <= WATER_LEVEL; y++) {
      expect(newer.getBlock(x, y, z)).toBe(BlockId.Water)
      expect(newer.naturalFluidAt(x, y, z)).toBe(BlockId.Water)
    }
    older.generateChunk(chunkCoordinate(x), chunkCoordinate(z))
    expect(older.getBlock(x, older.surfaceHeight(x, z), z)).toBe(BlockId.Sand)
    expect(older.surfaceHeight(x, z)).toBeGreaterThan(floor)
  })

  it('is stable across generation order and different at another seed', () => {
    const first = new World('bowl-one')
    const reversed = new World('bowl-one')
    first.generateRegion(-1, 1, -1, 1)
    reversed.generateChunk(1, 1)
    reversed.generateChunk(-1, -1)
    reversed.generateRegion(-1, 1, -1, 1)
    for (const [x, z] of [[-17, -1], [-1, 0], [0, 0], [15, 15], [16, 0], [31, 31]]) {
      expect(first.surfaceHeight(x, z)).toBe(reversed.surfaceHeight(x, z))
      for (let y = 0; y < 30; y++) expect(first.getBlock(x, y, z)).toBe(reversed.getBlock(x, y, z))
    }
    const other = new World('bowl-two')
    expect(Array.from({ length: 20 }, (_, x) => other.surfaceHeight(x * 3, 8)))
      .not.toEqual(Array.from({ length: 20 }, (_, x) => first.surfaceHeight(x * 3, 8)))
  })

  it('reads and edits across negative and positive chunk edges', () => {
    const world = new World('boundary')
    world.generateRegion(-2, 1, -1, 0)
    for (const x of [-17, -16, -1, 0, 15, 16]) {
      const y = world.surfaceHeight(x, -1)
      expect(world.getBlock(x, y, -1)).toBe(BlockId.Grass)
      expect(world.setBlock(x, y + 1, -1, BlockId.Stone)).toBe(true)
      expect(world.getBlock(x, y + 1, -1)).toBe(BlockId.Stone)
    }
    expect(world.setBlock(1000, 4, 1000, BlockId.Stone)).toBe(false)
  })

  it('rejects invalid edits at chunk edges without dirtying the world', () => {
    const world = new World('invalid-edits')
    world.generateRegion(-1, 0, -1, 0)
    world.consumeDirtyChunks()
    const y = world.surfaceHeight(-16, -1) + 1
    const original = world.getBlock(-16, y, -1)
    for (const invalid of [34, -1, 1.5, Number.NaN, Number.POSITIVE_INFINITY]) {
      expect(isBlockId(invalid)).toBe(false)
      expect(world.setBlock(-16, y, -1, invalid as BlockId)).toBe(false)
      expect(world.getBlock(-16, y, -1)).toBe(original)
      expect(world.consumeDirtyChunks().size).toBe(0)
    }
    expect(isBlockId(BlockId.DarkLeaves)).toBe(true)
    expect(world.setBlock(-16, y, -1, BlockId.DarkLeaves)).toBe(true)
    expect(world.getBlock(-16, y, -1)).toBe(BlockId.DarkLeaves)
  })

  it('keeps the generated bottom layer solid so a mined shaft cannot open into the void', () => {
    const world = new World('bottom')
    world.generateChunk(0, 0)
    expect(world.getBlock(0, 0, 0)).toBe(BlockId.Stone)
    expect(world.setBlock(0, 0, 0, BlockId.Air)).toBe(false)
    expect(world.getBlock(0, 0, 0)).toBe(BlockId.Stone)
    expect(world.containsCell(0, 48, 0)).toBe(false)
    expect(world.containsCell(16, 1, 0)).toBe(false)
  })

  it('generates deterministic trees with trunks and leaf crowns away from spawn', () => {
    const first = new World('tree-grove')
    const second = new World('tree-grove')
    first.generateRegion(-2, 1, -2, 1)
    second.generateRegion(-2, 1, -2, 1)
    for (let cz = -2; cz <= 1; cz++) {
      for (let cx = -2; cx <= 1; cx++) {
        const firstBlocks = first.getChunk(cx, cz)!.blocks
        const secondBlocks = second.getChunk(cx, cz)!.blocks
        expect(firstBlocks.every((block, index) => block === secondBlocks[index])).toBe(true)
      }
    }
    let logs = 0
    let leaves = 0
    for (let z = -32; z < 32; z++) {
      for (let x = -32; x < 32; x++) {
        for (let y = 0; y < 48; y++) {
          const block = first.getBlock(x, y, z)
          if (block === BlockId.Log || block === BlockId.DarkLog) logs++
          if (block === BlockId.Leaves || block === BlockId.DarkLeaves) leaves++
          if (Math.abs(x) < 5 && Math.abs(z) < 5) {
            expect([BlockId.Log, BlockId.Leaves, BlockId.DarkLog, BlockId.DarkLeaves]).not.toContain(block)
          }
        }
      }
    }
    expect(logs).toBeGreaterThan(10)
    expect(leaves).toBeGreaterThan(logs)
  })

  it('generates a denser tall-tree grove beyond the spawn clearing', () => {
    const world = new World('chipotle-bowl')
    expect(world.biomeAt(-20, -20)).toBe('meadow')
    expect(world.biomeAt(25, 25)).toBe('umbral-grove')
    world.generateRegion(-2, 1, -2, 1)
    let tallTrunks = 0
    let darkLeaves = 0
    for (let z = 10; z < 30; z++) {
      for (let x = 10; x < 30; x++) {
        for (let y = 0; y < 48; y++) if (world.getBlock(x, y, z) === BlockId.DarkLeaves) darkLeaves++
        if (world.biomeAt(x, z) !== 'umbral-grove') continue
        const ground = world.surfaceHeight(x, z)
        if (Array.from({ length: 6 }, (_, step) => world.getBlock(x, ground + step + 1, z)).every(block => block === BlockId.DarkLog)) tallTrunks++
      }
    }
    expect(tallTrunks).toBeGreaterThan(0)
    expect(darkLeaves).toBeGreaterThan(0)
  })

  it('extends terrain across a negative chunk edge without changing existing terrain or edits', () => {
    const expanded = new World('edge-walk')
    expanded.generateRegion(-2, 1, -2, 1)
    const existing = expanded.getChunk(0, 0)!.blocks.slice()
    const y = expanded.surfaceHeight(0, -16) + 1
    expect(expanded.setBlock(0, y, -16, BlockId.Workbench)).toBe(true)
    expanded.generateRegion(-2, 1, -3, 0)
    expect(expanded.getChunk(0, -3)).toBeDefined()
    expect(expanded.getBlock(0, y, -16)).toBe(BlockId.Workbench)
    expect(expanded.getChunk(0, 0)!.blocks.every((block, index) => block === existing[index])).toBe(true)
  })

  it('decorates the same landscape when nearby chunks arrive in a different order', () => {
    const gradual = new World('stream-order')
    gradual.generateRegion(-2, 1, -2, 1)
    gradual.generateRegion(-2, 1, -3, 0)
    const direct = new World('stream-order')
    direct.generateRegion(-2, 1, -3, 1)
    for (let z = -3; z <= 1; z++) {
      for (let x = -2; x <= 1; x++) {
        const actual = gradual.getChunk(x, z)!.blocks
        const expected = direct.getChunk(x, z)!.blocks
        expect(actual.every((block, index) => block === expected[index])).toBe(true)
      }
    }
  })
})

describe('visible faces', () => {
  it('culls shared faces inside a chunk and across chunk borders', () => {
    const world = new World('faces')
    const left = world.generateChunk(0, 0)
    const right = world.generateChunk(1, 0)
    left.blocks.fill(BlockId.Air)
    right.blocks.fill(BlockId.Air)
    left.set(14, 2, 0, BlockId.Stone)
    expect(visibleFaceCount(world, left)).toBe(6)
    left.set(15, 2, 0, BlockId.Stone)
    expect(visibleFaceCount(world, left)).toBe(10)
    right.set(0, 2, 0, BlockId.Stone)
    expect(visibleFaceCount(world, left)).toBe(9)
    expect(visibleFaceCount(world, right)).toBe(5)
  })

  it('keeps faces behind transparent glass and batches glass into one material group', () => {
    const world = new World('glass-faces')
    const chunk = world.generateChunk(0, 0)
    chunk.blocks.fill(BlockId.Air)
    chunk.set(1, 2, 1, BlockId.Stone)
    chunk.set(2, 2, 1, BlockId.Glass)
    expect(visibleFaceCount(world, chunk)).toBe(11)
    const geometry = meshChunk(world, chunk)
    expect(geometry.groups).toEqual([{ start: 0, count: 36, materialIndex: 0 }, { start: 36, count: 30, materialIndex: 1 }, { start: 66, count: 0, materialIndex: 2 }])
    expect(geometry.getIndex()?.count).toBe(66)
    geometry.dispose()
    chunk.set(3, 2, 1, BlockId.Glass)
    expect(visibleFaceCount(world, chunk)).toBe(15)
  })

  it('culls shared water faces while keeping submerged solid faces visible', () => {
    const world = new World('water-faces')
    const left = world.generateChunk(0, 0)
    const right = world.generateChunk(1, 0)
    left.blocks.fill(BlockId.Air)
    right.blocks.fill(BlockId.Air)
    left.set(1, 2, 1, BlockId.Stone)
    left.set(2, 2, 1, BlockId.Water)
    left.set(3, 2, 1, BlockId.Water)
    expect(visibleFaceCount(world, left)).toBe(15)
    const geometry = meshChunk(world, left)
    expect(geometry.groups).toEqual([{ start: 0, count: 36, materialIndex: 0 }, { start: 36, count: 0, materialIndex: 1 }, { start: 36, count: 54, materialIndex: 2 }])
    expect(geometry.getIndex()?.count).toBe(90)
    geometry.dispose()
    left.set(15, 2, 0, BlockId.Water)
    right.set(0, 2, 0, BlockId.Water)
    expect(visibleFaceCount(world, right)).toBe(5)
    expect(textureTile(BlockId.Water, 1)).toBeLessThan(ATLAS_COLUMNS)
  })

  it('uses wide indices when a dense chunk exceeds the 16-bit vertex limit', () => {
    const world = new World('dense-mesh')
    const chunk = world.generateChunk(0, 0)
    chunk.blocks.fill(BlockId.Air)
    for (let y = 1; y < 44; y += 2) {
      for (let z = 0; z < 16; z++) {
        for (let x = 0; x < 16; x++) {
          if ((x + z) % 2 === 0) chunk.set(x, y, z, BlockId.Stone)
        }
      }
    }
    const geometry = meshChunk(world, chunk)
    const vertices = geometry.getAttribute('position').count
    const indices = geometry.getIndex()!
    expect(vertices).toBe(67_584)
    expect(indices.array).toBeInstanceOf(Uint32Array)
    expect(indices.array[indices.count - 1]).toBe(vertices - 1)
    geometry.dispose()
  })
})

describe('block texture atlas', () => {
  it('uses brighter meadow grass and separate dark grove turf without changing dirt', () => {
    expect(textureTile(BlockId.Grass, 1, false)).toBe(0)
    expect(textureTile(BlockId.Grass, 1, true)).toBe(35)
    expect(textureTile(BlockId.Grass, 0, false)).toBe(1)
    expect(textureTile(BlockId.Grass, 0, true)).toBe(36)
    expect(textureTile(BlockId.Grass, -1, false)).toBe(2)
    expect(textureTile(BlockId.Grass, -1, true)).toBe(2)
    expect(textureTile(BlockId.Dirt, 1, false)).toBe(textureTile(BlockId.Dirt, 1, true))
    expect(textureTile(BlockId.Log, 0, false)).toBe(textureTile(BlockId.Log, 0, true))
  })
  it('maps every placeable block to a valid tile on both top and sides', () => {
    for (const block of [BlockId.Grass, BlockId.Dirt, BlockId.Stone, BlockId.Sand, BlockId.Log, BlockId.Leaves, BlockId.Planks, BlockId.Workbench, BlockId.Cobblestone, BlockId.Furnace, BlockId.SmoothStone, BlockId.Glass, BlockId.Lantern, BlockId.Chest, BlockId.IronOre, BlockId.IronBlock, BlockId.StoneBricks, BlockId.Sandstone, BlockId.CharcoalBlock, BlockId.CutSandstone, BlockId.StoneTiles, BlockId.DarkLog, BlockId.DarkLeaves, BlockId.DarkPlanks, BlockId.Water, BlockId.Bed]) {
      for (const faceY of [0, 1] as const) {
        const tile = textureTile(block, faceY)
        expect(tile).toBeGreaterThanOrEqual(0)
        expect(tile).toBeLessThan(ATLAS_COLUMNS)
        const [u0, v0, u1, v1] = atlasUV(tile)
        expect(u0).toBeGreaterThanOrEqual(0)
        expect(u1).toBeLessThanOrEqual(1)
        expect(u0).toBeLessThan(u1)
        expect(v0).toBeLessThan(v1)
      }
    }
    expect(textureTile(BlockId.Planks, 0)).not.toBe(textureTile(BlockId.Log, 0))
    expect(textureTile(BlockId.Planks, 1)).not.toBe(textureTile(BlockId.Log, 1))
    expect(textureTile(BlockId.Workbench, 0)).not.toBe(textureTile(BlockId.Planks, 0))
    expect(textureTile(BlockId.Workbench, 1)).not.toBe(textureTile(BlockId.Planks, 1))
    expect(textureTile(BlockId.Workbench, 0)).not.toBe(textureTile(BlockId.Dirt, 0))
    expect(textureTile(BlockId.Log, 1)).toBe(textureTile(BlockId.Log, -1))
    expect(textureTile(BlockId.Log, 0)).not.toBe(textureTile(BlockId.Log, 1))
    expect(textureTile(BlockId.Log, 0)).toBe(6)
    expect(textureTile(BlockId.DarkLog, 0)).toBe(26)
    expect(textureTile(BlockId.DarkLog, 1)).toBe(27)
    expect(textureTile(BlockId.DarkLog, -1)).toBe(27)
    expect(textureTile(BlockId.DarkLeaves, 0)).toBe(28)
    expect(textureTile(BlockId.Planks, 0)).toBe(12)
    expect(textureTile(BlockId.Planks, 1)).toBe(8)
    expect(textureTile(BlockId.DarkPlanks, 0)).toBe(30)
    expect(textureTile(BlockId.DarkPlanks, 1)).toBe(31)
  })
})
