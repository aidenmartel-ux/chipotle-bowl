import { describe, expect, it } from 'vitest'
import { ElEmpleado, EL_EMPLEADO_NAME } from '../src/entities/ElEmpleado'
import { World } from '../src/world/World'
import { BlockId } from '../src/world/blocks'

class FlatWorld extends World {
  private readonly changed = new Map<string, BlockId>()
  constructor() { super('empleado-fixture', 5) }
  override surfaceHeight(_x: number, _z: number): number { return 20 }
  override containsCell(x: number, y: number, z: number): boolean {
    return Number.isInteger(x) && Number.isInteger(y) && Number.isInteger(z) && y >= 0 && y < 48 &&
      Math.abs(x) < 128 && Math.abs(z) < 128
  }
  override getBlock(x: number, y: number, z: number): BlockId {
    return this.changed.get(`${x},${y},${z}`) ?? (y <= 20 ? BlockId.Stone : BlockId.Air)
  }
  put(x: number, y: number, z: number, block: BlockId): void { this.changed.set(`${x},${y},${z}`, block) }
}

const visible = (x: number, z: number) => Math.abs(x) < 128 && Math.abs(z) < 128
const player = { x: 0.5, y: 21, z: 0.5 }
const distanceTo = (npc: { x: number; z: number }, target: { x: number; z: number }) =>
  Math.hypot(npc.x - target.x, npc.z - target.z)

describe('El Empleado follower', () => {
  it('initializes exactly one safe, deterministic character around 20 blocks away', () => {
    const world = new FlatWorld()
    const first = new ElEmpleado(world, 'one-follower', player, 0, visible)
    const second = new ElEmpleado(world, 'one-follower', player, 0, visible)
    expect(EL_EMPLEADO_NAME).toBe('El Empleado')
    expect(first.state).toEqual(second.state)
    expect(first.state).not.toBeNull()
    expect(distanceTo(first.state!, player)).toBeGreaterThanOrEqual(18)
    expect(distanceTo(first.state!, player)).toBeLessThanOrEqual(22)
    expect(first.state!.y).toBe(21)
    expect(first.state!.z).toBeGreaterThan(player.z)
    for (let frame = 0; frame < 600; frame++) first.update(1 / 60, player, 0)
    expect(first.state).not.toBeNull()
    expect(distanceTo(first.state!, player)).toBeGreaterThanOrEqual(18)
    expect(distanceTo(first.state!, player)).toBeLessThanOrEqual(22)
    expect(first.relocations).toBe(0)
  })

  it('pauses briefly when directly watched from beyond the comfort band', () => {
    const follower = new ElEmpleado(new FlatWorld(), 'watch-behavior', player, 0, visible)
    const far = { x: 0.5, y: 21, z: -8.5 }
    for (let frame = 0; frame < 25; frame++) follower.update(1 / 60, far, Math.PI)
    expect(follower.state!.moving).toBe(false)
    let walked = false
    for (let frame = 0; frame < 120; frame++) {
      follower.update(1 / 60, far, Math.PI)
      walked ||= follower.state!.moving
    }
    expect(walked).toBe(true)
  })

  it('follows beyond 24 blocks and retreats when approached, without snapping while visible', () => {
    const follower = new ElEmpleado(new FlatWorld(), 'distance-band', player, 0, visible)
    const far = { x: 0.5, y: 21, z: -8.5 }
    const initial = distanceTo(follower.state!, far)
    for (let frame = 0; frame < 180; frame++) follower.update(1 / 60, far, 0)
    expect(distanceTo(follower.state!, far)).toBeLessThan(initial - 3)
    expect(follower.relocations).toBe(0)
    const near = { x: follower.state!.x, y: 21, z: follower.state!.z - 10 }
    const beforeRetreat = distanceTo(follower.state!, near)
    for (let frame = 0; frame < 180; frame++) follower.update(1 / 60, near, Math.PI)
    expect(distanceTo(follower.state!, near)).toBeGreaterThan(beforeRetreat + 1)
    expect(follower.relocations).toBe(0)
  })

  it('avoids water, steep holes, trees, walls, and unloaded cells before arriving', () => {
    const world = new FlatWorld()
    for (let x = -5; x <= 5; x++) for (let z = 17; z <= 23; z++) world.put(x, 20, z, BlockId.Water)
    for (let x = 6; x <= 10; x++) for (let z = 17; z <= 23; z++)
      for (let y = 17; y <= 20; y++) world.put(x, y, z, BlockId.Air)
    for (let x = -10; x <= -6; x++) for (let z = 17; z <= 23; z++) {
      world.put(x, 21, z, BlockId.Log)
      world.put(x, 22, z, BlockId.Leaves)
    }
    const follower = new ElEmpleado(world, 'safe-arrival', player, 0, visible)
    expect(follower.state).not.toBeNull()
    expect(distanceTo(follower.state!, player)).toBeGreaterThanOrEqual(18)
    const npc = follower.state!
    expect(world.getBlock(Math.floor(npc.x), npc.y - 1, Math.floor(npc.z))).toBe(BlockId.Stone)
    expect(world.getBlock(Math.floor(npc.x), npc.y, Math.floor(npc.z))).toBe(BlockId.Air)
    const restricted = new ElEmpleado(world, 'unloaded-arrival', player, 0, (x, z) => visible(x, z) && z < 0)
    expect(restricted.state).not.toBeNull()
    expect(restricted.state!.z).toBeLessThan(0)
  })

  it('does not walk through a two-block wall while finding a lightweight detour', () => {
    const world = new FlatWorld()
    for (let x = -3; x <= 3; x++) for (const y of [21, 22]) world.put(x, y, 16, BlockId.Stone)
    const follower = new ElEmpleado(world, 'wall-route', player, 0, visible)
    const target = { x: 0.5, y: 21, z: -8.5 }
    for (let frame = 0; frame < 600; frame++) {
      follower.update(1 / 60, target, 0)
      const npc = follower.state!
      expect(world.getBlock(Math.floor(npc.x), Math.floor(npc.y + 0.9), Math.floor(npc.z))).toBe(BlockId.Air)
      expect(npc.y).toBe(21)
    }
  })

  it('keeps its feet grounded and changes height smoothly on a one-block rise', () => {
    const world = new FlatWorld()
    for (let x = -4; x <= 4; x++) for (let z = 8; z <= 14; z++) world.put(x, 21, z, BlockId.Stone)
    const follower = new ElEmpleado(world, 'slope-route', player, 0, visible)
    const target = { x: 0.5, y: 21, z: -8.5 }
    let lastY = follower.state!.y
    let highest = lastY
    for (let frame = 0; frame < 600; frame++) {
      follower.update(1 / 60, target, 0)
      const npc = follower.state!
      expect(Math.abs(npc.y - lastY)).toBeLessThanOrEqual(0.051)
      expect(world.getBlock(Math.floor(npc.x), Math.floor(npc.y + 1), Math.floor(npc.z))).toBe(BlockId.Air)
      highest = Math.max(highest, npc.y)
      lastY = npc.y
    }
    expect(highest).toBeGreaterThan(21.9)
  })

  it('can discreetly relocate after the player travels far, with no saved NPC state', () => {
    const world = new FlatWorld()
    const follower = new ElEmpleado(world, 'relocation', player, 0, visible)
    const far = { x: 60.5, y: 21, z: -40.5 }
    for (let x = 55; x <= 65; x++) for (let z = -23; z <= -17; z++) world.put(x, 20, z, BlockId.Water)
    follower.update(1 / 60, far, 0)
    expect(follower.relocations).toBe(1)
    expect(distanceTo(follower.state!, far)).toBeGreaterThanOrEqual(18)
    expect(distanceTo(follower.state!, far)).toBeLessThanOrEqual(22)
    expect(world.getBlock(Math.floor(follower.state!.x), 20, Math.floor(follower.state!.z))).toBe(BlockId.Stone)
    const restored = new ElEmpleado(world, 'relocation', far, 0, visible)
    expect(restored.state).not.toBeNull()
    expect(restored.relocations).toBe(0)
  })

  it('does not teleport when watched from afar and accepts negative chunk coordinates', () => {
    const world = new FlatWorld()
    const follower = new ElEmpleado(world, 'watched', player, 0, visible)
    const watcher = { x: follower.state!.x, y: 21, z: follower.state!.z - 60 }
    follower.update(1 / 60, watcher, Math.PI)
    expect(follower.relocations).toBe(0)
    const negative = { x: -16.5, y: 21, z: -16.5 }
    const atNegative = new ElEmpleado(world, 'negative-chunks', negative, 0, visible)
    expect(atNegative.state).not.toBeNull()
    expect(distanceTo(atNegative.state!, negative)).toBeGreaterThanOrEqual(18)
  })
})
