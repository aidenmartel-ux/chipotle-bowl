import * as THREE from 'three'
import { EL_EMPLEADO_NAME, type EmpleadoState } from '../entities/ElEmpleado'

/** One original voxel character with shared geometry/materials and a small name plaque. */
export class EmpleadoVisual {
  private readonly geometry = new THREE.BoxGeometry(1, 1, 1)
  private readonly shirt = new THREE.MeshLambertMaterial({ color: '#17191b' })
  private readonly apron = new THREE.MeshLambertMaterial({ color: '#795338' })
  private readonly apronEdge = new THREE.MeshLambertMaterial({ color: '#4e3429' })
  private readonly skin = new THREE.MeshLambertMaterial({ color: '#a77d5b' })
  private readonly hair = new THREE.MeshLambertMaterial({ color: '#24211f' })
  private readonly pants = new THREE.MeshLambertMaterial({ color: '#30323a' })
  private readonly shoes = new THREE.MeshLambertMaterial({ color: '#24282d' })
  private readonly pepper = new THREE.MeshLambertMaterial({ color: '#ad3f35' })
  private readonly pepperStem = new THREE.MeshLambertMaterial({ color: '#5d7643' })
  private readonly eyes = new THREE.MeshBasicMaterial({ color: '#f7fbff' })
  private readonly group = new THREE.Group()
  private readonly leftArm = new THREE.Group()
  private readonly rightArm = new THREE.Group()
  private readonly leftLeg = new THREE.Group()
  private readonly rightLeg = new THREE.Group()
  private readonly labelTexture: THREE.CanvasTexture
  private readonly labelMaterial: THREE.SpriteMaterial
  private readonly label: THREE.Sprite

  constructor(private readonly scene: THREE.Scene) {
    this.group.name = EL_EMPLEADO_NAME
    this.box(this.group, 'black-shirt', this.shirt, 0, 1.17, 0, 0.75, 0.86, 0.38)
    this.box(this.group, 'brown-apron', this.apron, 0, 1.02, -0.205, 0.57, 0.75, 0.055)
    this.box(this.group, 'apron-strap', this.apronEdge, 0, 1.48, -0.218, 0.21, 0.21, 0.06)
    this.box(this.group, 'pepper-emblem', this.pepper, 0, 1.18, -0.251, 0.20, 0.23, 0.035)
    this.box(this.group, 'pepper-tip', this.pepper, 0.055, 1.05, -0.253, 0.08, 0.09, 0.035)
    this.box(this.group, 'pepper-stem', this.pepperStem, -0.025, 1.32, -0.253, 0.08, 0.07, 0.035)
    this.box(this.group, 'square-head', this.skin, 0, 1.78, 0, 0.72, 0.72, 0.68)
    this.box(this.group, 'hair-cap', this.hair, 0, 2.11, 0.015, 0.76, 0.17, 0.72)
    this.box(this.group, 'hair-back', this.hair, 0, 1.89, 0.31, 0.75, 0.38, 0.10)
    for (const x of [-0.19, 0.19])
      this.box(this.group, 'glowing-eye', this.eyes, x, 1.83, -0.354, 0.12, 0.12, 0.035)

    for (const [arm, x] of [[this.leftArm, -0.50], [this.rightArm, 0.50]] as const) {
      arm.position.set(x, 1.48, 0)
      this.box(arm, 'sleeve', this.shirt, 0, -0.19, 0, 0.28, 0.44, 0.33)
      this.box(arm, 'hand', this.skin, 0, -0.52, 0, 0.24, 0.25, 0.27)
      this.group.add(arm)
    }
    for (const [leg, x] of [[this.leftLeg, -0.21], [this.rightLeg, 0.21]] as const) {
      leg.position.set(x, 0.75, 0)
      this.box(leg, 'dark-pant-leg', this.pants, 0, -0.34, 0, 0.29, 0.68, 0.32)
      this.box(leg, 'shoe', this.shoes, 0, -0.68, -0.04, 0.31, 0.15, 0.40)
      this.group.add(leg)
    }

    const canvas = document.createElement('canvas')
    canvas.width = 256
    canvas.height = 64
    const context = canvas.getContext('2d')
    if (!context) throw new Error('Could not create El Empleado name texture.')
    context.fillStyle = 'rgba(24, 21, 19, 0.78)'
    context.fillRect(10, 8, 236, 48)
    context.strokeStyle = '#9c7146'
    context.lineWidth = 3
    context.strokeRect(11, 9, 234, 46)
    context.fillStyle = '#fff5e8'
    context.font = 'bold 27px monospace'
    context.textAlign = 'center'
    context.textBaseline = 'middle'
    context.fillText(EL_EMPLEADO_NAME, 128, 32)
    this.labelTexture = new THREE.CanvasTexture(canvas)
    this.labelMaterial = new THREE.SpriteMaterial({ map: this.labelTexture, transparent: true, depthWrite: false })
    this.label = new THREE.Sprite(this.labelMaterial)
    this.label.name = 'Herobrine name'
    this.label.position.y = 2.65
    this.label.scale.set(3.2, 0.8, 1)
    this.group.add(this.label)
    this.group.visible = false
    this.scene.add(this.group)
  }

  update(state: EmpleadoState | null, active: boolean): void {
    this.group.visible = active && state !== null
    if (!state || !active) return
    this.group.position.set(state.x, state.y - (state.dying ? Math.min(0.55, state.deathAge / 0.7 * 0.55) : 0), state.z)
    this.group.rotation.y = -state.heading - Math.PI / 2
    this.group.rotation.z = state.dying ? Math.min(1.25, state.deathAge / 0.7 * 1.25) : state.hurtTime > 0 ? 0.08 : 0
    this.shirt.emissive.set(state.hurtTime > 0 ? '#6c2421' : '#000000')
    const stride = state.moving ? Math.sin(state.phase * 10) * 0.38 : 0
    this.leftLeg.rotation.x = stride
    this.rightLeg.rotation.x = -stride
    this.leftArm.rotation.x = -stride * 0.7
    this.rightArm.rotation.x = stride * 0.7
  }

  dispose(): void {
    this.scene.remove(this.group)
    this.geometry.dispose()
    for (const material of [this.shirt, this.apron, this.apronEdge, this.skin, this.hair, this.pants,
      this.shoes, this.pepper, this.pepperStem, this.eyes]) material.dispose()
    this.labelMaterial.dispose()
    this.labelTexture.dispose()
  }

  private box(group: THREE.Group, name: string, material: THREE.Material,
    x: number, y: number, z: number, width: number, height: number, depth: number): void {
    const mesh = new THREE.Mesh(this.geometry, material)
    mesh.name = name
    mesh.position.set(x, y, z)
    mesh.scale.set(width, height, depth)
    group.add(mesh)
  }
}
