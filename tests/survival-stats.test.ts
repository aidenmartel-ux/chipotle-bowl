import { describe, expect, it } from 'vitest'
import { SurvivalStats, fallDamageFromDistance, validSurvival } from '../src/player/SurvivalStats'
import { Hotbar } from '../src/items/Hotbar'
import { ItemId } from '../src/items/ItemRegistry'
import { SmeltRecipeId, smeltRecipeById } from '../src/items/Smelting'

describe('survival statistics', () => {
  it('turns only hard landings into bounded integer health damage', () => {
    expect(fallDamageFromDistance(2.9)).toBe(0)
    expect(fallDamageFromDistance(3)).toBe(0)
    expect(fallDamageFromDistance(4)).toBe(1)
    expect(fallDamageFromDistance(8)).toBe(5)
    expect(fallDamageFromDistance(23)).toBe(20)
    expect(fallDamageFromDistance(Number.NaN)).toBe(0)
  })
  it('drains hunger only during sustained moving sprint and preserves partial progress', () => {
    const stats = new SurvivalStats()
    for (let i = 0; i < 1800; i++) stats.update(1 / 60, false)
    expect(stats.hunger).toBe(20)
    for (let i = 0; i < 1800; i++) stats.update(1 / 60, true)
    expect(stats.hunger).toBe(20)
    const restored = new SurvivalStats(stats.snapshot)
    for (let i = 0; i < 1801; i++) restored.update(1 / 60, true)
    expect(restored.hunger).toBe(19)
    expect(validSurvival(restored.snapshot)).toBe(true)
  })

  it('bounds food, damage, starvation, respawn, and invalid snapshots', () => {
    const stats = new SurvivalStats()
    stats.damage(8)
    expect(stats.health).toBe(12)
    expect(stats.eat(6)).toBe(false)
    for (let i = 0; i < 600; i++) stats.update(1 / 60, false)
    expect(stats.hunger).toBe(20)
    expect(validSurvival({ ...stats.snapshot, hunger: -1 })).toBe(false)
    stats.damage(20)
    expect(stats.health).toBe(0)
    stats.respawn()
    expect(stats.snapshot).toEqual({ health: 20, hunger: 20, sprintExhaustion: 0, starvationTime: 0 })
  })

  it('starvation affects the player but cannot kill directly', () => {
    const stats = new SurvivalStats({ health: 3, hunger: 0, sprintExhaustion: 0, starvationTime: 0 })
    for (let i = 0; i < 1800; i++) stats.update(1 / 60, false)
    expect(stats.health).toBe(1)
    expect(stats.hunger).toBe(0)
    expect(stats.eat(4)).toBe(true)
    expect(stats.snapshot.starvationTime).toBeGreaterThanOrEqual(0)
  })

  it('cooks mutton through the existing atomic furnace transaction', () => {
    const inventory = new Hotbar()
    const recipe = smeltRecipeById(SmeltRecipeId.CookedMutton)!
    inventory.add(ItemId.RawMutton, 1)
    expect(inventory.smelt(recipe)).toBe(false)
    inventory.add(ItemId.Planks, 1)
    expect(inventory.smelt(recipe)).toBe(true)
    expect(inventory.count(ItemId.RawMutton)).toBe(0)
    expect(inventory.count(ItemId.Planks)).toBe(0)
    expect(inventory.count(ItemId.CookedMutton)).toBe(1)
  })
})
