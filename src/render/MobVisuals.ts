import * as THREE from 'three'
import type { Mob } from '../entities/MobSystem'

type Box = { x: number; y: number; z: number; width: number; height: number; depth: number }

function pixelTexture(base: readonly [number, number, number], fleck: readonly [number, number, number]): THREE.DataTexture {
  const pixels = new Uint8Array(4 * 4 * 4)
  for (let index = 0; index < 16; index++) {
    const color = index % 5 === 0 || index === 6 ? fleck : base
    pixels.set([...color, 255], index * 4)
  }
  const texture = new THREE.DataTexture(pixels, 4, 4)
  texture.magFilter = THREE.NearestFilter
  texture.minFilter = THREE.NearestFilter
  texture.colorSpace = THREE.SRGBColorSpace
  texture.needsUpdate = true
  return texture
}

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
  private readonly chickenTexture = pixelTexture([222, 214, 188], [190, 183, 162])
  private readonly chickenFeathers = new THREE.MeshLambertMaterial({ map: this.chickenTexture })
  private readonly chickenBeak = new THREE.MeshLambertMaterial({ color: '#d1a254' })
  private readonly chickenComb = new THREE.MeshLambertMaterial({ color: '#a14442' })
  private readonly cowTexture = pixelTexture([99, 72, 58], [69, 51, 47])
  private readonly cowHide = new THREE.MeshLambertMaterial({ map: this.cowTexture })
  private readonly cowMuzzle = new THREE.MeshLambertMaterial({ color: '#b78e7d' })
  private readonly cowHorns = new THREE.MeshLambertMaterial({ color: '#d8c6a3' })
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
      if (mob.kind === 'chicken') this.animateChicken(group, mob)
      if (mob.kind === 'cow') this.animateCow(group, mob)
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
      this.sheepHoof, this.zombieSkin, this.zombieCoat, this.chickenFeathers, this.chickenBeak,
      this.chickenComb, this.cowHide, this.cowMuzzle, this.cowHorns]) material.dispose()
    this.chickenTexture.dispose()
    this.cowTexture.dispose()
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

  private animateChicken(group: THREE.Group, mob: Mob): void {
    const flap = mob.moving ? Math.sin(mob.phase * 15) * 0.24 : Math.sin(mob.phase * 2) * 0.025
    group.getObjectByName('left-wing')!.rotation.z = flap
    group.getObjectByName('right-wing')!.rotation.z = -flap
    group.getObjectByName('chicken-head')!.rotation.x = mob.moving ? 0 : Math.max(0, Math.sin(mob.phase * 3)) * 0.18
  }

  private animateCow(group: THREE.Group, mob: Mob): void {
    group.getObjectByName('cow-head')!.rotation.x = mob.moving ? 0 : Math.max(0, Math.sin(mob.phase * 1.4)) * 0.3
    const legs = group.getObjectByName('cow-legs') as THREE.InstancedMesh
    const hooves = group.getObjectByName('cow-hooves') as THREE.InstancedMesh
    const transform = new THREE.Object3D()
    for (let index = 0; index < 4; index++) {
      const x = index < 2 ? -0.43 : 0.43
      const z = index % 2 === 0 ? -0.26 : 0.30
      const stride = mob.moving ? Math.sin(mob.phase * 6 + (index === 0 || index === 3 ? 0 : Math.PI)) * 0.09 : 0
      transform.position.set(x, 0.36, z + stride)
      transform.scale.set(0.24, 0.72, 0.25)
      transform.updateMatrix()
      legs.setMatrixAt(index, transform.matrix)
      transform.position.set(x, 0.11, z + stride)
      transform.scale.set(0.27, 0.22, 0.28)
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

    if (kind === 'chicken') {
      this.box(group, 'chicken-body', this.chickenFeathers, { x: 0, y: 0.67, z: 0.09, width: 0.66, height: 0.58, depth: 0.80 })
      this.box(group, 'tail', this.chickenFeathers, { x: 0, y: 0.85, z: 0.53, width: 0.34, height: 0.38, depth: 0.24 })
      const head = new THREE.Group()
      head.name = 'chicken-head'
      head.position.set(0, 1.04, -0.37)
      this.box(head, 'face', this.chickenFeathers, { x: 0, y: 0, z: 0, width: 0.44, height: 0.42, depth: 0.40 })
      this.box(head, 'beak', this.chickenBeak, { x: 0, y: -0.07, z: -0.29, width: 0.25, height: 0.15, depth: 0.22 })
      this.box(head, 'comb', this.chickenComb, { x: 0, y: 0.25, z: -0.03, width: 0.17, height: 0.22, depth: 0.25 })
      this.box(head, 'wattle', this.chickenComb, { x: 0, y: -0.22, z: -0.23, width: 0.14, height: 0.16, depth: 0.12 })
      this.repeated(head, 'eyes', this.sheepPupil, [-0.17, 0.17].map(x =>
        ({ x, y: 0.03, z: -0.23, width: 0.06, height: 0.08, depth: 0.04 })))
      group.add(head)
      for (const [side, x] of [['left', -0.39], ['right', 0.39]] as const) {
        const wing = new THREE.Group()
        wing.name = `${side}-wing`
        wing.position.set(x, 0.76, 0.08)
        this.box(wing, 'feathers', this.chickenFeathers, { x: 0, y: 0, z: 0, width: 0.19, height: 0.35, depth: 0.48 })
        group.add(wing)
      }
      this.repeated(group, 'legs', this.chickenBeak, [-0.17, 0.17].map(x =>
        ({ x, y: 0.19, z: 0.11, width: 0.09, height: 0.38, depth: 0.10 })))
      this.repeated(group, 'feet', this.chickenBeak, [-0.17, 0.17].map(x =>
        ({ x, y: 0.06, z: -0.02, width: 0.18, height: 0.10, depth: 0.30 })))
      return group
    }
    if (kind === 'cow') {
      this.box(group, 'cow-body', this.cowHide, { x: 0, y: 1.03, z: 0.12, width: 1.18, height: 0.84, depth: 0.90 })
      this.box(group, 'shoulder', this.cowHide, { x: 0, y: 1.12, z: -0.34, width: 0.79, height: 0.76, depth: 0.47 })
      const head = new THREE.Group()
      head.name = 'cow-head'
      head.position.set(0, 1.37, -0.59)
      this.box(head, 'face', this.cowHide, { x: 0, y: 0, z: 0, width: 0.68, height: 0.56, depth: 0.50 })
      this.box(head, 'muzzle', this.cowMuzzle, { x: 0, y: -0.12, z: -0.35, width: 0.55, height: 0.29, depth: 0.23 })
      this.repeated(head, 'nostrils', this.sheepHoof, [-0.16, 0.16].map(x =>
        ({ x, y: -0.12, z: -0.48, width: 0.065, height: 0.08, depth: 0.035 })))
      this.repeated(head, 'eyes', this.sheepEye, [-0.24, 0.24].map(x =>
        ({ x, y: 0.10, z: -0.265, width: 0.12, height: 0.13, depth: 0.035 })))
      this.repeated(head, 'pupils', this.sheepPupil, [-0.24, 0.24].map(x =>
        ({ x, y: 0.10, z: -0.29, width: 0.055, height: 0.07, depth: 0.03 })))
      this.repeated(head, 'horns', this.cowHorns, [-0.27, 0.27].map(x =>
        ({ x, y: 0.34, z: 0, width: 0.13, height: 0.25, depth: 0.16 })))
      this.repeated(head, 'ears', this.cowHide, [-0.42, 0.42].map(x =>
        ({ x, y: 0.14, z: 0.02, width: 0.26, height: 0.15, depth: 0.24 })))
      group.add(head)
      this.repeated(group, 'cow-legs', this.cowHide, [-0.43, 0.43].flatMap(x => [-0.26, 0.30].map(z =>
        ({ x, y: 0.36, z, width: 0.24, height: 0.72, depth: 0.25 }))))
      this.repeated(group, 'cow-hooves', this.sheepHoof, [-0.43, 0.43].flatMap(x => [-0.26, 0.30].map(z =>
        ({ x, y: 0.11, z, width: 0.27, height: 0.22, depth: 0.28 }))))
      this.box(group, 'tail', this.cowHide, { x: 0, y: 0.92, z: 0.66, width: 0.11, height: 0.55, depth: 0.13 })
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
