export const CHUNK_SIZE = 16
export const WORLD_HEIGHT = 48

export function chunkCoordinate(blockCoordinate: number): number {
  return Math.floor(blockCoordinate / CHUNK_SIZE)
}

export function localCoordinate(blockCoordinate: number): number {
  return ((blockCoordinate % CHUNK_SIZE) + CHUNK_SIZE) % CHUNK_SIZE
}

export function chunkKey(chunkX: number, chunkZ: number): string {
  return `${chunkX},${chunkZ}`
}

export function chunksAffectedByEdit(blockX: number, blockZ: number): Array<[number, number]> {
  const x = chunkCoordinate(blockX)
  const z = chunkCoordinate(blockZ)
  const chunks: Array<[number, number]> = [[x, z]]
  if (localCoordinate(blockX) === 0) chunks.push([x - 1, z])
  if (localCoordinate(blockX) === CHUNK_SIZE - 1) chunks.push([x + 1, z])
  if (localCoordinate(blockZ) === 0) chunks.push([x, z - 1])
  if (localCoordinate(blockZ) === CHUNK_SIZE - 1) chunks.push([x, z + 1])
  return chunks
}
