import { describe, expect, it } from 'vitest'
import { landmarkGuide } from '../src/world/LandmarkGuide'
import { World } from '../src/world/World'

describe('pause-menu landmark guidance', () => {
  it('keeps original saved landscapes distinct from fresh terrain', () => {
    expect(landmarkGuide(new World('chipotle-bowl'), 0, 0)).toBe('Original landscape')
    const guide = landmarkGuide(new World('chipotle-bowl', 2), 0, 0)
    expect(guide).toContain('Village X ')
    expect(guide).toContain('Cave X ')
    expect(guide).toMatch(/\(\d+ blocks (?:N|NE|E|SE|S|SW|W|NW)\)/)
    expect(landmarkGuide(new World('chipotle-demo', 3), 0, 0)).toContain('Cave X ')
  })

  it('updates cave direction and distance from the player, including negative cells', () => {
    const world = new World('chipotle-bowl', 2)
    const cave = world.caveEntrance(-3, -2)!
    expect(cave).not.toBeNull()
    expect(landmarkGuide(world, cave.x, cave.z)).toContain(`Cave X ${cave.x}, Z ${cave.z} (0 blocks here)`)
    expect(landmarkGuide(world, cave.x + 8, cave.z)).toContain(`Cave X ${cave.x}, Z ${cave.z} (8 blocks W)`)
    expect(landmarkGuide(world, cave.x, cave.z + 8)).toContain(`Cave X ${cave.x}, Z ${cave.z} (8 blocks N)`)
  })
})
