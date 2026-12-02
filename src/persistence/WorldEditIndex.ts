import { chunkCoordinate, chunkKey } from '../world/coordinates'
import type { SavedEdit } from './SaveStore'

/** Keeps the latest edit for each cell while locating edits by chunk for streaming. */
export class WorldEditIndex {
  private readonly byCell = new Map<string, SavedEdit>()
  private readonly byChunk = new Map<string, Set<string>>()

  /** Check a complete operation before changing the world or inventory. */
  canAdd(cells: readonly (readonly [number, number, number])[], limit: number): boolean {
    const added = new Set<string>()
    for (const [x, y, z] of cells) {
      const key = `${x},${y},${z}`
      if (!this.byCell.has(key)) added.add(key)
    }
    return this.byCell.size + added.size <= limit
  }

  set(edit: SavedEdit): void {
    const [x, y, z] = edit
    const cell = `${x},${y},${z}`
    if (!this.byCell.has(cell)) {
      const chunk = chunkKey(chunkCoordinate(x), chunkCoordinate(z))
      let cells = this.byChunk.get(chunk)
      if (!cells) {
        cells = new Set()
        this.byChunk.set(chunk, cells)
      }
      cells.add(cell)
    }
    this.byCell.set(cell, edit)
  }

  *inChunk(chunkX: number, chunkZ: number): IterableIterator<SavedEdit> {
    for (const cell of this.byChunk.get(chunkKey(chunkX, chunkZ)) ?? []) {
      const edit = this.byCell.get(cell)
      if (edit) yield edit
    }
  }

  values(): IterableIterator<SavedEdit> {
    return this.byCell.values()
  }
}
