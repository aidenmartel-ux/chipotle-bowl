import { describe, expect, it } from 'vitest'
import { BlockId } from '../src/world/blocks'
import { World } from '../src/world/World'
import { meshChunk, visibleFaceCount } from '../src/render/ChunkMesher'
import { canPlaceBlock, raycastBlocks } from '../src/player/BlockInteraction'

describe('repeated block edits at a chunk boundary', () => {
  it('keeps targeting, storage, and visible geometry in sync', () => {
    const world = new World('edit-loop')
    const left = world.generateChunk(0, 0)
    const right = world.generateChunk(1, 0)
    left.blocks.fill(BlockId.Air)
    right.blocks.fill(BlockId.Air)
    world.setBlock(15, 2, 0, BlockId.Stone)
    world.setBlock(16, 2, 0, BlockId.Stone)
    const origin = { x: 15.5, y: 2.5, z: 2.5 }
    const direction = { x: 0, y: 0, z: -1 }
    const player = { x: 15.5, y: 1, z: 2.5 }

    for (let i = 0; i < 40; i++) {
      const hit = raycastBlocks(world, origin, direction)
      expect(hit).toMatchObject({ x: 15, y: 2, z: 0, normalZ: 1 })
      expect(world.setBlock(hit!.x, hit!.y, hit!.z, BlockId.Air)).toBe(true)
      expect(visibleFaceCount(world, right)).toBe(6)
      expect(canPlaceBlock(world, player, 15, 2, 0)).toBe(true)
      expect(world.setBlock(15, 2, 0, BlockId.Dirt)).toBe(true)
      expect(visibleFaceCount(world, left)).toBe(5)
      expect(visibleFaceCount(world, right)).toBe(5)
    }

    const leftMesh = meshChunk(world, left)
    const rightMesh = meshChunk(world, right)
    expect(leftMesh.getAttribute('position').count).toBe(20)
    expect(rightMesh.getAttribute('position').count).toBe(20)
    leftMesh.dispose()
    rightMesh.dispose()
  })
})
