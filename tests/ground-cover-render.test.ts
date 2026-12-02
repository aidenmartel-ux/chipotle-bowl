import * as THREE from 'three'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { GroundCover } from '../src/render/GroundCover'
import { groundPlantsInChunk } from '../src/world/GroundCover'
import { World } from '../src/world/World'
import { BlockId } from '../src/world/blocks'

afterEach(() => vi.unstubAllGlobals())

describe('batched ground-cover rendering', () => {
  it('keeps one mesh across growth, edits, chunk removal, and disposal', () => {
    vi.stubGlobal('document', { createElement: () => ({ width: 16, height: 16,
      getContext: () => ({ fillStyle: '', fillRect() {} }) }) })
    const world = new World('ground-cover-render')
    world.generateRegion(-1, 0, -1, 0)
    const scene = new THREE.Scene()
    const cover = new GroundCover(scene, world)
    expect(scene.children).toHaveLength(1)
    const chunks = [[-1, -1], [-1, 0], [0, -1], [0, 0]] as const
    for (const [x, z] of chunks) cover.updateChunk(x, z)
    let mesh = scene.children[0] as THREE.InstancedMesh
    const initial = chunks.reduce((total, [x, z]) => total + groundPlantsInChunk(world, x, z).length, 0)
    expect(mesh.count).toBe(initial)
    expect(mesh.instanceMatrix.count).toBeGreaterThanOrEqual(initial)
    expect(scene.children).toHaveLength(1)
    cover.updateChunk(chunks[0][0], chunks[0][1])
    expect((scene.children[0] as THREE.InstancedMesh).count).toBe(initial)

    const [chunkX, chunkZ] = chunks.find(([x, z]) => groundPlantsInChunk(world, x, z).length > 0)!
    const plant = groundPlantsInChunk(world, chunkX, chunkZ)[0]
    expect(world.setBlock(plant.x, plant.y, plant.z, BlockId.Planks)).toBe(true)
    cover.updateChunk(chunkX, chunkZ)
    mesh = scene.children[0] as THREE.InstancedMesh
    expect(mesh.count).toBe(initial - 1)
    expect(scene.children).toHaveLength(1)
    expect(world.setBlock(plant.x, plant.y, plant.z, BlockId.Air)).toBe(true)
    cover.updateChunk(chunkX, chunkZ)
    mesh = scene.children[0] as THREE.InstancedMesh
    expect(mesh.count).toBe(initial)
    cover.removeChunk(chunkX, chunkZ)
    expect(mesh.count).toBe(initial - groundPlantsInChunk(world, chunkX, chunkZ).length)
    cover.updateChunk(chunkX, chunkZ)
    expect(mesh.count).toBe(initial)
    cover.dispose()
    expect(scene.children).toHaveLength(0)
  })
})
