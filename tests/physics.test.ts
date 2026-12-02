import { describe, expect, it } from 'vitest'
import * as THREE from 'three'
import { BlockId } from '../src/world/blocks'
import { World } from '../src/world/World'
import { CharacterController, type MovementInput } from '../src/physics/CharacterController'
import { findSafeSpawn } from '../src/physics/SafeSpawn'
import { WORLD_HEIGHT } from '../src/world/coordinates'

const idle: MovementInput = { forward: 0, strafe: 0, sprint: false, jump: false, yaw: 0 }

function flatWorld(): World {
  const world = new World('physics')
  world.generateRegion(-1, 0, -1, 0)
  for (let x = -8; x <= 8; x++) {
    for (let z = -8; z <= 8; z++) {
      for (let y = 0; y < 32; y++) world.setBlock(x, y, z, y === 0 ? BlockId.Stone : BlockId.Air)
    }
  }
  return world
}

function simulate(player: CharacterController, input: MovementInput, frames: number): void {
  for (let i = 0; i < frames; i++) player.update(input, 1 / 60)
}

describe('character collision', () => {
  it('finds safe space above a placed spawn block without removing it', () => {
    const world = new World('spawn-block')
    world.generateRegion(-2, 1, -2, 1)
    const y = world.surfaceHeight(0, 0) + 1
    expect(world.setBlock(0, y, 0, BlockId.DarkLog)).toBe(true)
    const safe = findSafeSpawn(world)
    expect(safe).toEqual({ x: 0.5, y: y + 1, z: 0.5 })
    expect(() => new CharacterController(world, safe!)).not.toThrow()
    expect(world.getBlock(0, y, 0)).toBe(BlockId.DarkLog)
  })

  it('searches nearby cells when the origin column is blocked to the top', () => {
    const world = new World('spawn-column')
    world.generateRegion(-2, 1, -2, 1)
    const base = world.surfaceHeight(0, 0) + 1
    for (let y = base; y <= WORLD_HEIGHT - 2; y++) expect(world.setBlock(0, y, 0, BlockId.Stone)).toBe(true)
    expect(findSafeSpawn(world, 0)).toBeNull()
    const safe = findSafeSpawn(world, 1)
    expect(safe).not.toBeNull()
    expect(safe?.x).not.toBe(0.5)
    expect(() => new CharacterController(world, safe!)).not.toThrow()
    expect(world.getBlock(0, base, 0)).toBe(BlockId.Stone)
  })

  it('does not respawn over a mined hole with no support below', () => {
    const world = new World('spawn-mined-hole', 4)
    world.generateRegion(-2, 1, -2, 1)
    const surface = world.surfaceHeight(0, 0)
    for (let y = surface; y >= surface - 5; y--) expect(world.setBlock(0, y, 0, BlockId.Air)).toBe(true)
    const safe = findSafeSpawn(world)
    expect(safe).not.toBeNull()
    expect(world.getBlock(Math.floor(safe!.x), safe!.y - 1, Math.floor(safe!.z))).not.toBe(BlockId.Air)
    expect(safe).not.toEqual({ x: 0.5, y: surface + 1, z: 0.5 })
    expect(() => new CharacterController(world, safe!)).not.toThrow()
  })

  it('lands on a floor and cannot fall through it', () => {
    const player = new CharacterController(flatWorld(), { x: 0.5, y: 8, z: 0.5 })
    simulate(player, idle, 120)
    expect(player.position.y).toBeCloseTo(1, 3)
    expect(player.grounded).toBe(true)
  })

  it('reports a hard landing once and suppresses impact after entering water', () => {
    const short = new CharacterController(flatWorld(), { x: 0.5, y: 3, z: 0.5 })
    let shortImpact = 0
    for (let frame = 0; frame < 90; frame++) {
      short.update(idle, 1 / 60)
      shortImpact = Math.max(shortImpact, short.landingDistance)
    }
    expect(shortImpact).toBeLessThan(3)

    const dry = new CharacterController(flatWorld(), { x: 0.5, y: 8, z: 0.5 })
    let impact = 0
    for (let frame = 0; frame < 120; frame++) {
      dry.update(idle, 1 / 60)
      impact = Math.max(impact, dry.landingDistance)
    }
    expect(impact).toBeGreaterThan(6)
    expect(dry.landingDistance).toBeLessThan(3)
    dry.resetForRespawn()
    expect(dry.landingDistance).toBe(0)
    expect(dry.velocity.y).toBe(0)

    const water = flatWorld()
    for (let y = 1; y <= 3; y++) expect(water.setBlock(0, y, 0, BlockId.Water)).toBe(true)
    const wet = new CharacterController(water, { x: 0.5, y: 8, z: 0.5 })
    let waterImpact = 0
    for (let frame = 0; frame < 180; frame++) {
      wet.update(idle, 1 / 60)
      waterImpact = Math.max(waterImpact, wet.landingDistance)
    }
    expect(waterImpact).toBe(0)
  })

  it('swims upward through water, sinks after release, and lands on its floor', () => {
    const world = flatWorld()
    for (let x = -2; x <= 2; x++) {
      for (let z = -2; z <= 2; z++) {
        for (let y = 1; y <= 3; y++) world.setBlock(x, y, z, BlockId.Water)
      }
    }
    const player = new CharacterController(world, { x: 0.5, y: 1, z: 0.5 })
    expect(player.swimming).toBe(true)
    simulate(player, { ...idle, jump: true }, 24)
    expect(player.position.y).toBeGreaterThan(1.5)
    expect(player.grounded).toBe(false)
    simulate(player, idle, 240)
    expect(player.position.y).toBeCloseTo(1, 2)
    expect(player.grounded).toBe(true)
    expect(player.swimming).toBe(true)
  })

  it('crosses a water shoreline without treating water as a wall', () => {
    const world = flatWorld()
    for (let x = 1; x <= 3; x++) {
      for (let y = 1; y <= 3; y++) world.setBlock(x, y, 0, BlockId.Water)
    }
    const player = new CharacterController(world, { x: 0.5, y: 1, z: 0.5 })
    simulate(player, idle, 2)
    simulate(player, { ...idle, strafe: 1 }, 35)
    expect(player.position.x).toBeGreaterThan(1.5)
    expect(player.swimming).toBe(true)
    simulate(player, { ...idle, strafe: -1 }, 90)
    expect(player.position.x).toBeLessThan(1)
    expect(player.swimming).toBe(false)
  })

  it('detects water at the edge of the player footprint and only tints a submerged head', () => {
    const world = flatWorld()
    for (let y = 1; y <= 3; y++) world.setBlock(1, y, 0, BlockId.Water)
    const touching = new CharacterController(world, { x: 0.75, y: 1, z: 0.5 })
    expect(touching.swimming).toBe(true)
    expect(touching.headUnderwater).toBe(false)
    const submerged = new CharacterController(world, { x: 1.5, y: 1, z: 0.5 })
    expect(submerged.swimming).toBe(true)
    expect(submerged.headUnderwater).toBe(true)
    const dry = new CharacterController(world, { x: 0.5, y: 1, z: 0.5 })
    expect(dry.swimming).toBe(false)
  })

  it('blocks a wall and ceiling, then lands after jumping', () => {
    const world = flatWorld()
    for (let y = 1; y <= 3; y++) world.setBlock(0, y, -1, BlockId.Stone)
    world.setBlock(0, 4, 0, BlockId.Stone)
    const player = new CharacterController(world, { x: 0.5, y: 1, z: 0.5 })
    simulate(player, idle, 2)
    simulate(player, { ...idle, forward: 1 }, 90)
    expect(player.position.z).toBeGreaterThanOrEqual(0.29)
    simulate(player, { ...idle, jump: true }, 60)
    expect(player.position.y).toBeCloseTo(1, 2)
    expect(player.grounded).toBe(true)
  })

  it('normalizes diagonal input and respects a horizontal world edge', () => {
    const world = flatWorld()
    const straight = new CharacterController(world, { x: 0.5, y: 1, z: 0.5 })
    const diagonal = new CharacterController(world, { x: 0.5, y: 1, z: 0.5 })
    simulate(straight, { ...idle, strafe: 1 }, 30)
    simulate(diagonal, { ...idle, strafe: 1, forward: 1 }, 30)
    const straightDistance = Math.hypot(straight.position.x - 0.5, straight.position.z - 0.5)
    const diagonalDistance = Math.hypot(diagonal.position.x - 0.5, diagonal.position.z - 0.5)
    expect(diagonalDistance).toBeCloseTo(straightDistance, 2)
    const edge = new CharacterController(world, { x: 1.5, y: 1, z: 1.5 }, -2, 2)
    simulate(edge, { ...idle, strafe: 1 }, 90)
    expect(edge.position.x).toBeLessThanOrEqual(1.7)
  })

  it('moves in all four directions and rotates forward movement with yaw', () => {
    const world = flatWorld()
    const directions = [
      [{ ...idle, forward: 1 }, 'z', -1],
      [{ ...idle, forward: -1 }, 'z', 1],
      [{ ...idle, strafe: 1 }, 'x', 1],
      [{ ...idle, strafe: -1 }, 'x', -1],
      [{ ...idle, forward: 1, yaw: Math.PI / 2 }, 'x', -1],
      [{ ...idle, strafe: 1, yaw: Math.PI / 2 }, 'z', -1],
    ] as const
    for (const [input, axis, sign] of directions) {
      const player = new CharacterController(world, { x: 0.5, y: 1, z: 0.5 })
      simulate(player, idle, 2)
      simulate(player, input, 20)
      expect((player.position[axis] - 0.5) * sign).toBeGreaterThan(0.5)
    }
  })

  it('moves W along the camera horizontal look direction at different yaw and pitch', () => {
    const world = flatWorld()
    for (const yaw of [0, Math.PI / 2, -Math.PI / 2, Math.PI]) {
      for (const pitch of [-0.7, 0, 0.7]) {
        const camera = new THREE.PerspectiveCamera()
        camera.rotation.order = 'YXZ'
        camera.rotation.y = yaw
        camera.rotation.x = pitch
        const look = camera.getWorldDirection(new THREE.Vector3())
        const player = new CharacterController(world, { x: 0.5, y: 1, z: 0.5 })
        simulate(player, idle, 2)
        simulate(player, { ...idle, forward: 1, yaw }, 20)
        const movement = new THREE.Vector3(player.position.x - 0.5, 0, player.position.z - 0.5).normalize()
        const horizontalLook = new THREE.Vector3(look.x, 0, look.z).normalize()
        expect(movement.dot(horizontalLook)).toBeGreaterThan(0.999)
      }
    }
  })

  it('allows a jump briefly after leaving a ledge', () => {
    const world = flatWorld()
    for (let x = -2; x <= 0; x++) {
      for (let z = -2; z <= 2; z++) world.setBlock(x, 1, z, BlockId.Stone)
    }
    const player = new CharacterController(world, { x: 0.5, y: 2, z: 0.5 })
    simulate(player, idle, 2)
    for (let i = 0; i < 30 && player.grounded; i++) player.update({ ...idle, strafe: 1 }, 1 / 60)
    expect(player.grounded).toBe(false)
    player.update({ ...idle, jump: true }, 1 / 60)
    expect(player.velocity.y).toBeGreaterThan(0)
  })

  it('buffers a jump pressed just before landing', () => {
    const player = new CharacterController(flatWorld(), { x: 0.5, y: 1.5, z: 0.5 })
    simulate(player, idle, 11)
    expect(player.grounded).toBe(false)
    player.update({ ...idle, jump: true }, 1 / 60)
    simulate(player, idle, 5)
    expect(player.position.y).toBeGreaterThan(1)
    expect(player.velocity.y).toBeGreaterThan(0)
  })

  it('does not repeat a held jump and stops horizontal motion after input is cleared', () => {
    const player = new CharacterController(flatWorld(), { x: 0.5, y: 1, z: 0.5 })
    simulate(player, idle, 2)
    simulate(player, { ...idle, jump: true, strafe: 1 }, 100)
    expect(player.position.y).toBeCloseTo(1, 2)
    expect(player.grounded).toBe(true)
    const x = player.position.x
    player.stopInput()
    simulate(player, idle, 30)
    expect(player.position.x).toBeCloseTo(x, 4)
  })

  it('cannot walk through a one-block step but can jump onto it', () => {
    const world = flatWorld()
    for (let x = 1; x <= 2; x++) world.setBlock(x, 1, 0, BlockId.Stone)
    const player = new CharacterController(world, { x: 0.5, y: 1, z: 0.5 })
    simulate(player, idle, 2)
    simulate(player, { ...idle, strafe: 1 }, 25)
    expect(player.position.x).toBeLessThan(0.71)
    simulate(player, { ...idle, strafe: 1, jump: true }, 1)
    simulate(player, { ...idle, strafe: 1 }, 24)
    expect(player.position.x).toBeGreaterThan(1)
    expect(player.position.y).toBeGreaterThan(2)
  })
})
