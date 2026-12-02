import { BlockId, type SolidBlock } from '../world/blocks'
import { isBedBlock } from '../world/BedBlocks'
import { ItemId } from './ItemRegistry'

export const WOODEN_TOOL_DURABILITY = 60
export const STONE_TOOL_DURABILITY = 132
export const IRON_TOOL_DURABILITY = 250

function isIronTool(item: ItemId): boolean {
  return item === ItemId.IronPickaxe || item === ItemId.IronAxe || item === ItemId.IronShovel || item === ItemId.IronSword
}

export function maxToolDurability(item: ItemId): number | null {
  if (item >= ItemId.WoodenAxe && item <= ItemId.WoodenHoe) return WOODEN_TOOL_DURABILITY
  if (item >= ItemId.StoneAxe && item <= ItemId.StoneHoe) return STONE_TOOL_DURABILITY
  if (isIronTool(item)) return IRON_TOOL_DURABILITY
  return null
}

export function isDurableTool(item: ItemId): boolean {
  return maxToolDurability(item) !== null
}

export function effectiveTool(block: BlockId): ItemId | null {
  if (isBedBlock(block)) return ItemId.WoodenAxe
  switch (block) {
    case BlockId.Log:
    case BlockId.DarkLog:
    case BlockId.Planks:
    case BlockId.DarkPlanks:
    case BlockId.Workbench:
    case BlockId.Chest:
    case BlockId.Bed:
      return ItemId.WoodenAxe
    case BlockId.Stone:
    case BlockId.Cobblestone:
    case BlockId.Furnace:
    case BlockId.SmoothStone:
    case BlockId.StoneBricks:
    case BlockId.Sandstone:
    case BlockId.CharcoalBlock:
    case BlockId.CutSandstone:
    case BlockId.StoneTiles:
      return ItemId.WoodenPickaxe
    case BlockId.IronOre:
      return ItemId.StonePickaxe
    case BlockId.IronBlock:
      return ItemId.IronPickaxe
    case BlockId.Grass:
    case BlockId.Dirt:
    case BlockId.Sand:
      return ItemId.WoodenShovel
    case BlockId.Leaves:
    case BlockId.DarkLeaves:
      return ItemId.WoodenSword
    default:
      return null
  }
}

export function isEffectiveTool(block: BlockId, heldItem: ItemId | null): boolean {
  const wooden = effectiveTool(block)
  if (wooden === null || heldItem === null) return false
  if (heldItem === wooden) return true
  switch (wooden) {
    case ItemId.WoodenAxe: return heldItem === ItemId.StoneAxe || heldItem === ItemId.IronAxe
    case ItemId.WoodenPickaxe: return heldItem === ItemId.StonePickaxe || heldItem === ItemId.IronPickaxe
    case ItemId.StonePickaxe: return heldItem === ItemId.IronPickaxe
    case ItemId.WoodenSword: return heldItem === ItemId.StoneSword || heldItem === ItemId.IronSword
    case ItemId.WoodenShovel: return heldItem === ItemId.StoneShovel || heldItem === ItemId.IronShovel
    default: return false
  }
}

export function minedDropBlock(block: BlockId, heldItem: ItemId | null): SolidBlock | null {
  if (block === BlockId.Air || block === BlockId.Water) return null
  if (isBedBlock(block)) return BlockId.Bed
  if (block === BlockId.Stone || block === BlockId.Cobblestone) {
    return isEffectiveTool(block, heldItem) ? BlockId.Cobblestone : null
  }
  if (block === BlockId.Furnace || block === BlockId.SmoothStone || block === BlockId.StoneBricks || block === BlockId.Sandstone || block === BlockId.CharcoalBlock || block === BlockId.CutSandstone || block === BlockId.StoneTiles) {
    return isEffectiveTool(block, heldItem) ? block : null
  }
  if (block === BlockId.IronOre || block === BlockId.IronBlock) return isEffectiveTool(block, heldItem) ? block : null
  return block as SolidBlock
}

export function miningSeconds(block: BlockId, heldItem: ItemId | null): number {
  if (block === BlockId.Air) return 0
  if (isBedBlock(block)) return isEffectiveTool(block, heldItem) ? 0.9 / (heldItem !== null && isIronTool(heldItem) ? 5 : heldItem !== null && heldItem >= ItemId.StoneAxe ? 4 : 3) : 0.9
  const handTime = block === BlockId.IronBlock ? 3 : block === BlockId.IronOre ? 2.2 : block === BlockId.Stone || block === BlockId.Cobblestone || block === BlockId.Furnace || block === BlockId.SmoothStone || block === BlockId.StoneBricks || block === BlockId.Sandstone || block === BlockId.CharcoalBlock || block === BlockId.CutSandstone || block === BlockId.StoneTiles ? 1.7 : block === BlockId.Log || block === BlockId.DarkLog || block === BlockId.Workbench || block === BlockId.Chest || block === BlockId.Bed ? 0.9 : block === BlockId.Glass ? 0.35 : 0.55
  if (!isEffectiveTool(block, heldItem)) return handTime
  return handTime / (heldItem !== null && isIronTool(heldItem) ? 5 : heldItem !== null && heldItem >= ItemId.StoneAxe ? 4 : 3)
}
