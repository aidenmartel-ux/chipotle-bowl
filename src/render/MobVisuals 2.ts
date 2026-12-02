import * as THREE from 'three'
import type { Mob } from '../entities/MobSystem'

/** Small original block silhouettes; shared GPU resources and a hard entity cap. */
export class MobVisuals {
  private readonly geometry = new THREE.BoxGeometry(1, 1, 1)
  private readonly wool = new THREE.MeshLambertMaterial({ color: '#d8d1b8' })
  private readonly sheepHead = new THREE.MeshLambertMaterial({ color: '#49443e' })
  private readonly zombieSkin = new THREE.MeshLambertMaterial({ color: '#56745c' })
  private readonly zombieCoat = new THREE.MeshLambertMaterial({ color: '#395968' })
  private readonly groups = new Map<string, THREE.Group>()

  constructor(private readonly scene: THREE.Scene) {}

  update(mobs: Iterable<Mob>): void {
    const visible = new Set<string>()
    for (const mob of mobs) {
      visible.add(mob.id)
      let group = this.groups.get(mob.id)
      if (!group) {
        group = this.create(mob.kind)
        this.groups.set(mob.id, group)
        this.scene.add(group)
      }
      group.position.set(mob.x, mob.y, mob.z)
      group.rotation.y = mob.kind === 'sheep' ? Math.sin(mob.phase * 0.6) * 0.3 : Math.atan2(mob.z, mob.x) * 0.1
    }
    for (const [id, group] of this.groups) if (!visible.has(id)) {
      this.scene.remove(group)
      this.groups.delete(id)
    }
  }

  dispose(): void {
    for (const group of this.groups.values()) this.scene.remove(group)
    this.groups.clear()
    this.geometry.dispose()
    this.wool.dispose()
    this.sheepHead.dispose()
    this.zombieSkin.dispose()
    this.zombieCoat.dispose()
  }

  private create(kind: Mob['kind']): THREE.Group {
    const group = new THREE.Group()
    const body = new THREE.Mesh(this.geometry, kind === 'sheep' ? this.wool : this.zombieCoat)
    body.position.y = kind === 'sheep' ? 0.65 : 0.85
    body.scale.set(kind === 'sheep' ? 1.15 : 0.65, kind === 'sheep' ? 0.8 : 1.25, kind === 'sheep' ? 0.7 : 0.55)
    group.add(body)
    const head = new THREE.Mesh(this.geometry, kind === 'sheep' ? this.sheepHead : this.zombieSkin)
    head.position.set(0, kind === 'sheep' ? 1.05 : 1.62, kind === 'sheep' ? -0.5 : 0)
    head.scale.set(kind === 'sheep' ? 0.5 : 0.65, kind === 'sheep' ? 0.5 : 0.62, kind === 'sheep' ? 0.45 : 0.58)
    group.add(head)
    return group
  }
}
