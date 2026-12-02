import { describe, expect, it } from 'vitest'
import { Hotbar } from '../src/items/Hotbar'
import { ItemId, itemForBlock } from '../src/items/ItemRegistry'
import { RecipeId, canUseRecipe, recipeById } from '../src/items/Crafting'
import { BlockId } from '../src/world/blocks'
import { WorldClock, DAY_LENGTH_SECONDS } from '../src/world/WorldClock'
import { textureTile } from '../src/render/TextureAtlas'
import { matchesRecipeSearch } from '../src/items/RecipeSearch'
import { World } from '../src/world/World'
import { bedDirectionFromYaw, bedHeadCell, bedPartner, bedParts, bedTopTurns, removeBedBlocks, removeBlockAndUnsupportedBed } from '../src/world/BedBlocks'
import { placeBed, placeSelectedBlock } from '../src/player/BlockInteraction'
import { raycastBlocks } from '../src/player/BlockInteraction'
import { CharacterController } from '../src/physics/CharacterController'
import { meshChunk } from '../src/render/ChunkMesher'
import { bedHeight } from '../src/world/BedBlocks'

describe('wool bed and night rest', () => {
  it('requires a workbench, three wool and three planks, with exact transactions', () => {
    const recipe = recipeById(RecipeId.Bed)!
    expect(recipe.grid).toBe(3)
    expect(recipe.pattern).toEqual([ItemId.Wool, ItemId.Wool, ItemId.Wool, ItemId.Planks, ItemId.Planks, ItemId.Planks, null, null, null])
    expect(matchesRecipeSearch(recipe, 'bed')).toBe(true)
    const inventory = new Hotbar()
    inventory.add(ItemId.Wool, 3)
    inventory.add(ItemId.DarkPlanks, 3)
    expect(canUseRecipe(recipe, false)).toBe(false)
    expect(canUseRecipe(recipe, true)).toBe(true)
    expect(inventory.craft(recipe)).toBe(true)
    expect(inventory.count(ItemId.Wool)).toBe(0)
    expect(inventory.count(ItemId.DarkPlanks)).toBe(0)
    expect(inventory.count(ItemId.Bed)).toBe(1)
    expect(inventory.craft(recipe)).toBe(false)
    expect(itemForBlock(BlockId.Bed)).toBe(ItemId.Bed)
    expect(textureTile(BlockId.Bed, 1)).not.toBe(textureTile(BlockId.Bed, 0))
    expect(textureTile(BlockId.BedHeadNorth, 1)).not.toBe(textureTile(BlockId.Bed, 1))
  })

  it('sleeps only at night and reaches the next morning without rolling back time', () => {
    const day = new WorldClock(400)
    expect(day.sleepUntilMorning()).toBe(false)
    expect(day.seconds).toBe(400)
    const evening = new WorldClock(1100)
    expect(evening.sleepUntilMorning()).toBe(true)
    expect(evening.seconds).toBe(DAY_LENGTH_SECONDS + 400)
    expect(evening.lighting.night).toBe(false)
    expect(evening.sleepUntilMorning()).toBe(false)
    const afterMidnight = new WorldClock(DAY_LENGTH_SECONDS + 100)
    expect(afterMidnight.sleepUntilMorning()).toBe(true)
    expect(afterMidnight.seconds).toBe(2 * DAY_LENGTH_SECONDS + 400)
  })

  it('places two oriented cells across a chunk seam and mines them for one item', () => {
    const world = new World('bed-edge', 3)
    world.generateRegion(-2, 2, -2, 2)
    const inventory = new Hotbar()
    inventory.add(ItemId.Bed, 1)
    const player = { x: 0.5, y: 18, z: 0.5 }
    world.setBlock(15, 34, -16, BlockId.Stone)
    world.setBlock(16, 34, -16, BlockId.Stone)
    expect(placeSelectedBlock(world, inventory, player, 15, 35, -16)).toBe(false)
    expect(placeBed(world, inventory, player, 15, 35, -16, 'east')).toBe(true)
    expect(world.getBlock(15, 35, -16)).toBe(BlockId.BedFootEast)
    expect(world.getBlock(16, 35, -16)).toBe(BlockId.BedHeadEast)
    expect(itemForBlock(BlockId.BedHeadEast)).toBe(ItemId.Bed)
    expect(bedPartner(world, { x: 16, y: 35, z: -16 })).toEqual({ x: 15, y: 35, z: -16 })
    expect(inventory.count(ItemId.Bed)).toBe(0)
    expect(removeBedBlocks(world, { x: 16, y: 35, z: -16 })).toHaveLength(2)
    expect(world.getBlock(15, 35, -16)).toBe(BlockId.Air)
    expect(world.getBlock(16, 35, -16)).toBe(BlockId.Air)
    expect(bedDirectionFromYaw(0)).toBe('north')
    expect(bedDirectionFromYaw(-Math.PI / 2)).toBe('east')
  })

  it('rejects a blocked second cell without spending the bed and preserves old single-cell beds', () => {
    const world = new World('bed-blocked', 3)
    world.generateRegion(-1, 1, -1, 1)
    const inventory = new Hotbar()
    inventory.add(ItemId.Bed, 1)
    const player = { x: 0.5, y: 18, z: 0.5 }
    world.setBlock(5, 34, 5, BlockId.Stone)
    expect(placeBed(world, inventory, player, 5, 35, 5, 'east')).toBe(false)
    expect(inventory.count(ItemId.Bed)).toBe(1)
    world.setBlock(6, 34, 5, BlockId.Stone)
    world.setBlock(5, 34, 5, BlockId.Bed)
    world.setBlock(5, 34, 4, BlockId.BedHeadNorth)
    expect(placeBed(world, inventory, player, 5, 35, 5, 'east')).toBe(false)
    expect(inventory.count(ItemId.Bed)).toBe(1)
    world.setBlock(5, 34, 5, BlockId.Stone)
    world.setBlock(5, 34, 4, BlockId.Air)
    world.setBlock(6, 35, 5, BlockId.Stone)
    expect(placeBed(world, inventory, player, 5, 35, 5, 'east')).toBe(false)
    expect(world.getBlock(5, 35, 5)).toBe(BlockId.Air)
    expect(world.getBlock(6, 35, 5)).toBe(BlockId.Stone)
    expect(inventory.count(ItemId.Bed)).toBe(1)
    world.setBlock(5, 35, 5, BlockId.Bed)
    expect(bedPartner(world, { x: 5, y: 35, z: 5 })).toBeNull()
    expect(removeBedBlocks(world, { x: 5, y: 35, z: 5 })).toHaveLength(1)
    expect(world.getBlock(6, 35, 5)).toBe(BlockId.Stone)
  })

  it('releases a paired bed when either support is mined and preserves legacy beds', () => {
    const world = new World('bed-support-mining', 3)
    world.generateRegion(-1, 1, -1, 1)
    const inventory = new Hotbar()
    inventory.add(ItemId.Bed, 1)
    const player = { x: 0.5, y: 18, z: 0.5 }
    expect(world.setBlock(15, 34, -16, BlockId.Stone)).toBe(true)
    expect(world.setBlock(16, 34, -16, BlockId.Stone)).toBe(true)
    expect(placeBed(world, inventory, player, 15, 35, -16, 'east')).toBe(true)
    expect(removeBlockAndUnsupportedBed(world, { x: 16, y: 34, z: -16 }, BlockId.Air))
      .toEqual([{ x: 16, y: 35, z: -16 }, { x: 15, y: 35, z: -16 }])
    expect(world.getBlock(16, 34, -16)).toBe(BlockId.Air)
    expect(world.getBlock(15, 34, -16)).toBe(BlockId.Stone)
    expect(world.getBlock(15, 35, -16)).toBe(BlockId.Air)
    expect(world.getBlock(16, 35, -16)).toBe(BlockId.Air)
    expect(removeBlockAndUnsupportedBed(world, { x: 15, y: 34, z: -16 }, BlockId.Air)).toEqual([])
    expect(world.setBlock(8, 34, 8, BlockId.Stone)).toBe(true)
    expect(world.setBlock(8, 35, 8, BlockId.Bed)).toBe(true)
    expect(removeBlockAndUnsupportedBed(world, { x: 8, y: 34, z: 8 }, BlockId.Air)).toEqual([])
    expect(world.getBlock(8, 35, 8)).toBe(BlockId.Bed)
    expect(removeBlockAndUnsupportedBed(world, { x: 8, y: 34, z: 8 }, BlockId.Air)).toBeNull()
  })

  it('places and removes all four directions without leaving an orphaned half', () => {
    const world = new World('bed-directions', 3)
    world.generateRegion(-1, 1, -1, 1)
    const inventory = new Hotbar()
    inventory.add(ItemId.Bed, 4)
    const player = { x: 0.5, y: 18, z: 0.5 }
    const directions = [
      { facing: 'north' as const, yaw: 0, foot: { x: -5, y: 35, z: -5 } },
      { facing: 'east' as const, yaw: -Math.PI / 2, foot: { x: 5, y: 35, z: -5 } },
      { facing: 'south' as const, yaw: Math.PI, foot: { x: -5, y: 35, z: 5 } },
      { facing: 'west' as const, yaw: Math.PI / 2, foot: { x: 5, y: 35, z: 5 } },
    ]
    for (const { facing, yaw, foot } of directions) {
      const head = bedHeadCell(foot, facing)
      const [footBlock, headBlock] = bedParts(facing)
      world.setBlock(foot.x, foot.y - 1, foot.z, BlockId.Stone)
      world.setBlock(head.x, head.y - 1, head.z, BlockId.Stone)
      expect(bedDirectionFromYaw(yaw)).toBe(facing)
      expect(placeBed(world, inventory, player, foot.x, foot.y, foot.z, facing)).toBe(true)
      expect(world.getBlock(foot.x, foot.y, foot.z)).toBe(footBlock)
      expect(world.getBlock(head.x, head.y, head.z)).toBe(headBlock)
      expect(removeBedBlocks(world, head)).toHaveLength(2)
      expect(world.getBlock(foot.x, foot.y, foot.z)).toBe(BlockId.Air)
      expect(world.getBlock(head.x, head.y, head.z)).toBe(BlockId.Air)
    }
    expect(inventory.count(ItemId.Bed)).toBe(0)
  })

  it('renders, collides, and targets paired beds at half height while old beds stay full height', () => {
    const world = new World('low-bed', 3)
    const chunk = world.generateChunk(0, 0)
    chunk.blocks.fill(BlockId.Air)
    chunk.set(5, 4, 5, BlockId.Bed)
    chunk.set(5, 4, 4, BlockId.BedHeadNorth)
    chunk.set(8, 4, 8, BlockId.Bed)
    expect(bedHeight(world, { x: 5, y: 4, z: 5 })).toBe(0.5)
    expect(bedHeight(world, { x: 8, y: 4, z: 8 })).toBe(1)
    const geometry = meshChunk(world, chunk)
    const positions = geometry.getAttribute('position')
    const bedTops: number[] = [], legacyTops: number[] = []
    for (let i = 0; i < positions.count; i++) {
      const x = positions.getX(i), y = positions.getY(i), z = positions.getZ(i)
      if (x >= 5 && x <= 6 && z >= 4 && z <= 6) bedTops.push(y)
      if (x >= 8 && x <= 9 && z >= 8 && z <= 9) legacyTops.push(y)
    }
    expect(Math.max(...bedTops)).toBe(4.5)
    expect(Math.max(...legacyTops)).toBe(5)
    geometry.dispose()
    expect(() => new CharacterController(world, { x: 5.5, y: 4.5, z: 5.5 })).not.toThrow()
    expect(() => new CharacterController(world, { x: 8.5, y: 4.5, z: 8.5 })).toThrow()
    const player = new CharacterController(world, { x: 5.5, y: 6, z: 5.5 })
    for (let frame = 0; frame < 90; frame++) player.update({ forward: 0, strafe: 0, sprint: false, jump: false, yaw: 0 }, 1 / 60)
    expect(player.position.y).toBeCloseTo(4.5, 2)
    expect(player.grounded).toBe(true)
    expect(raycastBlocks(world, { x: 5.5, y: 4.75, z: 7.5 }, { x: 0, y: 0, z: -1 })).toBeNull()
    expect(raycastBlocks(world, { x: 5.5, y: 4.25, z: 7.5 }, { x: 0, y: 0, z: -1 }))
      .toMatchObject({ x: 5, y: 4, z: 5, normalZ: 1 })
    expect(raycastBlocks(world, { x: 5.5, y: 6, z: 5.5 }, { x: 0, y: -1, z: 0 }))
      .toMatchObject({ x: 5, y: 4, z: 5, normalY: 1, distance: 1.5 })
  })

  it('turns the mattress and pillow top tiles with all four bed directions', () => {
    const world = new World('bed-top-uv', 3)
    const chunk = world.generateChunk(0, 0)
    chunk.blocks.fill(BlockId.Air)
    const beds = [
      { facing: 'north' as const, foot: { x: 2, y: 4, z: 2 } },
      { facing: 'east' as const, foot: { x: 6, y: 4, z: 2 } },
      { facing: 'south' as const, foot: { x: 10, y: 4, z: 2 } },
      { facing: 'west' as const, foot: { x: 14, y: 4, z: 2 } },
    ]
    for (const { facing, foot } of beds) {
      const head = bedHeadCell(foot, facing)
      const [footBlock, headBlock] = bedParts(facing)
      chunk.set(foot.x, foot.y, foot.z, footBlock)
      chunk.set(head.x, head.y, head.z, headBlock)
      expect(bedTopTurns(footBlock)).toBe(beds.findIndex(bed => bed.facing === facing))
      expect(bedTopTurns(headBlock)).toBe(beds.findIndex(bed => bed.facing === facing))
    }
    const geometry = meshChunk(world, chunk)
    const positions = geometry.getAttribute('position')
    const normals = geometry.getAttribute('normal')
    const uvs = geometry.getAttribute('uv')
    const topUvs = (x: number, z: number): number[] => {
      const result: number[] = []
      for (let i = 0; i < positions.count; i += 4) {
        const centerX = (positions.getX(i) + positions.getX(i + 1) + positions.getX(i + 2) + positions.getX(i + 3)) / 4
        const centerZ = (positions.getZ(i) + positions.getZ(i + 1) + positions.getZ(i + 2) + positions.getZ(i + 3)) / 4
        if (normals.getY(i) === 1 && positions.getY(i) === 4.5 && centerX === x + 0.5 && centerZ === z + 0.5) {
          for (let vertex = i; vertex < i + 4; vertex++) result.push(uvs.getX(vertex), uvs.getY(vertex))
        }
      }
      return result
    }
    const rotate = (values: number[], turns: number): number[] => Array.from({ length: 4 }, (_, i) =>
      values.slice(((i + turns) % 4) * 2, ((i + turns) % 4) * 2 + 2)).flat()
    const northHead = bedHeadCell(beds[0].foot, 'north')
    const headBase = topUvs(northHead.x, northHead.z)
    const footBase = topUvs(beds[0].foot.x, beds[0].foot.z)
    expect(headBase).toHaveLength(8)
    expect(footBase).toHaveLength(8)
    for (let turn = 1; turn < beds.length; turn++) {
      const head = bedHeadCell(beds[turn].foot, beds[turn].facing)
      expect(topUvs(head.x, head.z)).toEqual(rotate(headBase, turn))
      expect(topUvs(beds[turn].foot.x, beds[turn].foot.z)).toEqual(rotate(footBase, turn))
    }
    geometry.dispose()
  })
})
