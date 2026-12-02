import * as THREE from 'three'
import { BlockId } from '../world/blocks'
import { Chunk } from '../world/Chunk'
import { CHUNK_SIZE, WORLD_HEIGHT } from '../world/coordinates'
import { World } from '../world/World'
import { bedHeight, bedTopTurns, isBedBlock } from '../world/BedBlocks'
import { ATLAS_COLUMNS, atlasUV, textureTile } from './TextureAtlas'

type Corner = readonly [number, number, number]
type Face = {
  normal: Corner
  corners: readonly [Corner, Corner, Corner, Corner]
}
type VertexBucket = { positions: number[]; normals: number[]; uvs: number[]; indices: number[] }

const FACES: readonly Face[] = [
  { normal: [1, 0, 0], corners: [[1, 0, 1], [1, 0, 0], [1, 1, 0], [1, 1, 1]] },
  { normal: [-1, 0, 0], corners: [[0, 0, 0], [0, 0, 1], [0, 1, 1], [0, 1, 0]] },
  { normal: [0, 1, 0], corners: [[0, 1, 1], [1, 1, 1], [1, 1, 0], [0, 1, 0]] },
  { normal: [0, -1, 0], corners: [[0, 0, 0], [1, 0, 0], [1, 0, 1], [0, 0, 1]] },
  { normal: [0, 0, 1], corners: [[0, 0, 1], [1, 0, 1], [1, 1, 1], [0, 1, 1]] },
  { normal: [0, 0, -1], corners: [[1, 0, 0], [0, 0, 0], [0, 1, 0], [1, 1, 0]] },
]
const TILE_UVS = Array.from({ length: ATLAS_COLUMNS }, (_, tile) => atlasUV(tile))

function mergedAttribute(first: number[], second: number[], third: number[], itemSize: number): THREE.BufferAttribute {
  const values = new Float32Array(first.length + second.length + third.length)
  values.set(first)
  values.set(second, first.length)
  values.set(third, first.length + second.length)
  return new THREE.BufferAttribute(values, itemSize)
}

function adjacentBlock(world: World, chunk: Chunk, x: number, y: number, z: number, nx: number, ny: number, nz: number): BlockId {
  const localX = x + nx
  const localY = y + ny
  const localZ = z + nz
  if (localX >= 0 && localX < CHUNK_SIZE && localZ >= 0 && localZ < CHUNK_SIZE) {
    return chunk.get(localX, localY, localZ)
  }
  return world.getBlock(chunk.x * CHUNK_SIZE + localX, localY, chunk.z * CHUNK_SIZE + localZ)
}

function faceVisible(block: BlockId, adjacent: BlockId): boolean {
  if (adjacent === BlockId.Air) return true
  if (block === BlockId.Water) return false
  if (block === BlockId.Glass) return adjacent === BlockId.Water || isBedBlock(adjacent)
  if (!isBedBlock(block) && isBedBlock(adjacent)) return true
  return adjacent === BlockId.Glass || adjacent === BlockId.Water
}

export function visibleFaceCount(world: World, chunk: Chunk): number {
  let count = 0
  for (let y = 0; y < WORLD_HEIGHT; y++) {
    for (let z = 0; z < CHUNK_SIZE; z++) {
      for (let x = 0; x < CHUNK_SIZE; x++) {
        if (chunk.get(x, y, z) === BlockId.Air) continue
        for (const { normal } of FACES) {
          if (faceVisible(chunk.get(x, y, z), adjacentBlock(world, chunk, x, y, z, normal[0], normal[1], normal[2]))) count++
        }
      }
    }
  }
  return count
}

export function meshChunk(world: World, chunk: Chunk): THREE.BufferGeometry {
  const opaque: VertexBucket = { positions: [], normals: [], uvs: [], indices: [] }
  const glass: VertexBucket = { positions: [], normals: [], uvs: [], indices: [] }
  const water: VertexBucket = { positions: [], normals: [], uvs: [], indices: [] }

  for (let y = 0; y < WORLD_HEIGHT; y++) {
    for (let z = 0; z < CHUNK_SIZE; z++) {
      for (let x = 0; x < CHUNK_SIZE; x++) {
        const block = chunk.get(x, y, z)
        if (block === BlockId.Air) continue
        const height = isBedBlock(block) ? bedHeight(world, { x: chunk.x * CHUNK_SIZE + x, y, z: chunk.z * CHUNK_SIZE + z }) : 1
        for (const face of FACES) {
          const [nx, ny, nz] = face.normal
          if (!faceVisible(block, adjacentBlock(world, chunk, x, y, z, nx, ny, nz))) continue

          const bucket = block === BlockId.Glass ? glass : block === BlockId.Water ? water : opaque
          const offset = bucket.positions.length / 3
          const grove = block === BlockId.Grass && world.biomeAt(chunk.x * CHUNK_SIZE + x, chunk.z * CHUNK_SIZE + z) === 'umbral-grove'
          const [u0, v0, u1, v1] = TILE_UVS[textureTile(block, ny, grove)]
          for (let i = 0; i < 4; i++) {
            const [px, py, pz] = face.corners[i]
            bucket.positions.push(x + px, y + (py === 1 ? height : 0), z + pz)
            bucket.normals.push(nx, ny, nz)
          }
          if (ny > 0 && isBedBlock(block)) {
            const corners = [[u0, v0], [u1, v0], [u1, v1], [u0, v1]]
            const turns = bedTopTurns(block)
            for (let i = 0; i < 4; i++) bucket.uvs.push(...corners[(i + turns) % 4])
          } else bucket.uvs.push(u0, v0, u1, v0, u1, v1, u0, v1)
          bucket.indices.push(offset, offset + 1, offset + 2, offset, offset + 2, offset + 3)
        }
      }
    }
  }

  const geometry = new THREE.BufferGeometry()
  const glassVertexOffset = opaque.positions.length / 3
  const waterVertexOffset = glassVertexOffset + glass.positions.length / 3
  geometry.setAttribute('position', mergedAttribute(opaque.positions, glass.positions, water.positions, 3))
  geometry.setAttribute('normal', mergedAttribute(opaque.normals, glass.normals, water.normals, 3))
  geometry.setAttribute('uv', mergedAttribute(opaque.uvs, glass.uvs, water.uvs, 2))
  const vertexCount = waterVertexOffset + water.positions.length / 3
  const indices = vertexCount > 65535
    ? new Uint32Array(opaque.indices.length + glass.indices.length + water.indices.length)
    : new Uint16Array(opaque.indices.length + glass.indices.length + water.indices.length)
  indices.set(opaque.indices)
  for (let i = 0; i < glass.indices.length; i++) indices[opaque.indices.length + i] = glass.indices[i] + glassVertexOffset
  for (let i = 0; i < water.indices.length; i++) indices[opaque.indices.length + glass.indices.length + i] = water.indices[i] + waterVertexOffset
  geometry.setIndex(new THREE.BufferAttribute(indices, 1))
  geometry.addGroup(0, opaque.indices.length, 0)
  geometry.addGroup(opaque.indices.length, glass.indices.length, 1)
  geometry.addGroup(opaque.indices.length + glass.indices.length, water.indices.length, 2)
  geometry.computeBoundingSphere()
  return geometry
}
