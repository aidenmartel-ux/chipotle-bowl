export const DAY_LENGTH_SECONDS = 20 * 60
export const INITIAL_WORLD_TIME_SECONDS = DAY_LENGTH_SECONDS / 3 // Day one, 08:00.
export const MAX_WORLD_TIME_SECONDS = 1_000_000_000

type LightingStop = { hour: number; sky: readonly [number, number, number]; ambient: number; sun: number; fogNear: number; fogFar: number }
const LIGHTING_STOPS: readonly LightingStop[] = [
  { hour: 0, sky: [9, 18, 36], ambient: 0.38, sun: 0.12, fogNear: 18, fogFar: 70 },
  { hour: 5, sky: [16, 28, 49], ambient: 0.42, sun: 0.12, fogNear: 20, fogFar: 74 },
  { hour: 6.5, sky: [111, 75, 76], ambient: 0.85, sun: 0.55, fogNear: 28, fogFar: 92 },
  { hour: 8, sky: [166, 206, 224], ambient: 2, sun: 2.3, fogNear: 45, fogFar: 130 },
  { hour: 16, sky: [166, 206, 224], ambient: 2, sun: 2.3, fogNear: 45, fogFar: 130 },
  { hour: 18, sky: [150, 89, 83], ambient: 0.95, sun: 0.65, fogNear: 30, fogFar: 100 },
  { hour: 19.5, sky: [23, 32, 57], ambient: 0.43, sun: 0.14, fogNear: 20, fogFar: 74 },
  { hour: 24, sky: [9, 18, 36], ambient: 0.38, sun: 0.12, fogNear: 18, fogFar: 70 },
]

export type WorldLighting = {
  sky: readonly [number, number, number]
  ambient: number
  sun: number
  fogNear: number
  fogFar: number
  orbitAngle: number
  night: boolean
}

export function validWorldTime(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0 && value <= MAX_WORLD_TIME_SECONDS
}

function lerp(a: number, b: number, amount: number): number { return a + (b - a) * amount }

export function lightingAt(worldTimeSeconds: number): WorldLighting {
  const hour = ((worldTimeSeconds % DAY_LENGTH_SECONDS) / DAY_LENGTH_SECONDS) * 24
  let previous = LIGHTING_STOPS[0]
  let next = LIGHTING_STOPS[LIGHTING_STOPS.length - 1]
  for (let index = 1; index < LIGHTING_STOPS.length; index++) {
    next = LIGHTING_STOPS[index]
    if (hour <= next.hour) break
    previous = next
  }
  const span = next.hour - previous.hour
  const amount = span === 0 ? 0 : Math.max(0, Math.min(1, (hour - previous.hour) / span))
  return {
    sky: [lerp(previous.sky[0], next.sky[0], amount), lerp(previous.sky[1], next.sky[1], amount), lerp(previous.sky[2], next.sky[2], amount)],
    ambient: lerp(previous.ambient, next.ambient, amount),
    sun: lerp(previous.sun, next.sun, amount),
    fogNear: lerp(previous.fogNear, next.fogNear, amount),
    fogFar: lerp(previous.fogFar, next.fogFar, amount),
    orbitAngle: (hour / 24 - 0.25) * Math.PI * 2,
    night: hour < 6 || hour >= 19,
  }
}

export class WorldClock {
  constructor(private time = INITIAL_WORLD_TIME_SECONDS) {
    if (!validWorldTime(time)) throw new Error('Invalid world time.')
  }

  get seconds(): number { return this.time }

  get label(): string {
    const day = Math.floor(this.time / DAY_LENGTH_SECONDS) + 1
    const minutes = Math.floor((this.time % DAY_LENGTH_SECONDS) / DAY_LENGTH_SECONDS * 24 * 60)
    const hour = Math.floor(minutes / 60).toString().padStart(2, '0')
    const minute = (minutes % 60).toString().padStart(2, '0')
    return `Day ${day} · ${hour}:${minute}`
  }

  advance(dt: number): void {
    if (!Number.isFinite(dt) || dt <= 0 || dt > 0.1) return
    this.time = Math.min(MAX_WORLD_TIME_SECONDS, this.time + dt)
  }

  sleepUntilMorning(): boolean {
    if (!this.lighting.night) return false
    const nextMorning = (Math.floor(this.time / DAY_LENGTH_SECONDS) + 1) * DAY_LENGTH_SECONDS + INITIAL_WORLD_TIME_SECONDS
    this.time = Math.min(MAX_WORLD_TIME_SECONDS, nextMorning)
    return true
  }

  get lighting(): WorldLighting { return lightingAt(this.time) }
}
