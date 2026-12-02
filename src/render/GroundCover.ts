import * as THREE from 'three'
import { groundPlantsInChunk, type GroundPlant } from '../world/GroundCover'
import { World } from '../world/World'
import { chunkKey } from '../world/coordinates'

function plantTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas')
  canvas.width = 16
  canvas.height = 16
  const context = canvas.getContext('2d')!
  context.fillStyle = '#ffffff'
  for (const [x, y, width, height] of [
    [7, 7, 2, 9], [4, 10, 2, 6], [10, 9, 2, 7], [2, 7, 2, 2],
    [3, 8, 2, 2], [5, 6, 2, 2], [9, 5, 2, 2], [12, 6, 2, 2],
  ]) context.fillRect(x, y, width, height)
  const texture = new THREE.CanvasTexture(canvas)
  texture.magFilter = THREE.NearestFilter
  texture.minFilter = THREE.NearestFilter
  texture.colorSpace = THREE.SRGBColorSpace
  return texture
}

function crossedPlanes(): THREE.BufferGeometry {
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute([
    -0.35, 0, -0.35, 0.35, 0, 0.35, 0.35, 0.7, 0.35, -0.35, 0.7, -0.35,
    -0.35, 0, 0.35, 0.35, 0, -0.35, 0.35, 0.7, -0.35, -0.35, 0.7, 0.35,
  ], 3))
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute([
    0, 0, 1, 0, 1, 1, 0, 1, 0, 0, 1, 0, 1, 1, 0, 1,
  ], 2))
  geometry.setIndex([0, 1, 2, 0, 2, 3, 4, 5, 6, 4, 6, 7])
  geometry.computeVertexNormals()
  return geometry
}

/** One bounded draw batch for the visible chunks; positions update only when chunks change. */
export class GroundCover {
  private readonly geometry = crossedPlanes()
  private readonly texture = plantTexture()
  private readonly material = new THREE.MeshLambertMaterial({ map: this.texture, alphaTest: 0.5, side: THREE.DoubleSide })
  private readonly plantsByChunk = new Map<string, GroundPlant[]>()
  private readonly transform = new THREE.Object3D()
  private readonly groveColor = new THREE.Color('#496f5a')
  private readonly meadowColor = new THREE.Color('#8fa957')
  private mesh: THREE.InstancedMesh
  private capacity = 64

  constructor(private readonly scene: THREE.Scene, private readonly world: World) {
    this.mesh = this.createMesh(this.capacity)
    this.scene.add(this.mesh)
  }

  updateChunk(chunkX: number, chunkZ: number): void {
    const key = chunkKey(chunkX, chunkZ)
    const plants = groundPlantsInChunk(this.world, chunkX, chunkZ)
    if (plants.length) this.plantsByChunk.set(key, plants)
    else this.plantsByChunk.delete(key)
    this.rebuildInstances()
  }

  removeChunk(chunkX: number, chunkZ: number): void {
    if (!this.plantsByChunk.delete(chunkKey(chunkX, chunkZ))) return
    this.rebuildInstances()
  }

  dispose(): void {
    this.plantsByChunk.clear()
    this.scene.remove(this.mesh)
    this.mesh.dispose()
    this.geometry.dispose()
    this.material.dispose()
    this.texture.dispose()
  }

  private createMesh(capacity: number): THREE.InstancedMesh {
    const mesh = new THREE.InstancedMesh(this.geometry, this.material, capacity)
    mesh.count = 0
    mesh.visible = false
    mesh.frustumCulled = false
    return mesh
  }

  private rebuildInstances(): void {
    let count = 0
    for (const plants of this.plantsByChunk.values()) count += plants.length
    if (count > this.capacity) {
      while (this.capacity < count) this.capacity *= 2
      const previous = this.mesh
      this.mesh = this.createMesh(this.capacity)
      this.scene.remove(previous)
      previous.dispose()
      this.scene.add(this.mesh)
    }
    this.mesh.count = count
    this.mesh.visible = count > 0
    let index = 0
    for (const plants of this.plantsByChunk.values()) for (const plant of plants) {
      this.transform.position.set(plant.x + 0.5, plant.y, plant.z + 0.5)
      this.transform.rotation.set(0, plant.rotation, 0)
      this.transform.scale.setScalar(plant.scale)
      this.transform.updateMatrix()
      this.mesh.setMatrixAt(index, this.transform.matrix)
      this.mesh.setColorAt(index, plant.grove ? this.groveColor : this.meadowColor)
      index++
    }
    if (count) {
      this.mesh.instanceMatrix.needsUpdate = true
      if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true
    }
  }
}
