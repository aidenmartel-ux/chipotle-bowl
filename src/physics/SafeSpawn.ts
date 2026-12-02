import { BlockId, isSolid } from '../world/blocks'
import { WORLD_HEIGHT } from '../world/coordinates'
import { World } from '../world/World'
import type { Position } from './CharacterController'

/** Finds a supported, unoccupied two-block column near the original spawn without editing the world. */
export function findSafeSpawn(world: World, maxRadius = 24): Position | null {
  for (let radius = 0; radius <= maxRadius; radius++) {
    for (let z = -radius; z <= radius; z++) {
      for (let x = -radius; x <= radius; x++) {
        if (Math.max(Math.abs(x), Math.abs(z)) !== radius) continue
        for (let y = world.surfaceHeight(x, z) + 1; y <= WORLD_HEIGHT - 2; y++) {
          if (!world.containsCell(x, y, z) || !world.containsCell(x, y + 1, z)) continue
          if (isSolid(world.getBlock(x, y - 1, z)) &&
            world.getBlock(x, y, z) === BlockId.Air && world.getBlock(x, y + 1, z) === BlockId.Air) {
            return { x: x + 0.5, y, z: z + 0.5 }
          }
        }
      }
    }
  }
  return null
}
