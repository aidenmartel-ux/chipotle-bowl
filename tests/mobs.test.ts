import { describe, expect, it } from 'vitest'
import { MobSystem, PASSIVE_MOB_RULES, type Mob } from '../src/entities/MobSystem'
import { World } from '../src/world/World'
import { BlockId } from '../src/world/blocks'
import { attackDamage } from '../src/entities/CombatRules'
import { ItemId } from '../src/items/ItemRegistry'
import { MOB_DROPS } from '../src/entities/MobLoot'

describe('bounded wildlife and night threats', () => {
  it('spawns sheep by day, zombies at night, and removes zombies at dawn', () => {
    const world = new World('mob-rules', 3)
    world.generateRegion(-3, 3, -3, 3)
    const player = { x: 0.5, y: 18, z: 0.5 }
    const mobs = new MobSystem(world, 'mob-rules')
    mobs.update(1 / 60, player, false)
    expect([...mobs.mobs.values()].some(mob => mob.kind === 'sheep')).toBe(true)
    for (let i = 0; i < 121; i++) mobs.update(1 / 60, player, true)
    expect([...mobs.mobs.values()].some(mob => mob.kind === 'zombie')).toBe(true)
    expect(mobs.mobs.size).toBeLessThanOrEqual(12)
    mobs.update(1 / 60, player, false)
    expect([...mobs.mobs.values()].some(mob => mob.kind === 'zombie')).toBe(false)
  })

  it('spawns bounded chickens on grassy terrain and awards their drops once', () => {
    const world = new World('chicken-flock', 5)
    world.generateRegion(-3, 3, -3, 3)
    const mobs = new MobSystem(world, 'chicken-flock')
    const player = { x: 0.5, y: 18, z: 0.5 }
    mobs.update(1 / 60, player, false)
    const chickens = [...mobs.mobs.values()].filter(mob => mob.kind === 'chicken')
    expect(chickens.length).toBeGreaterThan(0)
    expect(chickens.length).toBeLessThanOrEqual(3)
    for (const chicken of chickens) {
      expect(world.getBlock(Math.floor(chicken.x), chicken.y - 1, Math.floor(chicken.z))).toBe(BlockId.Grass)
      expect(chicken.health).toBe(PASSIVE_MOB_RULES.chicken.health)
    }
    const chicken = chickens[0]
    const origin = { x: chicken.x - 2, y: chicken.y + 0.8, z: chicken.z }
    const direction = { x: 1, y: 0, z: 0 }
    expect(mobs.hit(origin, direction, 3, 2)?.killed).toBe(false)
    expect(mobs.hit(origin, direction, 3, 1)?.killed).toBe(true)
    expect(mobs.hit(origin, direction, 3, 1)).toBeNull()
    expect(MOB_DROPS.chicken).toEqual([ItemId.RawChicken, ItemId.Feather])
    expect(new MobSystem(world, 'chicken-flock', [...mobs.defeated]).defeated.has(chicken.id)).toBe(true)
  })

  it('spawns bounded cows on grass and awards beef and leather once', () => {
    const world = new World('cow-herd', 5)
    world.generateRegion(-3, 3, -3, 3)
    const mobs = new MobSystem(world, 'cow-herd')
    mobs.update(1 / 60, { x: 0.5, y: 18, z: 0.5 }, false)
    const cows = [...mobs.mobs.values()].filter(mob => mob.kind === 'cow')
    expect(cows.length).toBeGreaterThan(0)
    expect(cows.length).toBeLessThanOrEqual(2)
    const cow = cows[0]
    expect(world.getBlock(Math.floor(cow.x), cow.y - 1, Math.floor(cow.z))).toBe(BlockId.Grass)
    expect(cow.health).toBe(PASSIVE_MOB_RULES.cow.health)
    const origin = { x: cow.x - 2, y: cow.y + 0.8, z: cow.z }
    const direction = { x: 1, y: 0, z: 0 }
    for (let hit = 1; hit <= 7; hit++) expect(mobs.hit(origin, direction, 3, 1)?.killed).toBe(hit === 7)
    expect(mobs.hit(origin, direction, 3, 1)).toBeNull()
    expect(MOB_DROPS.cow).toEqual([ItemId.RawBeef, ItemId.Leather])
    expect(new MobSystem(world, 'cow-herd', [...mobs.defeated]).defeated.has(cow.id)).toBe(true)
  })

  it('uses mob hit points only, honors obstruction, and remembers defeats', () => {
    const world = new World('mob-combat', 3)
    world.generateRegion(-2, 2, -2, 2)
    const mobs = new MobSystem(world, 'mob-combat')
    const mob = { id: '1,0,sheep', kind: 'sheep' as const, x: 2, y: 18, z: 0, health: 5, phase: 0, attackDelay: 0,
      heading: 0, desiredHeading: 0, turnTime: 3 }
    mobs.mobs.set(mob.id, mob)
    const origin = { x: 0, y: 18.8, z: 0 }
    const direction = { x: 1, y: 0, z: 0 }
    expect(mobs.hit(origin, direction, 1, 5)).toBeNull()
    expect(mobs.hit(origin, direction, 3, 1)?.killed).toBe(false)
    expect(mob.health).toBe(4)
    expect(mobs.hit(origin, direction, 3, 4)?.killed).toBe(true)
    expect(mobs.defeated.has(mob.id)).toBe(true)
    expect(new MobSystem(world, 'mob-combat', [...mobs.defeated]).defeated.has(mob.id)).toBe(true)
  })

  it('does not let a zombie attack through a wall or across a floor', () => {
    const world = new World('zombie-cover', 3)
    world.generateRegion(-1, 1, -1, 1)
    const mobs = new MobSystem(world, 'zombie-cover')
    const zombie = { id: 'covered-zombie', kind: 'zombie' as const, x: 0.99, y: 45, z: 0.5,
      health: 10, phase: 0, attackDelay: 0, heading: 0, desiredHeading: 0, turnTime: 100 }
    mobs.mobs.set(zombie.id, zombie)
    const player = { x: 2.01, y: 45, z: 0.5 }
    expect(world.setBlock(1, 45, 0, BlockId.Stone)).toBe(true)
    expect(world.setBlock(1, 46, 0, BlockId.Stone)).toBe(true)
    expect(mobs.update(1 / 60, player, true)).toBe(0)
    expect(zombie.attackDelay).toBe(0)

    world.setBlock(1, 45, 0, BlockId.Air)
    world.setBlock(1, 46, 0, BlockId.Air)
    expect(mobs.update(1 / 60, player, true)).toBe(2)
    zombie.attackDelay = 0
    world.setBlock(0, 46, 0, BlockId.Stone)
    expect(mobs.update(1 / 60, { x: zombie.x, y: 47, z: zombie.z }, true)).toBe(0)
  })

  it('needs five hand hits, two wooden-sword hits or one stone-sword hit', () => {
    const world = new World('mob-hits', 3)
    const origin = { x: 0, y: 18.8, z: 0 }
    const direction = { x: 1, y: 0, z: 0 }
    for (const [item, hits] of [[null, 5], [ItemId.WoodenSword, 2], [ItemId.StoneSword, 1], [ItemId.IronSword, 1]] as const) {
      const mobs = new MobSystem(world, 'mob-hits')
      const mob = { id: 'sheep', kind: 'sheep' as const, x: 2, y: 18, z: 0, health: 5, phase: 0, attackDelay: 0,
        heading: 0, desiredHeading: 0, turnTime: 3 }
      mobs.mobs.set(mob.id, mob)
      for (let hit = 1; hit <= hits; hit++) expect(mobs.hit(origin, direction, 3, attackDamage(item))?.killed).toBe(hit === hits)
    }
  })

  it('eases a one-block change in ground height instead of snapping visually', () => {
    const world = new World('mob-step', 3)
    world.generateRegion(-1, 1, -1, 1)
    const x = 5.5, z = 5.5
    const ground = world.surfaceHeight(5, 5)
    const mobs = new MobSystem(world, 'mob-step')
    mobs.mobs.set('step', { id: 'step', kind: 'sheep', x, y: ground + 2, z, health: 5, phase: 0, attackDelay: 0,
      heading: 0, desiredHeading: 0, turnTime: 3 })
    mobs.update(1 / 60, { x, y: ground + 1, z }, false)
    const height = mobs.mobs.get('step')!.y
    expect(height).toBeLessThan(ground + 2)
    expect(height).toBeGreaterThan(ground + 1)
  })

  it('limits turning and downward movement while crossing adjacent terrain cells', () => {
    const world = new World('sheep-slope', 3)
    world.generateRegion(-2, 2, -2, 2)
    let edge: { x: number; z: number; y: number } | null = null
    for (let z = -16; z < 16 && !edge; z++) for (let x = -16; x < 15 && !edge; x++) {
      const y = world.surfaceHeight(x, z)
      if (world.surfaceHeight(x + 1, z) === y - 1 && world.getBlock(x, y, z) === BlockId.Grass &&
        world.getBlock(x, y + 1, z) === BlockId.Air && world.getBlock(x + 1, y, z) === BlockId.Air) edge = { x, z, y }
    }
    expect(edge).not.toBeNull()
    const mobs = new MobSystem(world, 'sheep-slope')
    const sheep = { id: 'edge', kind: 'sheep' as const, x: edge!.x + 0.99, y: edge!.y + 1, z: edge!.z + 0.5,
      health: 5, phase: 0, attackDelay: 0, heading: 0, desiredHeading: 0, turnTime: 100 }
    mobs.mobs.set(sheep.id, sheep)
    let lastY = sheep.y
    for (let i = 0; i < 90; i++) {
      mobs.update(1 / 60, { x: edge!.x + 20, y: edge!.y + 1, z: edge!.z + 0.5 }, false)
      expect(Math.abs(sheep.y - lastY)).toBeLessThanOrEqual(0.051)
      lastY = sheep.y
    }
    expect(sheep.x).toBeGreaterThan(edge!.x + 1)
    sheep.desiredHeading = Math.PI
    sheep.turnTime = 100
    const before = sheep.heading
    mobs.update(1 / 60, { x: edge!.x + 20, y: edge!.y + 1, z: edge!.z + 0.5 }, false)
    expect(Math.abs(sheep.heading - before)).toBeLessThanOrEqual(1.5 / 60 + 0.001)
  })

  it('keeps a sheep supported while its footprint still overlaps a higher block', () => {
    const world = new World('sheep-edge-support', 3)
    world.generateRegion(-1, 1, -1, 1)
    for (let x = 0; x <= 2; x++) for (let z = 0; z <= 2; z++) {
      world.setBlock(x, 34, z, x === 0 ? BlockId.Stone : BlockId.Air)
      world.setBlock(x, 33, z, BlockId.Stone)
      for (let y = 35; y <= 37; y++) world.setBlock(x, y, z, BlockId.Air)
    }
    const mobs = new MobSystem(world, 'sheep-edge-support')
    const sheep = { id: 'edge-support', kind: 'sheep' as const, x: 0.99, y: 35, z: 1.5,
      health: 5, phase: 0, attackDelay: 0, heading: 0, desiredHeading: 0, turnTime: 100 }
    mobs.mobs.set(sheep.id, sheep)
    for (let frame = 0; frame < 30; frame++) {
      mobs.update(1 / 60, { x: 12, y: 35, z: 1.5 }, false)
      expect(sheep.x).toBeLessThan(1.3)
      expect(sheep.y).toBeCloseTo(35, 4)
    }
  })

  it('holds a sheep still during an idle beat, then resumes wandering', () => {
    const world = new World('sheep-idle', 3)
    world.generateRegion(-1, 1, -1, 1)
    const y = world.surfaceHeight(5, 5) + 1
    const mobs = new MobSystem(world, 'sheep-idle')
    const sheep: Mob = { id: 'idle', kind: 'sheep', x: 5.5, y, z: 5.5,
      health: 5, phase: 0, attackDelay: 0, heading: 0, desiredHeading: 0, turnTime: 100, idleTime: 0.2 }
    mobs.mobs.set(sheep.id, sheep)
    for (let i = 0; i < 10; i++) mobs.update(1 / 60, { x: 15, y, z: 5.5 }, false)
    expect(sheep.x).toBe(5.5)
    expect(sheep.moving).toBe(false)
    for (let i = 0; i < 10; i++) mobs.update(1 / 60, { x: 15, y, z: 5.5 }, false)
    expect(sheep.x).toBeGreaterThan(5.5)
    expect(sheep.moving).toBe(true)
  })

  it('applies one terrain-aware movement path to every passive animal size', () => {
    const world = new World('passive-profiles', 3)
    world.generateRegion(-1, 1, -1, 1)
    for (let x = 0; x < 7; x++) for (let z = 0; z < 7; z++) {
      world.setBlock(x, 34, z, BlockId.Stone)
      for (let y = 35; y < 39; y++) world.setBlock(x, y, z, BlockId.Air)
    }
    const mobs = new MobSystem(world, 'passive-profiles')
    for (const [index, kind] of (['sheep', 'chicken', 'cow'] as const).entries()) {
      const mob: Mob = { id: kind, kind, x: 1.5, y: 35, z: 1.5 + index * 1.5, health: PASSIVE_MOB_RULES[kind].health,
        phase: 0, attackDelay: 0, heading: 0, desiredHeading: 0, turnTime: 100 }
      mobs.mobs.set(kind, mob)
    }
    for (let frame = 0; frame < 60; frame++) mobs.update(1 / 60, { x: 12, y: 35, z: 3 }, false)
    for (const kind of ['sheep', 'chicken', 'cow'] as const) {
      const mob = mobs.mobs.get(kind)!
      expect(mob.x).toBeGreaterThan(1.5)
      expect(mob.y).toBe(35)
      expect(mob.moving).toBe(true)
    }
  })

  it('carries all passive species across a chunk seam without sinking or duplication', () => {
    const world = new World('animal-chunk-seam', 5)
    world.generateRegion(-1, 1, -1, 1)
    for (let x = 14; x <= 19; x++) for (let z = 0; z < 7; z++) {
      world.setBlock(x, 34, z, BlockId.Stone)
      for (let y = 35; y <= 38; y++) world.setBlock(x, y, z, BlockId.Air)
    }
    const mobs = new MobSystem(world, 'animal-chunk-seam')
    for (const [index, kind] of (['sheep', 'chicken', 'cow'] as const).entries()) {
      mobs.mobs.set(kind, { id: kind, kind, x: 15.5, y: 35, z: 1.5 + index * 2,
        health: PASSIVE_MOB_RULES[kind].health, phase: 0, attackDelay: 0,
        heading: 0, desiredHeading: 0, turnTime: 100 })
    }
    for (let frame = 0; frame < 150; frame++) {
      mobs.update(1 / 60, { x: 25, y: 35, z: 3 }, false)
      for (const kind of ['sheep', 'chicken', 'cow'] as const) {
        const mob = mobs.mobs.get(kind)!
        expect(mob.y).toBe(35)
      }
      expect(new Set(mobs.mobs.keys()).size).toBe(mobs.mobs.size)
      expect(mobs.mobs.size).toBeLessThanOrEqual(12)
    }
    for (const kind of ['sheep', 'chicken', 'cow'] as const) expect(mobs.mobs.get(kind)!.x).toBeGreaterThan(16)
  })

  it('keeps passive animals on the bank instead of sinking into deep water', () => {
    const world = new World('animal-water-bank', 5)
    world.generateRegion(-1, 1, -1, 1)
    for (let x = 0; x <= 4; x++) for (let z = 0; z < 7; z++) {
      world.setBlock(x, 30, z, BlockId.Stone)
      for (let y = 31; y <= 37; y++) world.setBlock(x, y, z,
        x === 0 && y === 34 ? BlockId.Stone : x > 0 && y <= 34 ? BlockId.Water : BlockId.Air)
    }
    const mobs = new MobSystem(world, 'animal-water-bank')
    for (const [index, kind] of (['sheep', 'chicken', 'cow'] as const).entries()) {
      mobs.mobs.set(kind, { id: kind, kind, x: 0.5, y: 35, z: 1.5 + index * 2,
        health: PASSIVE_MOB_RULES[kind].health, phase: 0, attackDelay: 0,
        heading: 0, desiredHeading: 0, turnTime: 100 })
    }
    for (let frame = 0; frame < 240; frame++) mobs.update(1 / 60, { x: 15, y: 35, z: 3 }, false)
    for (const kind of ['sheep', 'chicken', 'cow'] as const) {
      const mob = mobs.mobs.get(kind)!
      expect(mob.x).toBeLessThan(1 - PASSIVE_MOB_RULES[kind].radius + 0.01)
      expect(mob.y).toBe(35)
    }
  })

  it('keeps a bounded population while repeatedly moving the player across chunks', () => {
    const world = new World('animal-bounds', 5)
    world.generateRegion(-5, 5, -5, 5)
    const mobs = new MobSystem(world, 'animal-bounds')
    for (let index = 0; index < 20; index++) {
      const player = { x: index % 2 === 0 ? -25.5 : 25.5, y: 18, z: index % 4 < 2 ? -25.5 : 25.5 }
      for (let frame = 0; frame < 120; frame++) mobs.update(1 / 60, player, false)
      expect(mobs.mobs.size).toBeLessThanOrEqual(12)
      expect([...mobs.mobs.values()].filter(mob => mob.kind === 'sheep').length).toBeLessThanOrEqual(5)
      expect([...mobs.mobs.values()].filter(mob => mob.kind === 'chicken').length).toBeLessThanOrEqual(3)
      expect([...mobs.mobs.values()].filter(mob => mob.kind === 'cow').length).toBeLessThanOrEqual(2)
    }
  })

  it('raises sheep before they enter a higher terrain cell', () => {
    const world = new World('sheep-uphill', 3)
    world.generateRegion(-2, 2, -2, 2)
    let edge: { x: number; z: number; y: number } | null = null
    for (let z = -16; z < 16 && !edge; z++) for (let x = -16; x < 15 && !edge; x++) {
      const y = world.surfaceHeight(x, z)
      if (world.surfaceHeight(x + 1, z) === y + 1 && world.getBlock(x, y + 1, z) === BlockId.Air &&
        world.getBlock(x + 1, y + 2, z) === BlockId.Air && world.getBlock(x + 1, y + 3, z) === BlockId.Air) edge = { x, z, y }
    }
    expect(edge).not.toBeNull()
    const mobs = new MobSystem(world, 'sheep-uphill')
    const sheep = { id: 'uphill', kind: 'sheep' as const, x: edge!.x + 0.999, y: edge!.y + 1, z: edge!.z + 0.5,
      health: 5, phase: 0, attackDelay: 0, heading: 0, desiredHeading: 0, turnTime: 100 }
    mobs.mobs.set(sheep.id, sheep)
    mobs.update(1 / 60, { x: edge!.x + 20, y: edge!.y + 1, z: edge!.z + 0.5 }, false)
    expect(sheep.x).toBeLessThan(edge!.x + 1)
    expect(sheep.y).toBeGreaterThan(edge!.y + 1)
    for (let i = 0; i < 40; i++) mobs.update(1 / 60, { x: edge!.x + 20, y: edge!.y + 1, z: edge!.z + 0.5 }, false)
    expect(sheep.x).toBeGreaterThan(edge!.x + 1)
    expect(sheep.y).toBeGreaterThanOrEqual(edge!.y + 1.9)
  })

  it('does not move a sheep diagonally through a two-block corner', () => {
    const world = new World('sheep-corner', 3)
    world.generateRegion(-1, 1, -1, 1)
    for (let x = 0; x <= 2; x++) for (let z = 0; z <= 2; z++) {
      expect(world.setBlock(x, 34, z, BlockId.Stone)).toBe(true)
      for (let y = 35; y <= 37; y++) expect(world.setBlock(x, y, z, BlockId.Air)).toBe(true)
    }
    for (const [x, z] of [[1, 0], [0, 1]]) for (const y of [35, 36]) {
      expect(world.setBlock(x, y, z, BlockId.Stone)).toBe(true)
    }
    const mobs = new MobSystem(world, 'sheep-corner')
    const sheep = { id: 'corner', kind: 'sheep' as const, x: 0.5, y: 35, z: 0.5,
      health: 5, phase: 0, attackDelay: 0, heading: Math.PI / 4, desiredHeading: Math.PI / 4, turnTime: 100 }
    mobs.mobs.set(sheep.id, sheep)
    for (let frame = 0; frame < 200; frame++) mobs.update(1 / 60, { x: 10, y: 35, z: 10 }, false)
    expect(sheep.x).toBeLessThan(0.72)
    expect(sheep.z).toBeLessThan(0.72)
  })

  it('falls when the ground under a sheep is mined instead of floating over the edit', () => {
    const world = new World('sheep-mined-floor', 3)
    world.generateRegion(-1, 1, -1, 1)
    let cell: { x: number; z: number; y: number } | null = null
    for (let z = -8; z < 8 && !cell; z++) for (let x = -8; x < 8 && !cell; x++) {
      const y = world.surfaceHeight(x, z)
      if (world.getBlock(x, y, z) === BlockId.Grass && world.getBlock(x, y - 1, z) !== BlockId.Air) cell = { x, z, y }
    }
    expect(cell).not.toBeNull()
    const mobs = new MobSystem(world, 'sheep-mined-floor')
    const sheep = { id: 'mined-floor', kind: 'sheep' as const, x: cell!.x + 0.5, y: cell!.y + 1, z: cell!.z + 0.5,
      health: 5, phase: 0, attackDelay: 0, heading: 0, desiredHeading: 0, turnTime: 100 }
    mobs.mobs.set(sheep.id, sheep)
    world.setBlock(cell!.x, cell!.y, cell!.z, BlockId.Air)
    for (let frame = 0; frame < 30; frame++) mobs.update(1 / 60, { x: sheep.x, y: sheep.y, z: sheep.z }, false)
    expect(sheep.y).toBeCloseTo(cell!.y, 1)
    world.setBlock(cell!.x, cell!.y - 1, cell!.z, BlockId.Air)
    for (let frame = 0; frame < 30; frame++) mobs.update(1 / 60, { x: sheep.x, y: sheep.y, z: sheep.z }, false)
    expect(sheep.y).toBeCloseTo(cell!.y - 1, 1)
  })

  it('stands on the actual top of a paired low bed', () => {
    const world = new World('sheep-bed-height', 3)
    world.generateRegion(-1, 1, -1, 1)
    const y = 35
    expect(world.setBlock(5, y, 5, BlockId.Bed)).toBe(true)
    expect(world.setBlock(5, y, 4, BlockId.BedHeadNorth)).toBe(true)
    const mobs = new MobSystem(world, 'sheep-bed-height')
    const sheep = { id: 'bed-height', kind: 'sheep' as const, x: 5.5, y: y + 0.5, z: 5.5,
      health: 5, phase: 0, attackDelay: 0, heading: 0, desiredHeading: 0, turnTime: 100 }
    mobs.mobs.set(sheep.id, sheep)
    for (let frame = 0; frame < 10; frame++) mobs.update(1 / 60, { x: sheep.x, y: sheep.y, z: sheep.z }, false)
    expect(sheep.y).toBeCloseTo(y + 0.5, 3)
    world.setBlock(8, y, 8, BlockId.Bed)
    const legacy = { ...sheep, id: 'old-bed-height', x: 8.5, y: y + 1, z: 8.5 }
    const oldMobs = new MobSystem(world, 'sheep-bed-height')
    oldMobs.mobs.set(legacy.id, legacy)
    for (let frame = 0; frame < 10; frame++) oldMobs.update(1 / 60, { x: legacy.x, y: legacy.y, z: legacy.z }, false)
    expect(legacy.y).toBe(y + 1)
  })

  it('steps onto a paired bed without rising to an invisible full-block top', () => {
    const world = new World('sheep-bed-step', 3)
    world.generateRegion(-1, 1, -1, 1)
    world.setBlock(4, 34, 5, BlockId.Stone)
    world.setBlock(5, 35, 5, BlockId.Bed)
    world.setBlock(5, 35, 4, BlockId.BedHeadNorth)
    const mobs = new MobSystem(world, 'sheep-bed-step')
    const sheep = { id: 'bed-step', kind: 'sheep' as const, x: 4.999, y: 35, z: 5.5,
      health: 5, phase: 0, attackDelay: 0, heading: 0, desiredHeading: 0, turnTime: 100 }
    mobs.mobs.set(sheep.id, sheep)
    for (let frame = 0; frame < 20; frame++) mobs.update(1 / 60, { x: 25, y: 35, z: 5.5 }, false)
    expect(sheep.x).toBeGreaterThan(5)
    expect(sheep.y).toBeCloseTo(35.5, 2)
  })
})
