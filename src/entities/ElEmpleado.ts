import type { Position } from '../physics/CharacterController'
import { raycastBlocks } from '../player/BlockInteraction'
import { World } from '../world/World'
import { bedHeight, isBedBlock } from '../world/BedBlocks'
import { BlockId, isSolid } from '../world/blocks'
import { WORLD_HEIGHT } from '../world/coordinates'

export const EL_EMPLEADO_NAME = 'Herobrine'
export const BOSS_MAX_HEALTH = 150
export type BossProgress = { health: number; defeated: boolean }
export type EmpleadoState = Position & { heading: number; phase: number; moving: boolean; hurtTime: number; dying: boolean; deathAge: number }
type Mode = 'hold' | 'follow' | 'retreat'
const RADIUS = 0.32
const HEIGHT = 2.2
const ARRIVAL_OFFSETS = [0, 0.35, -0.35, 0.7, -0.7, 1.05, -1.05, 1.4, -1.4, 1.75, -1.75, 2.1, -2.1, Math.PI]
const ARRIVAL_RADII = [20, 19, 21, 18, 22]

function wrapAngle(value: number): number { return Math.atan2(Math.sin(value), Math.cos(value)) }
function approach(value: number, target: number, amount: number): number {
  return value + Math.max(-amount, Math.min(amount, target - value))
}

/** One terrain-safe follower that can be fought without adding hostile AI. */
export class ElEmpleado {
  private current: EmpleadoState | null = null
  private bossHealth = BOSS_MAX_HEALTH
  private bossDefeated = false
  private deathTime = 0
  private hitDelay = 0
  private combatTime = 0
  private mode: Mode = 'hold'
  private observationTime = 0
  private observed = false
  private blockedTime = 0
  private detourTime = 0
  private detourHeading = 0
  private wanderTime = 0
  private wanderDelay = 4
  private watchPause = 0
  private watchBucket = -1
  private relocationDelay = 0
  private retryDelay = 0
  relocations = 0

  constructor(
    private readonly world: World,
    private readonly seed: string,
    player: Position,
    yaw: number,
    private readonly visibleCell: (x: number, z: number) => boolean,
    saved?: BossProgress,
  ) {
    if (saved) { this.bossHealth = saved.health; this.bossDefeated = saved.defeated }
    this.current = this.bossDefeated ? null : this.findArrival(player, yaw, 0, false)
  }

  get state(): EmpleadoState | null { return this.current ? { ...this.current } : null }
  get health(): number { return this.bossHealth }
  get defeated(): boolean { return this.bossDefeated }
  get progress(): BossProgress { return { health: this.bossHealth, defeated: this.bossDefeated } }
  get engaged(): boolean { return this.combatTime > 0 }

  targetDistance(origin: Position, direction: Position, obstruction: number): number | null {
    const npc = this.current
    if (!npc || this.bossDefeated || !this.visibleCell(Math.floor(npc.x), Math.floor(npc.z))) return null
    let nearest = Math.min(3.2, obstruction)
    let hit = false
    for (const height of [0.8, 1.75]) {
      const dx = npc.x - origin.x, dy = npc.y + height - origin.y, dz = npc.z - origin.z
      const along = dx * direction.x + dy * direction.y + dz * direction.z
      if (along < 0 || along >= nearest) continue
      const miss = (dx - direction.x * along) ** 2 + (dy - direction.y * along) ** 2 + (dz - direction.z * along) ** 2
      if (miss > 0.62 ** 2) continue
      nearest = along
      hit = true
    }
    return hit ? nearest : null
  }

  hit(origin: Position, direction: Position, obstruction: number, damage: number): { killed: boolean; health: number } | null {
    if (this.hitDelay > 0 || !Number.isFinite(damage) || damage <= 0 || this.targetDistance(origin, direction, obstruction) === null) return null
    this.bossHealth = Math.max(0, this.bossHealth - damage)
    this.hitDelay = 0.45
    this.combatTime = 10
    const npc = this.current!
    npc.hurtTime = 0.28
    npc.moving = false
    const knockX = npc.x + direction.x * 0.18, knockZ = npc.z + direction.z * 0.18
    const ground = this.groundAt(knockX, knockZ, npc.y)
    if (ground !== null && Math.abs(ground - npc.y) <= 0.3) { npc.x = knockX; npc.z = knockZ }
    if (this.bossHealth === 0) {
      this.bossDefeated = true
      this.deathTime = 0.7
      npc.dying = true
      npc.deathAge = 0
      this.combatTime = 0
    }
    return { killed: this.bossDefeated, health: this.bossHealth }
  }

  update(dt: number, player: Position, yaw: number, pitch = 0): void {
    if (dt <= 0 || dt > 0.1) return
    this.hitDelay = Math.max(0, this.hitDelay - dt)
    if (this.bossDefeated) {
      this.deathTime = Math.max(0, this.deathTime - dt)
      if (this.current) { this.current.phase += dt; this.current.deathAge += dt; this.current.hurtTime = Math.max(0, this.current.hurtTime - dt) }
      if (this.deathTime === 0) this.current = null
      return
    }
    this.combatTime = Math.max(0, this.combatTime - dt)
    this.retryDelay = Math.max(0, this.retryDelay - dt)
    this.relocationDelay = Math.max(0, this.relocationDelay - dt)
    if (!this.current) {
      if (this.retryDelay === 0) {
        this.current = this.findArrival(player, yaw, pitch, false)
        this.retryDelay = 2
      }
      return
    }
    const npc = this.current
    npc.phase += dt
    npc.hurtTime = Math.max(0, npc.hurtTime - dt)
    const distance = Math.hypot(player.x - npc.x, player.z - npc.z)
    this.observationTime -= dt
    if (this.observationTime <= 0) {
      this.observed = this.isObserved(player, yaw, pitch, npc)
      this.observationTime = 0.25
    }
    const active = this.visibleCell(Math.floor(npc.x), Math.floor(npc.z))
    const grounded = this.groundAt(npc.x, npc.z, npc.y) !== null
    if ((!active || !grounded || distance > 48 || this.blockedTime > 7) && this.relocationDelay === 0 &&
      (!this.observed || !active || !grounded)) {
      const replacement = this.findArrival(player, yaw, pitch, true)
      if (replacement) {
        this.current = replacement
        this.relocations++
        this.mode = 'hold'
        this.blockedTime = 0
        this.detourTime = 0
        this.relocationDelay = 3
        return
      }
      this.relocationDelay = 2
    }
    if (!active || !grounded) { npc.moving = false; return }

    if (this.combatTime > 0) this.mode = distance > 2.8 ? 'follow' : 'hold'
    else if (distance > 24) this.mode = 'follow'
    else if (distance < 16) this.mode = 'retreat'
    else if (this.mode === 'follow' && distance <= 22 || this.mode === 'retreat' && distance >= 18) this.mode = 'hold'

    const toward = Math.atan2(player.z - npc.z, player.x - npc.x)
    this.wanderDelay -= dt
    if (this.mode === 'hold' && this.wanderDelay <= 0) {
      this.wanderTime = 0.65
      this.wanderDelay = 4.5 + this.hash() % 3
    }
    this.wanderTime = Math.max(0, this.wanderTime - dt)
    this.watchPause = Math.max(0, this.watchPause - dt)
    const bucket = Math.floor(npc.phase / 6)
    if (this.combatTime === 0 && this.observed && this.mode === 'follow' && bucket !== this.watchBucket) {
      this.watchBucket = bucket
      this.watchPause = 0.65
    }
    this.detourTime = Math.max(0, this.detourTime - dt)
    let target = this.mode === 'retreat' ? toward + Math.PI : toward
    let speed = this.mode === 'follow' ? 3.5 : this.mode === 'retreat' ? 4.1 : 0
    if (this.combatTime > 0) speed = distance > 2.8 ? 2.4 : 0
    if (this.mode === 'hold' && !this.observed && this.wanderTime > 0 && distance > 18.5 && distance < 21.5) {
      target = toward + (this.hash() % 2 ? 1 : -1) * Math.PI / 2
      speed = 0.65
    }
    if (this.watchPause > 0 && this.combatTime === 0) { target = toward; speed = 0 }
    if (this.detourTime > 0 && speed > 0) target = this.detourHeading
    const difference = wrapAngle(target - npc.heading)
    npc.heading = wrapAngle(npc.heading + Math.max(-2.2 * dt, Math.min(2.2 * dt, difference)))
    npc.moving = false
    if (speed === 0 || Math.abs(difference) > Math.PI / 2) return

    const nextX = npc.x + Math.cos(npc.heading) * speed * dt
    const nextZ = npc.z + Math.sin(npc.heading) * speed * dt
    const groundY = this.groundAt(nextX, nextZ, npc.y)
    if (groundY !== null && Math.abs(groundY - npc.y) <= 1) {
      if (groundY <= npc.y + 0.08) {
        npc.x = nextX
        npc.z = nextZ
        npc.moving = true
      }
      npc.y = approach(npc.y, groundY, 3 * dt)
      this.blockedTime = 0
    } else {
      this.blockedTime += dt
      if (this.blockedTime > 0.45 && this.detourTime === 0) {
        this.detourHeading = npc.heading + (this.hash() % 2 ? 1 : -1) * Math.PI / 2
        this.detourTime = 1.5
      }
    }
  }

  private hash(): number {
    let value = 2166136261
    for (const letter of this.seed) value = Math.imul(value ^ letter.charCodeAt(0), 16777619)
    return value >>> 0
  }

  private findArrival(player: Position, yaw: number, pitch: number, hiddenOnly: boolean): EmpleadoState | null {
    const base = Math.atan2(Math.cos(yaw), Math.sin(yaw)) + (this.hash() % 7 - 3) * 0.025
    for (const radius of ARRIVAL_RADII) for (const offset of ARRIVAL_OFFSETS) {
      const angle = base + offset
      const x = Math.floor(player.x + Math.cos(angle) * radius) + 0.5
      const z = Math.floor(player.z + Math.sin(angle) * radius) + 0.5
      const surfaceY = this.world.surfaceHeight(Math.floor(x), Math.floor(z)) + 1
      const y = this.groundAt(x, z, surfaceY)
      if (y === null || Math.abs(y - surfaceY) > 1) continue
      const candidate = { x, y, z, heading: Math.atan2(player.z - z, player.x - x), phase: this.hash() % 100, moving: false, hurtTime: 0, dying: false, deathAge: 0 }
      if (hiddenOnly && this.inViewCone(player, yaw, pitch, candidate)) continue
      return candidate
    }
    return null
  }

  private inViewCone(player: Position, yaw: number, pitch: number, npc: Position): boolean {
    const dx = npc.x - player.x, dy = npc.y - player.y, dz = npc.z - player.z
    const length = Math.hypot(dx, dy, dz)
    if (length === 0) return true
    const dot = (-Math.sin(yaw) * Math.cos(pitch) * dx + Math.sin(pitch) * dy - Math.cos(yaw) * Math.cos(pitch) * dz) / length
    return dot > 0.52
  }

  private isObserved(player: Position, yaw: number, pitch: number, npc: Position): boolean {
    if (!this.inViewCone(player, yaw, pitch, npc)) return false
    const eye = { x: player.x, y: player.y + 1.62, z: player.z }
    const target = { x: npc.x, y: npc.y + 1.55, z: npc.z }
    const direction = { x: target.x - eye.x, y: target.y - eye.y, z: target.z - eye.z }
    const distance = Math.hypot(direction.x, direction.y, direction.z)
    const block = raycastBlocks(this.world, eye, direction, distance)
    return !block || block.distance >= distance - 0.2
  }

  /** Returns the nearest dry, supported surface under the full NPC footprint. */
  private groundAt(x: number, z: number, aroundY: number): number | null {
    let highest = -Infinity, lowest = Infinity
    for (let cellX = Math.floor(x - RADIUS); cellX <= Math.floor(x + RADIUS); cellX++) {
      for (let cellZ = Math.floor(z - RADIUS); cellZ <= Math.floor(z + RADIUS); cellZ++) {
        if (!this.visibleCell(cellX, cellZ)) return null
        let top: number | null = null
        for (let y = Math.min(WORLD_HEIGHT - 3, Math.floor(aroundY) + 1); y >= Math.max(1, Math.floor(aroundY) - 3); y--) {
          if (!this.world.containsCell(cellX, y, cellZ)) return null
          const block = this.world.getBlock(cellX, y, cellZ)
          if (block === BlockId.Water || block === BlockId.Leaves || block === BlockId.DarkLeaves ||
            block === BlockId.Log || block === BlockId.DarkLog || isBedBlock(block)) return null
          if (isSolid(block)) { top = y + 1; break }
        }
        if (top === null) return null
        highest = Math.max(highest, top)
        lowest = Math.min(lowest, top)
      }
    }
    if (highest - lowest > 1 || highest < 1 || highest + HEIGHT >= WORLD_HEIGHT) return null
    // A cave floor several blocks below the natural surface is not a safe follower route.
    if (highest < this.world.surfaceHeight(Math.floor(x), Math.floor(z))) return null
    for (let cellX = Math.floor(x - RADIUS); cellX <= Math.floor(x + RADIUS); cellX++)
      for (let cellZ = Math.floor(z - RADIUS); cellZ <= Math.floor(z + RADIUS); cellZ++)
        for (let y = Math.floor(highest); y <= Math.floor(highest + HEIGHT - 1e-5); y++) {
          if (!this.world.containsCell(cellX, y, cellZ)) return null
          const block = this.world.getBlock(cellX, y, cellZ)
          if (block === BlockId.Water || isSolid(block) && (!isBedBlock(block) || highest < y + bedHeight(this.world, { x: cellX, y, z: cellZ }) - 1e-5)) return null
        }
    return highest
  }
}
