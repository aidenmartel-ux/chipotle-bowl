import { BlockId, isSolid } from '../world/blocks'
import { PLAYER_HEIGHT, PLAYER_RADIUS, type Position } from '../physics/CharacterController'
import { Hotbar } from '../items/Hotbar'
import { blockForItem } from '../items/ItemRegistry'
import { ItemId } from '../items/ItemRegistry'
import { bedHeadCell, bedHeight, bedParts, isBedBlock, type BedDirection } from '../world/BedBlocks'
import { World } from '../world/World'

export type BlockHit = {
  x: number
  y: number
  z: number
  normalX: number
  normalY: number
  normalZ: number
  distance: number
}

function lowBedHit(origin: Position, direction: Position, x: number, y: number, z: number): BlockHit | null {
  let near = -Infinity
  let far = Infinity
  let normalX = 0, normalY = 0, normalZ = 0
  for (const [axis, low, high] of [['x', x, x + 1], ['y', y, y + 0.5], ['z', z, z + 1]] as const) {
    const speed = direction[axis]
    if (speed === 0) {
      if (origin[axis] < low || origin[axis] > high) return null
      continue
    }
    const first = (low - origin[axis]) / speed
    const second = (high - origin[axis]) / speed
    const entry = Math.min(first, second)
    const exit = Math.max(first, second)
    if (entry > near) {
      near = entry
      normalX = axis === 'x' ? first < second ? -1 : 1 : 0
      normalY = axis === 'y' ? first < second ? -1 : 1 : 0
      normalZ = axis === 'z' ? first < second ? -1 : 1 : 0
    }
    far = Math.min(far, exit)
    if (near > far) return null
  }
  if (far < 0) return null
  return { x, y, z, normalX, normalY, normalZ, distance: Math.max(0, near) }
}

export function raycastBlocks(world: World, origin: Position, direction: Position, reach = 6): BlockHit | null {
  const length = Math.hypot(direction.x, direction.y, direction.z)
  if (length === 0 || reach <= 0) return null
  const dx = direction.x / length
  const dy = direction.y / length
  const dz = direction.z / length
  let x = Math.floor(origin.x)
  let y = Math.floor(origin.y)
  let z = Math.floor(origin.z)
  const stepX = Math.sign(dx)
  const stepY = Math.sign(dy)
  const stepZ = Math.sign(dz)
  const deltaX = dx === 0 ? Infinity : Math.abs(1 / dx)
  const deltaY = dy === 0 ? Infinity : Math.abs(1 / dy)
  const deltaZ = dz === 0 ? Infinity : Math.abs(1 / dz)
  let nextX = dx === 0 ? Infinity : (dx > 0 ? x + 1 - origin.x : origin.x - x) * deltaX
  let nextY = dy === 0 ? Infinity : (dy > 0 ? y + 1 - origin.y : origin.y - y) * deltaY
  let nextZ = dz === 0 ? Infinity : (dz > 0 ? z + 1 - origin.z : origin.z - z) * deltaZ
  let distance = 0
  let normalX = 0
  let normalY = 0
  let normalZ = 0

  while (distance <= reach) {
    const block = world.getBlock(x, y, z)
    if (isSolid(block)) {
      if (isBedBlock(block) && bedHeight(world, { x, y, z }) < 1) {
        const hit = lowBedHit(origin, { x: dx, y: dy, z: dz }, x, y, z)
        if (hit && hit.distance >= distance - 1e-6 && hit.distance <= Math.min(nextX, nextY, nextZ) + 1e-6 && hit.distance <= reach) return hit
      } else return { x, y, z, normalX, normalY, normalZ, distance }
    }
    if (nextX <= nextY && nextX <= nextZ) {
      distance = nextX
      x += stepX
      nextX += deltaX
      normalX = -stepX; normalY = 0; normalZ = 0
    } else if (nextY <= nextZ) {
      distance = nextY
      y += stepY
      nextY += deltaY
      normalX = 0; normalY = -stepY; normalZ = 0
    } else {
      distance = nextZ
      z += stepZ
      nextZ += deltaZ
      normalX = 0; normalY = 0; normalZ = -stepZ
    }
  }
  return null
}

export function canPlaceBlock(world: World, player: Position, x: number, y: number, z: number): boolean {
  if (!world.containsCell(x, y, z) || world.getBlock(x, y, z) !== BlockId.Air && world.getBlock(x, y, z) !== BlockId.Water) return false
  const blockOverlapsPlayer =
    x < player.x + PLAYER_RADIUS && x + 1 > player.x - PLAYER_RADIUS &&
    y < player.y + PLAYER_HEIGHT && y + 1 > player.y &&
    z < player.z + PLAYER_RADIUS && z + 1 > player.z - PLAYER_RADIUS
  return !blockOverlapsPlayer
}

export function placeSelectedBlock(world: World, hotbar: Hotbar, player: Position, x: number, y: number, z: number): boolean {
  const stack = hotbar.selectedStack
  if (!stack || !canPlaceBlock(world, player, x, y, z)) return false
  if (stack.item === ItemId.Bed) return false
  const block = blockForItem(stack.item)
  const original = world.getBlock(x, y, z)
  if (block === null || !world.setBlock(x, y, z, block)) return false
  if (hotbar.consumeSelected() !== null) return true
  world.setBlock(x, y, z, original)
  return false
}

export function placeBed(world: World, hotbar: Hotbar, player: Position, x: number, y: number, z: number, facing: BedDirection): boolean {
  if (hotbar.selectedStack?.item !== ItemId.Bed) return false
  const foot = { x, y, z }
  const head = bedHeadCell(foot, facing)
  if (!canPlaceBlock(world, player, x, y, z) || !canPlaceBlock(world, player, head.x, head.y, head.z)) return false
  const hasSupport = (cell: typeof foot): boolean => {
    if (cell.y <= 0) return false
    const below = { x: cell.x, y: cell.y - 1, z: cell.z }
    const block = world.getBlock(below.x, below.y, below.z)
    return isSolid(block) && (!isBedBlock(block) || bedHeight(world, below) === 1)
  }
  if (!hasSupport(foot) || !hasSupport(head)) return false
  const [footBlock, headBlock] = bedParts(facing)
  const originalFoot = world.getBlock(x, y, z)
  const originalHead = world.getBlock(head.x, head.y, head.z)
  if (!world.setBlock(x, y, z, footBlock)) return false
  if (!world.setBlock(head.x, head.y, head.z, headBlock)) {
    world.setBlock(x, y, z, originalFoot)
    return false
  }
  if (hotbar.consumeSelected() !== null) return true
  world.setBlock(x, y, z, originalFoot)
  world.setBlock(head.x, head.y, head.z, originalHead)
  return false
}
