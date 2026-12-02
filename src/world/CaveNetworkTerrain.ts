import type { CaveEntrance } from './CaveTerrain'

const CELL = 64
const DEPTH = 8

function hash(seed: number, x: number, z: number): number {
  let value = seed ^ Math.imul(x, 0x45d9f3b) ^ Math.imul(z, 0x27d4eb2d)
  value = Math.imul(value ^ (value >>> 16), 0x45d9f3b)
  return (value ^ (value >>> 16)) >>> 0
}

/** Connected underground corridors and occasional descending surface entrances. */
export class CaveNetworkTerrain {
  constructor(private readonly seed: number, private readonly heightAt: (x: number, z: number) => number) {}

  entrance(cellX: number, cellZ: number): CaveEntrance | null {
    const x = cellX * CELL + 12
    const z = cellZ * CELL + 32
    const ground = this.heightAt(x, z)
    if (hash(this.seed, cellX, cellZ) % 3 !== 0 || ground < 16 || ground > 21) return null
    return { x, z, ground, directionX: 1, directionZ: 0 }
  }

  isCave(x: number, y: number, z: number, surface: number): boolean {
    if (y < 2 || y > surface) return false
    const cellX = Math.floor(x / CELL)
    const cellZ = Math.floor(z / CELL)
    const centerX = cellX * CELL + 32
    const centerZ = cellZ * CELL + 32
    const eastWestZ = centerZ + Math.round(Math.sin((x + this.seed % 97) * 0.13) * 2)
    const northSouthX = centerX + Math.round(Math.sin((z - this.seed % 83) * 0.13) * 2)
    const corridor = Math.abs(z - eastWestZ) <= 2 || Math.abs(x - northSouthX) <= 2
    const chamber = (x - centerX) ** 2 + (z - centerZ) ** 2 <= 64
    if ((corridor || chamber) && y >= DEPTH - 1 && y <= DEPTH + 2 && surface >= y + 2) return true

    const entry = this.entrance(cellX, cellZ)
    if (!entry || x < entry.x || x > centerX || Math.abs(z - entry.z) > 1) return false
    const floor = entry.ground - Math.floor((x - entry.x) / 2)
    return y >= floor && y <= floor + 2
  }
}
