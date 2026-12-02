import { isSolid } from '../world/blocks'
import { type Position } from '../physics/CharacterController'
import { type SolidBlock } from '../world/blocks'
import { World } from '../world/World'
import { chunkCoordinate } from '../world/coordinates'

const DROP_RADIUS = 0.14
export const DROP_LIFETIME_SECONDS = 120

export class DroppedBlock {
  readonly position: Position
  velocityY = 0
  age = 0

  constructor(readonly block: SolidBlock, x: number, y: number, z: number) {
    this.position = { x: x + 0.5, y: y + 0.5, z: z + 0.5 }
  }

  update(world: World, dt: number): void {
    if (dt <= 0 || dt > 0.1 || !this.hasLoadedTerrain(world)) return
    this.age += dt
    this.velocityY = Math.max(-18, this.velocityY - 18 * dt)
    const nextY = this.position.y + this.velocityY * dt
    const cellBelow = Math.floor(nextY - DROP_RADIUS)
    const blockBelow = world.getBlock(Math.floor(this.position.x), cellBelow, Math.floor(this.position.z))
    if (this.velocityY < 0 && isSolid(blockBelow)) {
      this.position.y = cellBelow + 1 + DROP_RADIUS
      this.velocityY = 0
    } else {
      this.position.y = nextY
    }
  }

  hasLoadedTerrain(world: World): boolean {
    return world.getChunk(chunkCoordinate(this.position.x), chunkCoordinate(this.position.z)) !== undefined
  }

  get expired(): boolean {
    return this.age >= DROP_LIFETIME_SECONDS
  }

  nearPlayer(player: Position): boolean {
    return Math.hypot(this.position.x - player.x, this.position.z - player.z) < 1.25 &&
      this.position.y > player.y - 1.1 && this.position.y < player.y + 2.1
  }
}
