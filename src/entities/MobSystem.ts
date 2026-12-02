import type { Position } from '../physics/CharacterController'
import { World } from '../world/World'
import { BlockId, isSolid } from '../world/blocks'
import { WORLD_HEIGHT, chunkCoordinate } from '../world/coordinates'
import { bedHeight, isBedBlock } from '../world/BedBlocks'
import { raycastBlocks } from '../player/BlockInteraction'

export type PassiveMobKind = 'sheep' | 'chicken' | 'cow'
export type MobKind = PassiveMobKind | 'zombie'
export type Mob = { id: string; kind: MobKind; x: number; y: number; z: number; health: number; phase: number; attackDelay: number; heading: number; desiredHeading: number; turnTime: number; idleTime?: number; moving?: boolean; hurtTime?: number }
export type MobHit = { mob: Mob; killed: boolean }
const MAX_MOBS = 12
export const PASSIVE_MOB_RULES: Record<PassiveMobKind, { radius: number; height: number; speed: number; health: number }> = {
  sheep: { radius: 0.3, height: 2, speed: 0.45, health: 5 },
  chicken: { radius: 0.23, height: 1.2, speed: 0.52, health: 3 },
  cow: { radius: 0.42, height: 1.8, speed: 0.36, health: 7 },
}

function hash(seed: string, x: number, z: number): number {
  let value = 2166136261
  for (const letter of seed) value = Math.imul(value ^ letter.charCodeAt(0), 16777619)
  value = Math.imul(value ^ x, 0x45d9f3b)
  value = Math.imul(value ^ z, 0x27d4eb2d)
  return (value ^ value >>> 16) >>> 0
}

/** Bounded, deterministic local wildlife. Only defeated IDs are saved. */
export class MobSystem {
  readonly mobs = new Map<string, Mob>()
  readonly defeated = new Set<string>()
  private spawnTime = 2

  constructor(private readonly world: World, private readonly seed: string, defeated: readonly string[] = []) {
    for (const id of defeated) this.defeated.add(id)
  }

  update(dt: number, player: Position, night: boolean): number {
    if (dt <= 0 || dt > 0.1) return 0
    this.spawnTime += dt
    if (this.spawnTime >= 2) { this.spawnTime = 0; this.spawnAround(player, night) }
    let damage = 0
    for (const [id, mob] of this.mobs) {
      const distance = Math.hypot(mob.x - player.x, mob.z - player.z)
      if (distance > 42 || mob.kind === 'zombie' && !night) { this.mobs.delete(id); continue }
      mob.attackDelay = Math.max(0, mob.attackDelay - dt)
      mob.hurtTime = Math.max(0, (mob.hurtTime ?? 0) - dt)
      mob.phase += dt
      const chasing = mob.kind === 'zombie' && distance < 13
      const profile = mob.kind === 'zombie' ? null : PASSIVE_MOB_RULES[mob.kind]
      mob.turnTime -= dt
      if (chasing) mob.desiredHeading = Math.atan2(player.z - mob.z, player.x - mob.x)
      else if (mob.turnTime <= 0) {
        const turn = hash(this.seed, Math.floor(mob.x) + Math.floor(mob.phase / 3), Math.floor(mob.z))
        mob.desiredHeading = turn / 0xffffffff * Math.PI * 2
        mob.turnTime = 2.5 + turn % 3
        if (profile && turn % 4 === 0) mob.idleTime = 0.8 + turn % 3 * 0.4
      }
      mob.idleTime = Math.max(0, (mob.idleTime ?? 0) - dt)
      const difference = Math.atan2(Math.sin(mob.desiredHeading - mob.heading), Math.cos(mob.desiredHeading - mob.heading))
      mob.heading += Math.max(-dt * 1.5, Math.min(dt * 1.5, difference))
      const speed = chasing ? 1.5 : profile?.speed ?? 0.35
      const radius = profile?.radius ?? 0.3
      const height = profile?.height ?? 2
      let climbY: number | null = null
      mob.moving = false
      if (distance > 1.2 && (!mob.idleTime || chasing)) {
        const x = mob.x + Math.cos(mob.heading) * speed * dt
        const z = mob.z + Math.sin(mob.heading) * speed * dt
        const groundY = this.footprintSupportTop(x, z, Math.floor(mob.y), radius)
        if (groundY > 0 && Math.abs(groundY - mob.y) <= 1 &&
          (!profile || !this.hasWaterBelow(x, z, mob.y, radius)) && this.canOccupy(x, groundY, z, radius, height)) {
          if (groundY > mob.y + 0.1) climbY = groundY
          else { mob.x = x; mob.z = z; mob.moving = true }
        }
      }
      // A body can still overlap the upper cell after its center crosses an edge.
      // Resolve resting height from the same footprint used for horizontal collision.
      const groundY = climbY ?? this.footprintSupportTop(mob.x, mob.z, Math.floor(mob.y), radius)
      mob.y += Math.max(-dt * 3, Math.min(dt * 3, groundY - mob.y))
      if (chasing && distance < 1.5 && mob.attackDelay === 0) {
        const origin = { x: mob.x, y: mob.y + 0.9, z: mob.z }
        const direction = { x: player.x - mob.x, y: player.y - mob.y, z: player.z - mob.z }
        const reach = Math.hypot(direction.x, direction.y, direction.z)
        if (reach < 1.6 && !raycastBlocks(this.world, origin, direction, reach)) {
          damage += 2
          mob.attackDelay = 1.5
        }
      }
    }
    return damage
  }

  private supportTop(x: number, z: number, fromY: number): number {
    for (let y = Math.min(fromY, WORLD_HEIGHT - 1); y >= 0; y--) {
      const block = this.world.getBlock(x, y, z)
      if (isSolid(block)) return y + (isBedBlock(block) ? bedHeight(this.world, { x, y, z }) : 1)
    }
    return 0
  }

  private footprintSupportTop(x: number, z: number, fromY: number, radius: number): number {
    let top = 0
    for (let cellX = Math.floor(x - radius); cellX <= Math.floor(x + radius); cellX++) {
      for (let cellZ = Math.floor(z - radius); cellZ <= Math.floor(z + radius); cellZ++) {
        top = Math.max(top, this.supportTop(cellX, cellZ, fromY))
      }
    }
    return top
  }

  private hasWaterBelow(x: number, z: number, feetY: number, radius: number): boolean {
    const belowY = Math.floor(feetY - 0.01)
    for (let cellX = Math.floor(x - radius); cellX <= Math.floor(x + radius); cellX++)
      for (let cellZ = Math.floor(z - radius); cellZ <= Math.floor(z + radius); cellZ++)
        if (this.world.getBlock(cellX, belowY, cellZ) === BlockId.Water) return true
    return false
  }

  private canOccupy(x: number, feetY: number, z: number, radius: number, mobHeight: number): boolean {
    for (let cellX = Math.floor(x - radius); cellX <= Math.floor(x + radius); cellX++) {
      for (let cellZ = Math.floor(z - radius); cellZ <= Math.floor(z + radius); cellZ++) {
        for (let cellY = Math.floor(feetY); cellY <= Math.floor(feetY + mobHeight - 1e-5); cellY++) {
          if (!this.world.containsCell(cellX, cellY, cellZ)) return false
          const block = this.world.getBlock(cellX, cellY, cellZ)
          if (!isSolid(block)) continue
          const height = isBedBlock(block) ? bedHeight(this.world, { x: cellX, y: cellY, z: cellZ }) : 1
          if (cellY + height > feetY + 1e-5) return false
        }
      }
    }
    return true
  }

  hit(origin: Position, direction: Position, obstruction: number, damage: number): MobHit | null {
    let target: Mob | null = null
    let nearest = Math.min(3.2, obstruction)
    for (const mob of this.mobs.values()) {
      const dx = mob.x - origin.x
      const dy = mob.y + 0.8 - origin.y
      const dz = mob.z - origin.z
      const along = dx * direction.x + dy * direction.y + dz * direction.z
      if (along < 0 || along >= nearest) continue
      const miss = (dx - direction.x * along) ** 2 + (dy - direction.y * along) ** 2 + (dz - direction.z * along) ** 2
      if (miss > 0.65 ** 2) continue
      target = mob
      nearest = along
    }
    if (!target) return null
    target.health -= damage
    target.hurtTime = 0.25
    const killed = target.health <= 0
    if (killed) {
      this.mobs.delete(target.id)
      if (this.defeated.size >= 2048) this.defeated.delete(this.defeated.values().next().value!)
      this.defeated.add(target.id)
    }
    return { mob: target, killed }
  }

  private spawnAround(player: Position, night: boolean): void {
    const cx = chunkCoordinate(player.x)
    const cz = chunkCoordinate(player.z)
    if (night) this.spawnKind('zombie', 3, cx, cz, player)
    else {
      this.spawnKind('sheep', 5, cx, cz, player)
      this.spawnKind('chicken', 3, cx, cz, player)
      this.spawnKind('cow', 2, cx, cz, player)
    }
  }

  private spawnKind(kind: MobKind, limit: number, cx: number, cz: number, player: Position): void {
    let count = [...this.mobs.values()].filter(mob => mob.kind === kind).length
    for (let z = cz - 2; z <= cz + 2 && count < limit && this.mobs.size < MAX_MOBS; z++)
      for (let x = cx - 2; x <= cx + 2 && count < limit && this.mobs.size < MAX_MOBS; x++) {
      const value = hash(kind === 'sheep' || kind === 'zombie' ? this.seed : `${this.seed}:${kind}`, x, z)
      if (value % (kind === 'zombie' ? 3 : 2) !== 0) continue
      const id = `${x},${z},${kind}`
      if (this.mobs.has(id) || this.defeated.has(id)) continue
      const px = x * 16 + 3 + value % 10 + 0.5
      const pz = z * 16 + 3 + (value >>> 8) % 10 + 0.5
      const distance = Math.hypot(px - player.x, pz - player.z)
      if (distance < 7 || distance > 36) continue
      const ground = this.world.surfaceHeight(Math.floor(px), Math.floor(pz))
      if (!this.world.containsCell(Math.floor(px), ground + 2, Math.floor(pz)) ||
        this.world.getBlock(Math.floor(px), ground, Math.floor(pz)) !== BlockId.Grass ||
        this.world.getBlock(Math.floor(px), ground + 1, Math.floor(pz)) !== BlockId.Air ||
        this.world.getBlock(Math.floor(px), ground + 2, Math.floor(pz)) !== BlockId.Air) continue
      const heading = value / 0xffffffff * Math.PI * 2
      this.mobs.set(id, { id, kind, x: px, y: ground + 1, z: pz, health: kind === 'zombie' ? 10 : PASSIVE_MOB_RULES[kind].health,
        phase: value % 100, attackDelay: 0, heading, desiredHeading: heading, turnTime: 2.5 + value % 3 })
      count++
    }
  }
}
