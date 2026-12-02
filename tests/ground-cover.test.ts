import { describe, expect, it } from 'vitest'
import { groundPlantsInChunk } from '../src/world/GroundCover'
import { World } from '../src/world/World'
import { BlockId } from '../src/world/blocks'

describe('seeded ground cover', () => {
  it('stays deterministic across chunk load order, including negative coordinates', () => {
    const first = new World('ground-cover')
    first.generateRegion(-3, 2, -3, 2)
    const reversed = new World('ground-cover')
    reversed.generateRegion(0, 2, 0, 2)
    reversed.generateRegion(-3, 0, -3, 0)
    for (const [x, z] of [[-2, -2], [-1, 0], [0, 0], [1, 1]]) {
      expect(groundPlantsInChunk(first, x, z)).toEqual(groundPlantsInChunk(reversed, x, z))
    }
    const plants = [-2, -1, 0, 1].flatMap(x => [-2, -1, 0, 1].flatMap(z => groundPlantsInChunk(first, x, z)))
    expect(plants.length).toBeGreaterThan(20)
    expect(plants.some(plant => plant.grove)).toBe(true)
    expect(plants.some(plant => !plant.grove)).toBe(true)
    expect(plants.every(plant => Math.abs(plant.x) >= 8 || Math.abs(plant.z) >= 8)).toBe(true)
  })

  it('removes a plant when its grass or free space is edited', () => {
    const world = new World('ground-cover-edits')
    world.generateRegion(-2, 1, -2, 1)
    const plant = groundPlantsInChunk(world, -1, -1)[0]
    expect(plant).toBeDefined()
    expect(world.setBlock(plant.x, plant.y, plant.z, BlockId.Planks)).toBe(true)
    expect(groundPlantsInChunk(world, -1, -1)).not.toContainEqual(plant)
    expect(world.setBlock(plant.x, plant.y, plant.z, BlockId.Air)).toBe(true)
    expect(groundPlantsInChunk(world, -1, -1)).toContainEqual(plant)
    expect(world.setBlock(plant.x, plant.y - 1, plant.z, BlockId.Dirt)).toBe(true)
    expect(groundPlantsInChunk(world, -1, -1)).not.toContainEqual(plant)
  })
})
