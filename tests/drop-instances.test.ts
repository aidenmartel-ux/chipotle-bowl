import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import { DroppedBlock } from '../src/entities/DroppedBlock'
import { DropInstances } from '../src/render/DropInstances'
import { BlockId } from '../src/world/blocks'

describe('instanced drop rendering', () => {
  it('grows past its initial capacity without losing positions or block colors', () => {
    const scene = new THREE.Scene()
    const visuals = new DropInstances(scene)
    const drops = Array.from({ length: 1000 }, (_, index) => ({
      item: new DroppedBlock(index % 2 ? BlockId.DarkLog : BlockId.Dirt, index, 20, -5),
    }))
    visuals.update(drops, 2)
    const meshes = scene.children.filter(child => child instanceof THREE.InstancedMesh)
    expect(meshes).toHaveLength(1)
    const mesh = meshes[0] as THREE.InstancedMesh
    expect(mesh.count).toBe(1000)
    expect(mesh.instanceMatrix.count).toBeGreaterThanOrEqual(1000)
    const first = new THREE.Matrix4()
    const last = new THREE.Matrix4()
    mesh.getMatrixAt(0, first)
    mesh.getMatrixAt(999, last)
    expect(new THREE.Vector3().setFromMatrixPosition(first).x).toBeCloseTo(0.5)
    expect(new THREE.Vector3().setFromMatrixPosition(last).x).toBeCloseTo(999.5)
    expect(mesh.getColorAt(0, new THREE.Color()).equals(mesh.getColorAt(1, new THREE.Color()))).toBe(false)
    visuals.dispose()
    expect(scene.children).toHaveLength(0)
  })

  it('removes stale instances after pickup or expiry and supports repeated reuse', () => {
    const scene = new THREE.Scene()
    const visuals = new DropInstances(scene)
    const drops = Array.from({ length: 65 }, (_, index) => ({ item: new DroppedBlock(BlockId.Stone, index, 5, 0) }))
    visuals.update(drops, 0)
    let mesh = scene.children[0] as THREE.InstancedMesh
    expect(mesh.count).toBe(65)
    visuals.update(drops.slice(0, 1), 1)
    mesh = scene.children[0] as THREE.InstancedMesh
    expect(mesh.count).toBe(1)
    expect(mesh.visible).toBe(true)
    visuals.update([], 2)
    expect(mesh.count).toBe(0)
    expect(mesh.visible).toBe(false)
    visuals.update(drops.slice(0, 2), 3)
    expect(mesh.count).toBe(2)
    expect(scene.children).toHaveLength(1)
    visuals.dispose()
  })
})
