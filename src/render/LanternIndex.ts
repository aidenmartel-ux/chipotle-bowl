import { BlockId } from '../world/blocks'
import { chunkCoordinate, chunkKey } from '../world/coordinates'

export type LanternPosition = { x: number; y: number; z: number }

export class LanternIndex {
  private readonly chunks = new Map<string, Map<string, LanternPosition>>()

  update(x: number, y: number, z: number, block: BlockId): boolean {
    const chunk = chunkKey(chunkCoordinate(x), chunkCoordinate(z))
    const cell = `${x},${y},${z}`
    const entries = this.chunks.get(chunk)
    if (block !== BlockId.Lantern) {
      if (!entries?.delete(cell)) return false
      if (entries.size === 0) this.chunks.delete(chunk)
      return true
    }
    if (entries?.has(cell)) return false
    const target = entries ?? new Map<string, LanternPosition>()
    target.set(cell, { x, y, z })
    if (!entries) this.chunks.set(chunk, target)
    return true
  }

  near(position: LanternPosition, limit = 8, radius = 10): LanternPosition[] {
    const closest: Array<{ position: LanternPosition; distance: number }> = []
    const chunkRadius = Math.ceil(radius / 16) + 1
    const cx = chunkCoordinate(position.x)
    const cz = chunkCoordinate(position.z)
    const radiusSquared = radius * radius
    for (let z = cz - chunkRadius; z <= cz + chunkRadius; z++) {
      for (let x = cx - chunkRadius; x <= cx + chunkRadius; x++) {
        for (const lamp of this.chunks.get(chunkKey(x, z))?.values() ?? []) {
          const distance = (lamp.x + 0.5 - position.x) ** 2 + (lamp.y + 0.5 - position.y) ** 2 + (lamp.z + 0.5 - position.z) ** 2
          if (distance > radiusSquared) continue
          const index = closest.findIndex(entry => distance < entry.distance)
          if (index < 0 && closest.length >= limit) continue
          closest.splice(index < 0 ? closest.length : index, 0, { position: lamp, distance })
          if (closest.length > limit) closest.pop()
        }
      }
    }
    return closest.map(entry => entry.position)
  }
}
