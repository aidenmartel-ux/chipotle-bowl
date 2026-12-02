import * as THREE from 'three'
import type { Mob } from '../entities/MobSystem'

type Box = { x: number; y: number; z: number; width: number; height: number; depth: number }

/** Small original block silhouettes; shared GPU resources and a hard entity cap. */
export class MobVisuals {
  private readonly geometry = new THREE.BoxGeometry(1, 1, 1)
  private readonly wool = new THREE.MeshLambertMaterial({ color: '#d8d1b8' })
  private readonly sheepHead = new THREE.MeshLambertMaterial({ color: '#49443e' })
  private readonly sheepMuzzle = new THREE.MeshLambertMaterial({ color: '#a89583' })
  private readonly sheepEye = new THREE.MeshLambertMaterial({ color: '#f3eadb' })
  private readonly sheepPupil = new THREE.MeshLambertMaterial({ color: '#171d22' })
  private readonly sheepHoof = new THREE.MeshLambertMaterial({ color: '#302d2c' })
  private readonly zombieSkin = new THREE.MeshLambertMaterial({ color: '#56745c' })
  private readonly zombieCoat = new THREE.MeshLambertMaterial({ color: '#395968' })
  private readonly groups = new Map<string, THREE.Group>()
  private readonly dying = new Map<string, { group: THREE.Group; remaining: number }>()

  constructor(private readonly scene: THREE.Scene) {}

  update(mobs: Iterable<Mob>, dt = 1 / 60): void {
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
      group.rotation.y = -mob.heading - Math.PI / 2
      const hurt = (mob.hurtTime ?? 0) > 0
      group.scale.setScalar(hurt ? 1 + Math.sin(mob.hurtTime! * 30) * 0.04 : 1)
      if (mob.kind === 'sheep') this.animateSheep(group, mob)
    }
    for (const [id, group] of this.groups) if (!visible.has(id)) {
      this.scene.remove(group)
      group.traverse(part => { if (part instanceof THREE.InstancedMesh) part.dispose() })
      this.groups.delete(id)
    }
    for (const [id, death] of this.dying) {
      death.remaining -= dt
      death.group.scale.y = Math.max(0.08, death.remaining / 0.35)
      death.group.rotation.z = (1 - Math.max(0, death.remaining) / 0.35) * 0.3
      if (death.remaining > 0) continue
      this.scene.remove(death.group)
      death.group.traverse(part => { if (part instanceof THREE.InstancedMesh) part.dispose() })
      this.dying.delete(id)
    }
  }

  defeat(mob: Mob): void {
    const group = this.groups.get(mob.id)
    if (!group) return
    this.groups.delete(mob.id)
    this.dying.set(mob.id, { group, remaining: 0.35 })
  }

  dispose(): void {
    for (const group of this.groups.values()) {
      this.scene.remove(group)
      group.traverse(part => { if (part instanceof THREE.InstancedMesh) part.dispose() })
    }
    this.groups.clear()
    for (const { group } of this.dying.values()) {
      this.scene.remove(group)
      group.traverse(part => { if (part instanceof THREE.InstancedMesh) part.dispose() })
    }
    this.dying.clear()
    this.geometry.dispose()
    for (const material of [this.wool, this.sheepHead, this.sheepMuzzle, this.sheepEye, this.sheepPupil,
      this.sheepHoof, this.zombieSkin, this.zombieCoat]) material.dispose()
  }

  private box(group: THREE.Group, name: string, material: THREE.Material, box: Box): void {
    const mesh = new THREE.Mesh(this.geometry, material)
    mesh.name = name
    mesh.position.set(box.x, box.y, box.z)
    mesh.scale.set(box.width, box.height, box.depth)
    group.add(mesh)
  }

  private repeated(group: THREE.Group, name: string, material: THREE.Material, boxes: readonly Box[]): void {
    const mesh = new THREE.InstancedMesh(this.geometry, material, boxes.length)
    mesh.name = name
    const transform = new THREE.Object3D()
    boxes.forEach((box, index) => {
      transform.position.set(box.x, box.y, box.z)
      transform.scale.set(box.width, box.height, box.depth)
      transform.updateMatrix()
      mesh.setMatrixAt(index, transform.matrix)
    })
    mesh.instanceMatrix.needsUpdate = true
    group.add(mesh)
  }

  private animateSheep(group: THREE.Group, mob: Mob): void {
    const legs = group.getObjectByName('legs') as THREE.InstancedMesh
    const hooves = group.getObjectByName('hooves') as THREE.InstancedMesh
    const transform = new THREE.Object3D()
    for (let index = 0; index < 4; index++) {
      const x = index < 2 ? -0.41 : 0.41
      const z = index % 2 === 0 ? -0.19 : 0.31
      const stride = mob.moving ? Math.sin(mob.phase * 8 + (index === 0 || index === 3 ? 0 : Math.PI)) * 0.10 : 0
      transform.position.set(x, 0.31, z + stride)
      transform.scale.set(0.22, 0.62, 0.22)
      transform.updateMatrix()
      legs.setMatrixAt(index, transform.matrix)
      transform.position.set(x, 0.10 + (mob.moving ? Math.max(0, stride) * 0.16 : 0), z + stride)
      transform.scale.set(0.24, 0.20, 0.25)
      transform.updateMatrix()
      hooves.setMatrixAt(index, transform.matrix)
    }
    legs.instanceMatrix.needsUpdate = true
    hooves.instanceMatrix.needsUpdate = true
  }

  private create(kind: Mob['kind']): THREE.Group {
    const group = new THREE.Group()
    group.name = kind
    if (kind === 'zombie') {
      this.box(group, 'coat', this.zombieCoat, { x: 0, y: 0.85, z: 0, width: 0.65, height: 1.25, depth: 0.55 })
      this.box(group, 'head', this.zombieSkin, { x: 0, y: 1.62, z: 0, width: 0.65, height: 0.62, depth: 0.58 })
      return group
    }

    // The sheep faces -Z. Distinct legs and a projecting face read from the side.
    this.box(group, 'wool-body', this.wool, { x: 0, y: 0.91, z: 0.08, width: 1.25, height: 0.83, depth: 0.8 })
    this.box(group, 'face', this.sheepHead, { x: 0, y: 1.15, z: -0.49, width: 0.58, height: 0.56, depth: 0.5 })
    this.box(group, 'muzzle', this.sheepMuzzle, { x: 0, y: 1.01, z: -0.79, width: 0.37, height: 0.23, depth: 0.18 })
    this.box(group, 'nose', this.sheepHoof, { x: 0, y: 1.05, z: -0.895, width: 0.13, height: 0.09, depth: 0.035 })
    this.box(group, 'forelock', this.wool, { x: 0, y: 1.45, z: -0.53, width: 0.54, height: 0.19, depth: 0.32 })
    this.repeated(group, 'legs', this.sheepHead, [-0.41, 0.41].flatMap(x => [-0.19, 0.31].map(z =>
      ({ x, y: 0.31, z, width: 0.22, height: 0.62, depth: 0.22 }))))
    this.repeated(group, 'hooves', this.sheepHoof, [-0.41, 0.41].flatMap(x => [-0.19, 0.31].map(z =>
      ({ x, y: 0.10, z, width: 0.24, height: 0.20, depth: 0.25 }))))
    this.repeated(group, 'ears', this.sheepHead, [-0.36, 0.36].map(x =>
      ({ x, y: 1.32, z: -0.52, width: 0.22, height: 0.16, depth: 0.22 })))
    this.repeated(group, 'eyes', this.sheepEye, [-0.17, 0.17].map(x =>
      ({ x, y: 1.25, z: -0.756, width: 0.13, height: 0.15, depth: 0.04 })))
    this.repeated(group, 'pupils', this.sheepPupil, [-0.17, 0.17].map(x =>
      ({ x, y: 1.24, z: -0.78, width: 0.055, height: 0.085, depth: 0.025 })))
    return group
  }
}
