import { BlockId, isSolid } from './blocks'
import type { World } from './World'

export type BedDirection = 'north' | 'east' | 'south' | 'west'
export type BedCell = { x: number; y: number; z: number }
const directions: Record<BedDirection, readonly [number, number]> = {
  north: [0, -1], east: [1, 0], south: [0, 1], west: [-1, 0],
}
const feet: Record<BedDirection, BlockId> = {
  north: BlockId.Bed, east: BlockId.BedFootEast, south: BlockId.BedFootSouth, west: BlockId.BedFootWest,
}
const heads: Record<BedDirection, BlockId> = {
  north: BlockId.BedHeadNorth, east: BlockId.BedHeadEast, south: BlockId.BedHeadSouth, west: BlockId.BedHeadWest,
}

export function isBedBlock(block: BlockId): boolean {
  return block >= BlockId.Bed && block <= BlockId.BedHeadWest
}

export function bedDirectionFromYaw(yaw: number): BedDirection {
  const x = -Math.sin(yaw)
  const z = -Math.cos(yaw)
  return Math.abs(x) > Math.abs(z) ? x > 0 ? 'east' : 'west' : z > 0 ? 'south' : 'north'
}

export function bedParts(direction: BedDirection): readonly [BlockId, BlockId] {
  return [feet[direction], heads[direction]]
}

export function bedTopTurns(block: BlockId): number {
  if (block === BlockId.BedFootEast || block === BlockId.BedHeadEast) return 1
  if (block === BlockId.BedFootSouth || block === BlockId.BedHeadSouth) return 2
  if (block === BlockId.BedFootWest || block === BlockId.BedHeadWest) return 3
  return 0
}

/** Matching partner only: old one-cell beds and edited/orphaned halves stay safe. */
export function bedPartner(world: World, cell: BedCell): BedCell | null {
  const block = world.getBlock(cell.x, cell.y, cell.z)
  for (const direction of Object.keys(directions) as BedDirection[]) {
    const [dx, dz] = directions[direction]
    if (block === feet[direction]) {
      const partner = { x: cell.x + dx, y: cell.y, z: cell.z + dz }
      return world.getBlock(partner.x, partner.y, partner.z) === heads[direction] ? partner : null
    }
    if (block === heads[direction]) {
      const partner = { x: cell.x - dx, y: cell.y, z: cell.z - dz }
      return world.getBlock(partner.x, partner.y, partner.z) === feet[direction] ? partner : null
    }
  }
  return null
}

/** Old one-cell beds retain their original full-block shape. */
export function bedHeight(world: World, cell: BedCell): number {
  return bedPartner(world, cell) ? 0.5 : 1
}

export function bedHeadCell(foot: BedCell, direction: BedDirection): BedCell {
  const [dx, dz] = directions[direction]
  return { x: foot.x + dx, y: foot.y, z: foot.z + dz }
}

export function removeBedBlocks(world: World, cell: BedCell): BedCell[] | null {
  if (!isBedBlock(world.getBlock(cell.x, cell.y, cell.z))) return null
  const cells = [cell]
  const partner = bedPartner(world, cell)
  if (partner) cells.push(partner)
  const originals = cells.map(({ x, y, z }) => world.getBlock(x, y, z))
  for (let index = 0; index < cells.length; index++) {
    const { x, y, z } = cells[index]
    if (world.setBlock(x, y, z, world.naturalFluidAt(x, y, z))) continue
    for (let rollback = 0; rollback < index; rollback++) {
      const previous = cells[rollback]
      world.setBlock(previous.x, previous.y, previous.z, originals[rollback])
    }
    return null
  }
  return cells
}

/** Mine a support block and release a paired bed above it as one world edit. */
export function removeBlockAndUnsupportedBed(world: World, support: BedCell, replacement: BlockId.Air | BlockId.Water): BedCell[] | null {
  const original = world.getBlock(support.x, support.y, support.z)
  if (!isSolid(original) || !world.setBlock(support.x, support.y, support.z, replacement)) return null
  const above = { x: support.x, y: support.y + 1, z: support.z }
  if (!bedPartner(world, above)) return []
  const removed = removeBedBlocks(world, above)
  if (removed) return removed
  world.setBlock(support.x, support.y, support.z, original)
  return null
}
