import { BlockId, isSolid } from '../world/blocks'
import { World } from '../world/World'
import { bedHeight, isBedBlock } from '../world/BedBlocks'

export type MovementInput = {
  forward: number
  strafe: number
  sprint: boolean
  jump: boolean
  yaw: number
}

export type Position = { x: number; y: number; z: number }

export const PLAYER_RADIUS = 0.3
export const PLAYER_HEIGHT = 1.8
export const EYE_HEIGHT = 1.62

export class CharacterController {
  readonly position: Position
  readonly velocity: Position = { x: 0, y: 0, z: 0 }
  grounded = false
  landingDistance = 0
  private fallDistance = 0
  private landingInWater = false
  private jumpHeld = false
  private coyoteRemaining = 0
  private jumpBufferRemaining = 0

  constructor(
    private readonly world: World,
    spawn: Position,
    private readonly minHorizontal = -32,
    private readonly maxHorizontal = 32,
  ) {
    this.position = { ...spawn }
    if (this.collides()) throw new Error('Player spawn overlaps terrain.')
  }

  get swimming(): boolean {
    const epsilon = 1e-5
    const minX = Math.floor(this.position.x - PLAYER_RADIUS + epsilon)
    const maxX = Math.floor(this.position.x + PLAYER_RADIUS - epsilon)
    const minZ = Math.floor(this.position.z - PLAYER_RADIUS + epsilon)
    const maxZ = Math.floor(this.position.z + PLAYER_RADIUS - epsilon)
    for (let z = minZ; z <= maxZ; z++) {
      for (let x = minX; x <= maxX; x++) {
        if (this.world.getBlock(x, Math.floor(this.position.y + 0.1), z) === BlockId.Water ||
          this.world.getBlock(x, Math.floor(this.position.y + 0.9), z) === BlockId.Water) return true
      }
    }
    return false
  }

  get headUnderwater(): boolean {
    return this.world.getBlock(Math.floor(this.position.x), Math.floor(this.position.y + EYE_HEIGHT), Math.floor(this.position.z)) === BlockId.Water
  }

  update(input: MovementInput, dt: number): void {
    if (dt <= 0 || dt > 0.1) return
    const swimming = this.swimming
    this.landingDistance = 0
    this.landingInWater = swimming
    if (swimming) this.fallDistance = 0
    const length = Math.hypot(input.forward, input.strafe)
    const forward = length > 1 ? input.forward / length : input.forward
    const strafe = length > 1 ? input.strafe / length : input.strafe
    const speed = swimming ? (input.sprint ? 4.2 : 3.1) : input.sprint ? 7.8 : 5.1
    const sin = Math.sin(input.yaw)
    const cos = Math.cos(input.yaw)
    // Three.js camera forward at yaw 0 is -Z; positive yaw turns it toward -X.
    const targetX = (-sin * forward + cos * strafe) * speed
    const targetZ = (-cos * forward - sin * strafe) * speed
    const response = Math.min(1, dt * (swimming ? 6 : this.grounded ? 16 : 7))
    this.velocity.x += (targetX - this.velocity.x) * response
    this.velocity.z += (targetZ - this.velocity.z) * response

    if (swimming) {
      this.coyoteRemaining = 0
      this.jumpBufferRemaining = 0
      this.velocity.y += ((input.jump ? 3.2 : -0.6) - this.velocity.y) * Math.min(1, dt * 6)
    } else {
      this.coyoteRemaining = this.grounded ? 0.1 : Math.max(0, this.coyoteRemaining - dt)
      this.jumpBufferRemaining = input.jump && !this.jumpHeld ? 0.12 : Math.max(0, this.jumpBufferRemaining - dt)
      if (this.jumpBufferRemaining > 0 && this.coyoteRemaining > 0) {
        this.velocity.y = 8.3
        this.grounded = false
        this.coyoteRemaining = 0
        this.jumpBufferRemaining = 0
      }
      this.velocity.y = Math.max(-25, this.velocity.y - 24 * dt)
    }
    this.jumpHeld = input.jump

    const dx = this.velocity.x * dt
    const dy = this.velocity.y * dt
    const dz = this.velocity.z * dt
    const steps = Math.max(1, Math.ceil(Math.max(Math.abs(dx), Math.abs(dy), Math.abs(dz)) / 0.18))
    this.grounded = false
    for (let i = 0; i < steps; i++) {
      this.moveAxis('x', dx / steps)
      this.moveAxis('z', dz / steps)
      this.moveAxis('y', dy / steps)
    }
  }

  stopInput(): void {
    this.velocity.x = 0
    this.velocity.z = 0
    this.jumpHeld = false
    this.jumpBufferRemaining = 0
  }

  resetForRespawn(): void {
    this.stopInput()
    this.velocity.y = 0
    this.grounded = false
    this.fallDistance = 0
    this.landingDistance = 0
  }

  private moveAxis(axis: keyof Position, amount: number): void {
    if (amount === 0) return
    const start = this.position[axis]
    let target = start + amount
    if (axis !== 'y') {
      target = Math.max(this.minHorizontal + PLAYER_RADIUS, Math.min(this.maxHorizontal - PLAYER_RADIUS, target))
    }
    this.position[axis] = target
    if (!this.collides()) {
      if (axis === 'y') {
        if (amount > 0 || this.landingInWater) this.fallDistance = 0
        else this.fallDistance += start - target
      }
      if (target !== start + amount) this.velocity[axis] = 0
      return
    }

    let safe = start
    let blocked = target
    for (let i = 0; i < 14; i++) {
      const middle = (safe + blocked) / 2
      this.position[axis] = middle
      if (this.collides()) blocked = middle
      else safe = middle
    }
    this.position[axis] = safe
    if (axis === 'y') {
      if (amount < 0 && !this.landingInWater && !this.swimming) {
        this.fallDistance += Math.max(0, start - safe)
        this.landingDistance = Math.max(this.landingDistance, this.fallDistance)
      }
      this.fallDistance = 0
    }
    this.velocity[axis] = 0
    if (axis === 'y' && amount < 0) this.grounded = true
  }

  private collides(): boolean {
    const epsilon = 1e-5
    const minX = Math.floor(this.position.x - PLAYER_RADIUS + epsilon)
    const maxX = Math.floor(this.position.x + PLAYER_RADIUS - epsilon)
    const minY = Math.floor(this.position.y + epsilon)
    const maxY = Math.floor(this.position.y + PLAYER_HEIGHT - epsilon)
    const minZ = Math.floor(this.position.z - PLAYER_RADIUS + epsilon)
    const maxZ = Math.floor(this.position.z + PLAYER_RADIUS - epsilon)
    for (let y = minY; y <= maxY; y++) {
      for (let z = minZ; z <= maxZ; z++) {
        for (let x = minX; x <= maxX; x++) {
          if (!this.world.containsCell(x, y, z)) return true
          const block = this.world.getBlock(x, y, z)
          if (isSolid(block) && (!isBedBlock(block) || this.position.y < y + bedHeight(this.world, { x, y, z }) - epsilon)) return true
        }
      }
    }
    return false
  }
}
