import { describe, expect, it } from 'vitest'
import { DAY_LENGTH_SECONDS, INITIAL_WORLD_TIME_SECONDS, MAX_WORLD_TIME_SECONDS, WorldClock, lightingAt, validWorldTime } from '../src/world/WorldClock'

describe('bounded world clock', () => {
  it('starts at 08:00, advances in simulation steps, and crosses midnight', () => {
    const clock = new WorldClock()
    expect(clock.seconds).toBe(INITIAL_WORLD_TIME_SECONDS)
    expect(clock.label).toBe('Day 1 · 08:00')
    clock.advance(1 / 60)
    expect(clock.seconds).toBeCloseTo(INITIAL_WORLD_TIME_SECONDS + 1 / 60)
    const rollover = new WorldClock(DAY_LENGTH_SECONDS - 0.01)
    rollover.advance(0.02)
    expect(rollover.label).toBe('Day 2 · 00:00')
  })

  it('rejects malformed time and frame deltas without changing clock state', () => {
    for (const invalid of [-1, Number.NaN, Number.POSITIVE_INFINITY, MAX_WORLD_TIME_SECONDS + 1]) {
      expect(validWorldTime(invalid)).toBe(false)
      expect(() => new WorldClock(invalid)).toThrow()
    }
    const clock = new WorldClock()
    for (const invalid of [-1, 0, 0.11, Number.NaN, Number.POSITIVE_INFINITY]) clock.advance(invalid)
    expect(clock.seconds).toBe(INITIAL_WORLD_TIME_SECONDS)
  })

  it('fades from night through sunrise and dusk without a day-boundary jump', () => {
    const night = lightingAt(0)
    const dawn = lightingAt(DAY_LENGTH_SECONDS * 6.5 / 24)
    const noon = lightingAt(DAY_LENGTH_SECONDS / 2)
    const dusk = lightingAt(DAY_LENGTH_SECONDS * 18 / 24)
    expect(night.ambient).toBeLessThan(dawn.ambient)
    expect(dawn.ambient).toBeLessThan(noon.ambient)
    expect(dusk.ambient).toBeLessThan(noon.ambient)
    expect(night.sky[0]).toBeLessThan(dawn.sky[0])
    expect(noon.fogFar).toBeGreaterThan(night.fogFar)
    expect(lightingAt(DAY_LENGTH_SECONDS).sky).toEqual(night.sky)
    expect(lightingAt(DAY_LENGTH_SECONDS).ambient).toBe(night.ambient)
  })
})
