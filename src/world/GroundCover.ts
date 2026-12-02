import { BlockId } from './blocks'
import { CHUNK_SIZE } from './coordinates'
import { World } from './World'

export type GroundPlant = { x: number; y: number; z: number; grove: boolean; scale: number; rotation: number }

function hash(seed: string, x: number, z: number): number {
  let value = 2166136261
  for (let index = 0; index < seed.length; index++) value = Math.imul(value ^ seed.charCodeAt(index), 16777619)
  value = Math.imul(value ^ x, 0x45d9f3b)
  value = Math.imul(value ^ z, 0x27d4eb2d)
  value = Math.imul(value ^ (value >>> 16), 0x45d9f3b)
  return (value ^ (value >>> 16)) >>> 0
}

/** Visual-only seeded plants. Existing grass edits take effect whenever a chunk is rebuilt. */
export function groundPlantsInChunk(world: World, chunkX: number, chunkZ: number): GroundPlant[] {
  const plants: GroundPlant[] = []
  for (let localZ = 0; localZ < CHUNK_SIZE; localZ++) {
    for (let localX = 0; localX < CHUNK_SIZE; localX++) {
      const x = chunkX * CHUNK_SIZE + localX
      const z = chunkZ * CHUNK_SIZE + localZ
      if (Math.abs(x) < 8 && Math.abs(z) < 8) continue
      const grove = world.biomeAt(x, z) === 'umbral-grove'
      const value = hash(world.seed, x, z)
      if (value % 100 >= (grove ? 23 : 9)) continue
      const ground = world.surfaceHeight(x, z)
      if (world.getBlock(x, ground, z) !== BlockId.Grass || world.getBlock(x, ground + 1, z) !== BlockId.Air) continue
      plants.push({ x, y: ground + 1, z, grove, scale: 0.75 + (value % 5) * 0.1, rotation: (value % 16) * Math.PI / 8 })
    }
  }
  return plants
}
