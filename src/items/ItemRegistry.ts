import { BlockId, type SolidBlock } from '../world/blocks'
import { isBedBlock } from '../world/BedBlocks'

export const enum ItemId {
  Grass = 1,
  Dirt = 2,
  Stone = 3,
  Sand = 4,
  Log = 5,
  Leaves = 6,
  Planks = 7,
  Stick = 8,
  WoodenAxe = 9,
  WoodenPickaxe = 10,
  WoodenSword = 11,
  WoodenShovel = 12,
  WoodenHoe = 13,
  Workbench = 14,
  Cobblestone = 15,
  StoneAxe = 16,
  StonePickaxe = 17,
  StoneSword = 18,
  StoneShovel = 19,
  StoneHoe = 20,
  Furnace = 21,
  SmoothStone = 22,
  Glass = 23,
  Lantern = 24,
  Chest = 25,
  IronOre = 26,
  IronIngot = 27,
  IronPickaxe = 28,
  IronAxe = 29,
  IronShovel = 30,
  IronBlock = 31,
  Charcoal = 32,
  StoneBricks = 33,
  Sandstone = 34,
  CharcoalBlock = 35,
  CutSandstone = 36,
  StoneTiles = 37,
  DarkLog = 38,
  DarkLeaves = 39,
  DarkPlanks = 40,
  Wool = 41,
  RawMutton = 42,
  CookedMutton = 43,
  RottenFlesh = 44,
  Bed = 45,
  RawChicken = 46,
  Feather = 47,
  RawBeef = 48,
  Leather = 49,
  IronSword = 50,
  BossEmblem = 51,
}

export type ItemDefinition = {
  name: string
  maxStack: number
  block: BlockId | null
  category: 'block' | 'material' | 'tool' | 'weapon'
}

export const ITEMS: Record<ItemId, ItemDefinition> = {
  [ItemId.Grass]: { name: 'Césped', maxStack: 64, block: BlockId.Grass, category: 'block' },
  [ItemId.Dirt]: { name: 'Tierra', maxStack: 64, block: BlockId.Dirt, category: 'block' },
  [ItemId.Stone]: { name: 'Piedra', maxStack: 64, block: BlockId.Stone, category: 'block' },
  [ItemId.Sand]: { name: 'Arena ocre', maxStack: 64, block: BlockId.Sand, category: 'block' },
  [ItemId.Log]: { name: 'Tronco', maxStack: 64, block: BlockId.Log, category: 'block' },
  [ItemId.Leaves]: { name: 'Hojas', maxStack: 64, block: BlockId.Leaves, category: 'block' },
  [ItemId.Planks]: { name: 'Tablones', maxStack: 64, block: BlockId.Planks, category: 'block' },
  [ItemId.Stick]: { name: 'Palo', maxStack: 64, block: null, category: 'material' },
  [ItemId.WoodenAxe]: { name: 'Hacha de madera', maxStack: 1, block: null, category: 'tool' },
  [ItemId.WoodenPickaxe]: { name: 'Pico de madera', maxStack: 1, block: null, category: 'tool' },
  [ItemId.WoodenSword]: { name: 'Espada de madera', maxStack: 1, block: null, category: 'weapon' },
  [ItemId.WoodenShovel]: { name: 'Pala de madera', maxStack: 1, block: null, category: 'tool' },
  [ItemId.WoodenHoe]: { name: 'Azada de madera', maxStack: 1, block: null, category: 'tool' },
  [ItemId.Workbench]: { name: 'Mesa de trabajo', maxStack: 64, block: BlockId.Workbench, category: 'block' },
  [ItemId.Cobblestone]: { name: 'Adoquín', maxStack: 64, block: BlockId.Cobblestone, category: 'block' },
  [ItemId.StoneAxe]: { name: 'Hacha de piedra', maxStack: 1, block: null, category: 'tool' },
  [ItemId.StonePickaxe]: { name: 'Pico de piedra', maxStack: 1, block: null, category: 'tool' },
  [ItemId.StoneSword]: { name: 'Espada de piedra', maxStack: 1, block: null, category: 'weapon' },
  [ItemId.StoneShovel]: { name: 'Pala de piedra', maxStack: 1, block: null, category: 'tool' },
  [ItemId.StoneHoe]: { name: 'Azada de piedra', maxStack: 1, block: null, category: 'tool' },
  [ItemId.Furnace]: { name: 'Horno', maxStack: 64, block: BlockId.Furnace, category: 'block' },
  [ItemId.SmoothStone]: { name: 'Piedra lisa', maxStack: 64, block: BlockId.SmoothStone, category: 'block' },
  [ItemId.Glass]: { name: 'Vidrio', maxStack: 64, block: BlockId.Glass, category: 'block' },
  [ItemId.Lantern]: { name: 'Farol', maxStack: 64, block: BlockId.Lantern, category: 'block' },
  [ItemId.Chest]: { name: 'Cofre', maxStack: 64, block: BlockId.Chest, category: 'block' },
  [ItemId.IronOre]: { name: 'Mineral de hierro', maxStack: 64, block: BlockId.IronOre, category: 'block' },
  [ItemId.IronIngot]: { name: 'Lingote de hierro', maxStack: 64, block: null, category: 'material' },
  [ItemId.IronPickaxe]: { name: 'Pico de hierro', maxStack: 1, block: null, category: 'tool' },
  [ItemId.IronAxe]: { name: 'Hacha de hierro', maxStack: 1, block: null, category: 'tool' },
  [ItemId.IronShovel]: { name: 'Pala de hierro', maxStack: 1, block: null, category: 'tool' },
  [ItemId.IronBlock]: { name: 'Bloque de hierro', maxStack: 64, block: BlockId.IronBlock, category: 'block' },
  [ItemId.Charcoal]: { name: 'Carbón vegetal', maxStack: 64, block: null, category: 'material' },
  [ItemId.StoneBricks]: { name: 'Ladrillos de piedra', maxStack: 64, block: BlockId.StoneBricks, category: 'block' },
  [ItemId.Sandstone]: { name: 'Arenisca', maxStack: 64, block: BlockId.Sandstone, category: 'block' },
  [ItemId.CharcoalBlock]: { name: 'Bloque de carbón vegetal', maxStack: 64, block: BlockId.CharcoalBlock, category: 'block' },
  [ItemId.CutSandstone]: { name: 'Arenisca labrada', maxStack: 64, block: BlockId.CutSandstone, category: 'block' },
  [ItemId.StoneTiles]: { name: 'Baldosas de piedra', maxStack: 64, block: BlockId.StoneTiles, category: 'block' },
  [ItemId.DarkLog]: { name: 'Tronco sombrío', maxStack: 64, block: BlockId.DarkLog, category: 'block' },
  [ItemId.DarkLeaves]: { name: 'Hojas sombrías', maxStack: 64, block: BlockId.DarkLeaves, category: 'block' },
  [ItemId.DarkPlanks]: { name: 'Tablones sombríos', maxStack: 64, block: BlockId.DarkPlanks, category: 'block' },
  [ItemId.Wool]: { name: 'Lana', maxStack: 64, block: null, category: 'material' },
  [ItemId.RawMutton]: { name: 'Cordero crudo', maxStack: 64, block: null, category: 'material' },
  [ItemId.CookedMutton]: { name: 'Cordero cocido', maxStack: 64, block: null, category: 'material' },
  [ItemId.RottenFlesh]: { name: 'Carne podrida', maxStack: 64, block: null, category: 'material' },
  [ItemId.Bed]: { name: 'Cama', maxStack: 64, block: BlockId.Bed, category: 'block' },
  [ItemId.RawChicken]: { name: 'Pollo crudo', maxStack: 64, block: null, category: 'material' },
  [ItemId.Feather]: { name: 'Pluma', maxStack: 64, block: null, category: 'material' },
  [ItemId.RawBeef]: { name: 'Res cruda', maxStack: 64, block: null, category: 'material' },
  [ItemId.Leather]: { name: 'Cuero', maxStack: 64, block: null, category: 'material' },
  [ItemId.IronSword]: { name: 'Espada de hierro', maxStack: 1, block: null, category: 'weapon' },
  [ItemId.BossEmblem]: { name: 'Medallón del vigilante', maxStack: 1, block: null, category: 'material' },
}

export function itemForBlock(block: SolidBlock): ItemId {
  if (block === BlockId.Workbench) return ItemId.Workbench
  if (block === BlockId.Cobblestone) return ItemId.Cobblestone
  if (block === BlockId.Furnace) return ItemId.Furnace
  if (block === BlockId.SmoothStone) return ItemId.SmoothStone
  if (block === BlockId.Glass) return ItemId.Glass
  if (block === BlockId.Lantern) return ItemId.Lantern
  if (block === BlockId.Chest) return ItemId.Chest
  if (block === BlockId.IronOre) return ItemId.IronOre
  if (block === BlockId.IronBlock) return ItemId.IronBlock
  if (block === BlockId.StoneBricks) return ItemId.StoneBricks
  if (block === BlockId.Sandstone) return ItemId.Sandstone
  if (block === BlockId.CharcoalBlock) return ItemId.CharcoalBlock
  if (block === BlockId.CutSandstone) return ItemId.CutSandstone
  if (block === BlockId.StoneTiles) return ItemId.StoneTiles
  if (block === BlockId.DarkLog) return ItemId.DarkLog
  if (block === BlockId.DarkLeaves) return ItemId.DarkLeaves
  if (block === BlockId.DarkPlanks) return ItemId.DarkPlanks
  if (isBedBlock(block)) return ItemId.Bed
  return block as number as ItemId
}

export function blockForItem(item: ItemId): BlockId | null {
  return ITEMS[item].block
}
