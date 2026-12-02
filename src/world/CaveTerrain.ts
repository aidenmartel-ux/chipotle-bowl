const CELL_SIZE = 64

export type CaveEntrance = { x: number; z: number; ground: number; directionX: number; directionZ: number }
type CaveLayout = CaveEntrance & { bend: number }

function cellHash(seedHash: number, cellX: number, cellZ: number): number {
  let value = seedHash ^ Math.imul(cellX, 0x45d9f3b) ^ Math.imul(cellZ, 0x27d4eb2d)
  value = Math.imul(value ^ (value >>> 16), 0x45d9f3b)
  return (value ^ (value >>> 16)) >>> 0
}

/** Original shallow passages with a walkable descent and a small stone chamber. */
export class CaveTerrain {
  private readonly layouts = new Map<string, CaveLayout | null>()

  constructor(private readonly seedHash: number, private readonly surfaceHeight: (x: number, z: number) => number) {}

  entrance(cellX: number, cellZ: number): CaveEntrance | null {
    const layout = this.layout(cellX, cellZ)
    return layout ? { x: layout.x, z: layout.z, ground: layout.ground, directionX: layout.directionX, directionZ: layout.directionZ } : null
  }

  isCave(x: number, y: number, z: number, surface: number): boolean {
    if (y < 2 || y > surface || surface < 14) return false
    const layout = this.layout(Math.floor(x / CELL_SIZE), Math.floor(z / CELL_SIZE))
    if (!layout) return false
    const dx = x - layout.x
    const dz = z - layout.z
    const along = dx * layout.directionX + dz * layout.directionZ
    const cross = -dx * layout.directionZ + dz * layout.directionX
    const bend = Math.sin(along * 0.22 + layout.bend) - Math.sin(layout.bend)
    const centerY = layout.ground - Math.floor(Math.max(0, along) * 0.47)
    if (along >= 0 && along <= 22 && Math.abs(cross - bend) <= 1.45 && y >= centerY - 1 && y <= centerY + 1) return true
    const chamberAlong = along - 22
    const chamberCross = cross - bend
    const chamberY = layout.ground - 10
    return chamberAlong * chamberAlong / 36 + chamberCross * chamberCross / 25 + (y - chamberY) ** 2 / 12.25 <= 1
  }

  private layout(cellX: number, cellZ: number): CaveLayout | null {
    const key = `${cellX},${cellZ}`
    if (this.layouts.has(key)) return this.layouts.get(key)!
    const hash = cellHash(this.seedHash, cellX, cellZ)
    const x = cellX * CELL_SIZE + 24 + (hash % 16)
    const z = cellZ * CELL_SIZE + 24 + ((hash >>> 8) % 16)
    const ground = this.surfaceHeight(x, z)
    const direction = (hash >>> 16) & 3
    const layout = ground < 16 ? null : {
      x, z, ground,
      directionX: direction === 0 ? 1 : direction === 1 ? -1 : 0,
      directionZ: direction === 2 ? 1 : direction === 3 ? -1 : 0,
      bend: ((hash >>> 20) % 8) * Math.PI / 4,
    }
    this.layouts.set(key, layout)
    return layout
  }
}
