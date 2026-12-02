import { BlockId, isBlockId } from './blocks'
import { CHUNK_SIZE, WORLD_HEIGHT } from './coordinates'

export class Chunk {
  readonly blocks = new Uint8Array(CHUNK_SIZE * CHUNK_SIZE * WORLD_HEIGHT)

  constructor(readonly x: number, readonly z: number) {}

  get(x: number, y: number, z: number): BlockId {
    if (!Number.isInteger(x) || !Number.isInteger(y) || !Number.isInteger(z) ||
      x < 0 || x >= CHUNK_SIZE || z < 0 || z >= CHUNK_SIZE || y < 0 || y >= WORLD_HEIGHT) {
      return BlockId.Air
    }
    return this.blocks[this.index(x, y, z)] as BlockId
  }

  set(x: number, y: number, z: number, block: BlockId): boolean {
    if (!Number.isInteger(x) || !Number.isInteger(y) || !Number.isInteger(z) || !isBlockId(block) ||
      x < 0 || x >= CHUNK_SIZE || z < 0 || z >= CHUNK_SIZE || y < 0 || y >= WORLD_HEIGHT) {
      return false
    }
    this.blocks[this.index(x, y, z)] = block
    return true
  }

  private index(x: number, y: number, z: number): number {
    return (y * CHUNK_SIZE + z) * CHUNK_SIZE + x
  }
}
