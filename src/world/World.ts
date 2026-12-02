import { createNoise2D } from 'simplex-noise'
import { BlockId, isBlockId } from './blocks'
import { Chunk } from './Chunk'
import { CaveTerrain } from './CaveTerrain'
import { CaveNetworkTerrain } from './CaveNetworkTerrain'
import type { CaveEntrance } from './CaveTerrain'
import { VillageTerrain } from './VillageTerrain'
import type { VillageSite } from './VillageTerrain'
import { CHUNK_SIZE, WORLD_HEIGHT, chunkCoordinate, chunkKey, chunksAffectedByEdit, localCoordinate } from './coordinates'

function hashSeed(seed: string): number {
  let hash = 2166136261
  for (let i = 0; i < seed.length; i++) {
    hash ^= seed.charCodeAt(i)
    hash = Math.imul(hash, 16777619)
  }
  return hash >>> 0
}

function seededRandom(seed: number): () => number {
  let state = seed
  return () => {
    state += 0x6d2b79f5
    let value = state
    value = Math.imul(value ^ (value >>> 15), value | 1)
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61)
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296
  }
}

export const WATER_LEVEL = 12

export class World {
  private readonly chunks = new Map<string, Chunk>()
  private readonly noise: ReturnType<typeof createNoise2D>
  private readonly caves: CaveTerrain
  private readonly caveNetwork: CaveNetworkTerrain
  private readonly villages: VillageTerrain
  private readonly seedHash: number
  private readonly decoratedCells = new Set<string>()
  private readonly dirtyChunks = new Set<string>()

  constructor(readonly seed: string, readonly terrainVersion: 1 | 2 | 3 | 4 | 5 = 1) {
    this.seedHash = hashSeed(seed)
    this.noise = createNoise2D(seededRandom(this.seedHash))
    this.caves = new CaveTerrain(this.seedHash, (x, z) => this.surfaceHeight(x, z))
    this.caveNetwork = new CaveNetworkTerrain(this.seedHash, (x, z) => this.surfaceHeight(x, z))
    this.villages = new VillageTerrain(this.seedHash, (x, z) => this.surfaceHeight(x, z), (x, z) => this.biomeAt(x, z), terrainVersion >= 4)
  }

  get chunkCount(): number {
    return this.chunks.size
  }

  biomeAt(x: number, z: number): 'meadow' | 'umbral-grove' {
    const boundary = 18 + this.noise(x / 45 + 317, z / 45 - 219) * 9
    return x + z > boundary ? 'umbral-grove' : 'meadow'
  }

  getChunk(x: number, z: number): Chunk | undefined {
    return this.chunks.get(chunkKey(x, z))
  }

  generateChunk(x: number, z: number): Chunk {
    const key = chunkKey(x, z)
    const existing = this.chunks.get(key)
    if (existing) return existing

    const chunk = new Chunk(x, z)
    for (let localZ = 0; localZ < CHUNK_SIZE; localZ++) {
      for (let localX = 0; localX < CHUNK_SIZE; localX++) {
        const worldX = x * CHUNK_SIZE + localX
        const worldZ = z * CHUNK_SIZE + localZ
        const surface = this.surfaceHeight(worldX, worldZ)
        const site = this.terrainVersion >= 2 ? this.villages.site(Math.floor(worldX / 64), Math.floor(worldZ / 64)) : null
        const caveAllowed = this.terrainVersion >= 3 && !this.villages.reserved(worldX, worldZ)
        const roof = site && (this.terrainVersion >= 4
          ? worldX >= site.x - 1 && worldX <= site.x + 17 && worldZ >= site.z - 1 && worldZ <= site.z + 16
          : worldX >= site.x && worldX <= site.x + 12 && worldZ >= site.z && worldZ <= site.z + 4)
          ? site.base + (this.terrainVersion >= 4 ? 6 : 4) : surface
        for (let y = 0; y <= Math.max(surface, roof); y++) {
          const structure = this.terrainVersion >= 2 ? this.villages.blockAt(worldX, y, worldZ, surface) : undefined
          if (structure !== undefined) {
            if (structure !== BlockId.Air) chunk.set(localX, y, localZ, structure)
            continue
          }
          if (y > surface) continue
          if (this.terrainVersion === 2 && !site && this.caves.isCave(worldX, y, worldZ, surface)) continue
          if (caveAllowed && this.caveNetwork.isCave(worldX, y, worldZ, surface)) continue
          let block = y === surface
            ? (surface < 12 ? BlockId.Sand : BlockId.Grass)
            : y >= surface - 3 ? BlockId.Dirt : BlockId.Stone
          if (block === BlockId.Stone && y >= 2 && y <= 15 && this.ironOreAt(worldX, y, worldZ)) block = BlockId.IronOre
          chunk.set(localX, y, localZ, block)
        }
        for (let y = surface + 1; y <= WATER_LEVEL; y++) chunk.set(localX, y, localZ, BlockId.Water)
      }
    }
    this.chunks.set(key, chunk)
    for (const neighbor of [[x, z], [x - 1, z], [x + 1, z], [x, z - 1], [x, z + 1]]) this.dirtyChunks.add(chunkKey(neighbor[0], neighbor[1]))
    return chunk
  }

  consumeDirtyChunks(): Set<string> {
    const dirty = new Set(this.dirtyChunks)
    this.dirtyChunks.clear()
    return dirty
  }

  private ironOreAt(x: number, y: number, z: number): boolean {
    const cellX = Math.floor(x / 3)
    const cellY = Math.floor(y / 3)
    const cellZ = Math.floor(z / 3)
    let hash = this.seedHash ^ Math.imul(cellX, 0x45d9f3b) ^ Math.imul(cellY, 0x27d4eb2d) ^ Math.imul(cellZ, 0x165667b1)
    hash = Math.imul(hash ^ (hash >>> 16), 0x45d9f3b)
    if (((hash ^ (hash >>> 16)) >>> 0) % 37 !== 0) return false
    const dx = x - cellX * 3 - 1
    const dy = y - cellY * 3 - 1
    const dz = z - cellZ * 3 - 1
    return dx * dx + dy * dy + dz * dz <= 2
  }

  generateRegion(minChunkX: number, maxChunkX: number, minChunkZ: number, maxChunkZ: number): void {
    for (let z = minChunkZ; z <= maxChunkZ; z++) {
      for (let x = minChunkX; x <= maxChunkX; x++) {
        this.generateChunk(x, z)
      }
    }
    this.generateTrees(minChunkX - 1, maxChunkX + 1, minChunkZ - 1, maxChunkZ + 1)
  }

  private generateTrees(minChunkX: number, maxChunkX: number, minChunkZ: number, maxChunkZ: number): void {
    const minX = minChunkX * CHUNK_SIZE
    const maxX = (maxChunkX + 1) * CHUNK_SIZE - 1
    const minZ = minChunkZ * CHUNK_SIZE
    const maxZ = (maxChunkZ + 1) * CHUNK_SIZE - 1
    const cellSize = 8
    for (let cellZ = Math.floor(minZ / cellSize); cellZ <= Math.floor(maxZ / cellSize); cellZ++) {
      for (let cellX = Math.floor(minX / cellSize); cellX <= Math.floor(maxX / cellSize); cellX++) {
        let hash = this.seedHash ^ Math.imul(cellX, 0x45d9f3b) ^ Math.imul(cellZ, 0x27d4eb2d)
        hash = Math.imul(hash ^ (hash >>> 16), 0x45d9f3b)
        hash = (hash ^ (hash >>> 16)) >>> 0
        const cellKey = `${cellX},${cellZ}`
        if (this.decoratedCells.has(cellKey)) continue
        const x = cellX * cellSize + 1 + (hash % 6)
        const z = cellZ * cellSize + 1 + ((hash >>> 8) % 6)
        const grove = this.biomeAt(x, z) === 'umbral-grove'
        const footprint = grove ? 3 : 2
        if (!this.containsCell(x - footprint, 1, z - footprint) || !this.containsCell(x + footprint, 1, z + footprint)) continue
        this.decoratedCells.add(cellKey)
        if (hash % (grove ? 7 : 3) === 0) continue
        if (Math.abs(x) < 9 && Math.abs(z) < 9) continue
        if (this.terrainVersion >= 2 && this.villages.reserved(x, z)) continue
        const ground = this.surfaceHeight(x, z)
        if (this.getBlock(x, ground, z) !== BlockId.Grass || ground + 12 >= WORLD_HEIGHT) continue
        const trunkHeight = grove ? 6 + ((hash >>> 16) % 3) : 4 + ((hash >>> 16) & 1)
        for (let y = 1; y <= trunkHeight; y++) this.setBlock(x, ground + y, z, grove ? BlockId.DarkLog : BlockId.Log)
        const crownY = ground + trunkHeight
        const conifer = grove && ((hash >>> 20) & 1) === 1
        for (let dy = grove ? -4 : -2; dy <= (grove ? 2 : 1); dy++) {
          const radius = conifer ? (dy >= 1 ? 0 : dy === 0 ? 1 : dy % 2 === 0 ? 2 : 3)
            : grove ? (dy === 2 ? 1 : dy === 1 || dy === -3 || dy === -4 ? 2 : 3)
              : dy === 1 ? 1 : 2
          for (let dz = -radius; dz <= radius; dz++) {
            for (let dx = -radius; dx <= radius; dx++) {
              if (dx === 0 && dz === 0 && dy <= 0) continue
              if (Math.abs(dx) === radius && Math.abs(dz) === radius && radius > 1) continue
              const leafY = crownY + dy
              if (this.getBlock(x + dx, leafY, z + dz) === BlockId.Air) {
                this.setBlock(x + dx, leafY, z + dz, grove ? BlockId.DarkLeaves : BlockId.Leaves)
              }
            }
          }
        }
      }
    }
  }

  getBlock(x: number, y: number, z: number): BlockId {
    if (!Number.isInteger(x) || !Number.isInteger(y) || !Number.isInteger(z) || y < 0 || y >= WORLD_HEIGHT) {
      return BlockId.Air
    }
    const chunk = this.getChunk(chunkCoordinate(x), chunkCoordinate(z))
    return chunk?.get(localCoordinate(x), y, localCoordinate(z)) ?? BlockId.Air
  }

  containsCell(x: number, y: number, z: number): boolean {
    return Number.isInteger(x) && Number.isInteger(y) && Number.isInteger(z) &&
      y >= 0 && y < WORLD_HEIGHT && this.getChunk(chunkCoordinate(x), chunkCoordinate(z)) !== undefined
  }

  setBlock(x: number, y: number, z: number, block: BlockId): boolean {
    if (!isBlockId(block) || !this.containsCell(x, y, z) || (y === 0 && block === BlockId.Air)) {
      return false
    }
    const chunk = this.getChunk(chunkCoordinate(x), chunkCoordinate(z))
    if (!chunk) return false
    const localX = localCoordinate(x)
    const localZ = localCoordinate(z)
    if (chunk.get(localX, y, localZ) === block) return true
    if (!chunk.set(localX, y, localZ, block)) return false
    for (const [cx, cz] of chunksAffectedByEdit(x, z)) this.dirtyChunks.add(chunkKey(cx, cz))
    return true
  }

  surfaceHeight(x: number, z: number): number {
    const broad = this.noise(x / 54, z / 54) * 6
    const detail = this.noise(x / 21 + 100, z / 21 - 100) * 2.5
    const surface = Math.max(7, Math.min(WORLD_HEIGHT - 8, Math.floor(17 + broad + detail)))
    if (this.terrainVersion < 5 || surface >= WATER_LEVEL) return surface
    // Deepen occasional parts of existing ponds without changing their shores.
    const pocket = this.noise(x / 18 + 733, z / 18 - 479)
    const depth = Math.min(5, Math.max(0, Math.floor((pocket - 0.02) * 10)))
    return Math.max(4, surface - depth)
  }

  caveEntrance(cellX: number, cellZ: number): CaveEntrance | null {
    if (this.terrainVersion === 1 || this.villages.site(cellX, cellZ)) return null
    return this.terrainVersion === 2 ? this.caves.entrance(cellX, cellZ) : this.caveNetwork.entrance(cellX, cellZ)
  }

  villageSite(cellX: number, cellZ: number): VillageSite | null {
    return this.terrainVersion >= 2 ? this.villages.site(cellX, cellZ) : null
  }

  naturalFluidAt(x: number, y: number, z: number): BlockId.Water | BlockId.Air {
    return y > this.surfaceHeight(x, z) && y <= WATER_LEVEL ? BlockId.Water : BlockId.Air
  }
}
