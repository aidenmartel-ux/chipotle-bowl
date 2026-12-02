import * as THREE from 'three'
import type { DroppedBlock } from '../entities/DroppedBlock'
import { BlockId, type SolidBlock } from '../world/blocks'

const DROP_COLORS = new Map<SolidBlock, THREE.Color>([
  [BlockId.Grass, new THREE.Color('#81a951')],
  [BlockId.Dirt, new THREE.Color('#846449')],
  [BlockId.Stone, new THREE.Color('#83898e')],
  [BlockId.Sand, new THREE.Color('#caaa6a')],
  [BlockId.Log, new THREE.Color('#68472b')],
  [BlockId.Leaves, new THREE.Color('#4f8240')],
  [BlockId.Planks, new THREE.Color('#ad7947')],
  [BlockId.Workbench, new THREE.Color('#68432b')],
  [BlockId.Cobblestone, new THREE.Color('#687078')],
  [BlockId.Furnace, new THREE.Color('#59636d')],
  [BlockId.SmoothStone, new THREE.Color('#a2a8aa')],
  [BlockId.Glass, new THREE.Color('#8bc4d2')],
  [BlockId.Lantern, new THREE.Color('#e5bd74')],
  [BlockId.Chest, new THREE.Color('#97623b')],
  [BlockId.IronOre, new THREE.Color('#8b7a70')],
  [BlockId.IronBlock, new THREE.Color('#aebcc2')],
  [BlockId.StoneBricks, new THREE.Color('#8d979a')],
  [BlockId.Sandstone, new THREE.Color('#c6a46a')],
  [BlockId.CharcoalBlock, new THREE.Color('#3b4148')],
  [BlockId.CutSandstone, new THREE.Color('#d8ba83')],
  [BlockId.StoneTiles, new THREE.Color('#a0aaab')],
  [BlockId.DarkLog, new THREE.Color('#483836')],
  [BlockId.DarkLeaves, new THREE.Color('#365a50')],
  [BlockId.DarkPlanks, new THREE.Color('#5b4439')],
  [BlockId.Bed, new THREE.Color('#784f62')],
])

/** Draws the existing independent drop entities in one GPU draw call. */
export class DropInstances {
  private readonly geometry = new THREE.BoxGeometry(0.28, 0.28, 0.28)
  private readonly material = new THREE.MeshLambertMaterial({ color: '#ffffff' })
  private readonly transform = new THREE.Object3D()
  private mesh: THREE.InstancedMesh
  private capacity = 64

  constructor(private readonly scene: THREE.Scene) {
    this.mesh = this.createMesh(this.capacity)
    this.scene.add(this.mesh)
  }

  update(drops: ReadonlyArray<{ item: DroppedBlock }>, time: number): void {
    if (drops.length > this.capacity) this.grow(drops.length)
    this.mesh.count = drops.length
    this.mesh.visible = drops.length > 0
    if (!drops.length) return
    this.transform.rotation.set(0, time * 1.3, 0)
    const bob = Math.sin(time * 4) * 0.035
    for (let index = 0; index < drops.length; index++) {
      const item = drops[index].item
      this.transform.position.set(item.position.x, item.position.y + bob, item.position.z)
      this.transform.updateMatrix()
      this.mesh.setMatrixAt(index, this.transform.matrix)
      this.mesh.setColorAt(index, DROP_COLORS.get(item.block)!)
    }
    this.mesh.instanceMatrix.needsUpdate = true
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true
  }

  dispose(): void {
    this.scene.remove(this.mesh)
    this.mesh.dispose()
    this.geometry.dispose()
    this.material.dispose()
  }

  private createMesh(capacity: number): THREE.InstancedMesh {
    const mesh = new THREE.InstancedMesh(this.geometry, this.material, capacity)
    mesh.count = 0
    mesh.visible = false
    // Drops can span distant chunks; stale batch bounds must never hide them.
    mesh.frustumCulled = false
    return mesh
  }

  private grow(required: number): void {
    while (this.capacity < required) this.capacity *= 2
    const previous = this.mesh
    this.mesh = this.createMesh(this.capacity)
    this.scene.remove(previous)
    previous.dispose()
    this.scene.add(this.mesh)
  }
}
