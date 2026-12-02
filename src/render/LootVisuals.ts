import * as THREE from 'three'
import { ItemId } from '../items/ItemRegistry'
import type { SavedLoot } from '../persistence/SaveStore'

const COLORS: Partial<Record<ItemId, string>> = {
  [ItemId.Wool]: '#e3ddc8',
  [ItemId.RawMutton]: '#b75f62',
  [ItemId.CookedMutton]: '#ad7548',
  [ItemId.RottenFlesh]: '#75835c',
  [ItemId.RawChicken]: '#c9857a',
  [ItemId.Feather]: '#e7dfc6',
  [ItemId.RawBeef]: '#9b4c4d',
  [ItemId.Leather]: '#875d43',
}
const COLOR_VALUES = new Map(Object.entries(COLORS).map(([item, color]) => [Number(item), new THREE.Color(color)]))
const DEFAULT_COLOR = new THREE.Color('#ffffff')

export class LootVisuals {
  private readonly geometry = new THREE.BoxGeometry(0.3, 0.3, 0.3)
  private readonly material = new THREE.MeshLambertMaterial({ color: '#ffffff' })
  private mesh = new THREE.InstancedMesh(this.geometry, this.material, 64)
  private capacity = 64
  private readonly transform = new THREE.Object3D()

  constructor(private readonly scene: THREE.Scene) {
    this.mesh.count = 0
    this.mesh.frustumCulled = false
    this.scene.add(this.mesh)
  }

  update(loot: readonly SavedLoot[], time: number): void {
    if (loot.length > this.capacity) {
      while (this.capacity < loot.length) this.capacity *= 2
      const old = this.mesh
      this.mesh = new THREE.InstancedMesh(this.geometry, this.material, this.capacity)
      this.mesh.frustumCulled = false
      this.scene.remove(old)
      old.dispose()
      this.scene.add(this.mesh)
    }
    this.mesh.count = loot.length
    this.mesh.visible = loot.length > 0
    this.transform.rotation.set(0, time * 1.2, 0)
    for (let i = 0; i < this.mesh.count; i++) {
      const drop = loot[i]
      this.transform.position.set(drop.x, drop.y + Math.sin(time * 3 + i) * 0.04, drop.z)
      this.transform.updateMatrix()
      this.mesh.setMatrixAt(i, this.transform.matrix)
      this.mesh.setColorAt(i, COLOR_VALUES.get(drop.item) ?? DEFAULT_COLOR)
    }
    if (this.mesh.count) {
      this.mesh.instanceMatrix.needsUpdate = true
      if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true
    }
  }

  dispose(): void {
    this.scene.remove(this.mesh)
    this.mesh.dispose()
    this.geometry.dispose()
    this.material.dispose()
  }
}
