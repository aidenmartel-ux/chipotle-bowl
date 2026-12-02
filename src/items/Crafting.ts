import { ItemId } from './ItemRegistry'

export const enum RecipeId {
  Planks = 'planks',
  Sticks = 'sticks',
  Workbench = 'workbench',
  WoodenAxe = 'wooden-axe',
  WoodenPickaxe = 'wooden-pickaxe',
  WoodenSword = 'wooden-sword',
  WoodenShovel = 'wooden-shovel',
  WoodenHoe = 'wooden-hoe',
  StoneAxe = 'stone-axe',
  StonePickaxe = 'stone-pickaxe',
  StoneSword = 'stone-sword',
  StoneShovel = 'stone-shovel',
  StoneHoe = 'stone-hoe',
  Furnace = 'furnace',
  Lantern = 'lantern',
  Chest = 'chest',
  IronPickaxe = 'iron-pickaxe',
  IronAxe = 'iron-axe',
  IronShovel = 'iron-shovel',
  IronSword = 'iron-sword',
  IronBlock = 'iron-block',
  IronIngots = 'iron-ingots',
  StoneBricks = 'stone-bricks',
  Sandstone = 'sandstone',
  CharcoalBlock = 'charcoal-block',
  Charcoal = 'charcoal',
  CutSandstone = 'cut-sandstone',
  StoneTiles = 'stone-tiles',
  DarkPlanks = 'dark-planks',
  Bed = 'bed',
}

export type Recipe = {
  id: RecipeId
  name: string
  inputs: ReadonlyArray<{ item: ItemId; count: number }>
  output: { item: ItemId; count: number }
  grid: 2 | 3
  pattern: ReadonlyArray<ItemId | null>
}

export const RECIPES: readonly Recipe[] = [
  { id: RecipeId.Planks, name: 'Tablones', inputs: [{ item: ItemId.Log, count: 1 }], output: { item: ItemId.Planks, count: 4 }, grid: 2, pattern: [ItemId.Log, null, null, null] },
  { id: RecipeId.Sticks, name: 'Palos', inputs: [{ item: ItemId.Planks, count: 2 }], output: { item: ItemId.Stick, count: 4 }, grid: 2, pattern: [ItemId.Planks, null, ItemId.Planks, null] },
  { id: RecipeId.Workbench, name: 'Mesa de trabajo', inputs: [{ item: ItemId.Planks, count: 4 }], output: { item: ItemId.Workbench, count: 1 }, grid: 2, pattern: [ItemId.Planks, ItemId.Planks, ItemId.Planks, ItemId.Planks] },
  { id: RecipeId.WoodenAxe, name: 'Hacha de madera', inputs: [{ item: ItemId.Planks, count: 3 }, { item: ItemId.Stick, count: 2 }], output: { item: ItemId.WoodenAxe, count: 1 }, grid: 3, pattern: [ItemId.Planks, ItemId.Planks, null, ItemId.Planks, ItemId.Stick, null, null, ItemId.Stick, null] },
  { id: RecipeId.WoodenPickaxe, name: 'Pico de madera', inputs: [{ item: ItemId.Planks, count: 3 }, { item: ItemId.Stick, count: 2 }], output: { item: ItemId.WoodenPickaxe, count: 1 }, grid: 3, pattern: [ItemId.Planks, ItemId.Planks, ItemId.Planks, null, ItemId.Stick, null, null, ItemId.Stick, null] },
  { id: RecipeId.WoodenSword, name: 'Espada de madera', inputs: [{ item: ItemId.Planks, count: 2 }, { item: ItemId.Stick, count: 1 }], output: { item: ItemId.WoodenSword, count: 1 }, grid: 3, pattern: [null, ItemId.Planks, null, null, ItemId.Planks, null, null, ItemId.Stick, null] },
  { id: RecipeId.WoodenShovel, name: 'Pala de madera', inputs: [{ item: ItemId.Planks, count: 1 }, { item: ItemId.Stick, count: 2 }], output: { item: ItemId.WoodenShovel, count: 1 }, grid: 3, pattern: [null, ItemId.Planks, null, null, ItemId.Stick, null, null, ItemId.Stick, null] },
  { id: RecipeId.WoodenHoe, name: 'Azada de madera', inputs: [{ item: ItemId.Planks, count: 2 }, { item: ItemId.Stick, count: 2 }], output: { item: ItemId.WoodenHoe, count: 1 }, grid: 3, pattern: [ItemId.Planks, ItemId.Planks, null, null, ItemId.Stick, null, null, ItemId.Stick, null] },
  { id: RecipeId.StoneAxe, name: 'Hacha de piedra', inputs: [{ item: ItemId.Cobblestone, count: 3 }, { item: ItemId.Stick, count: 2 }], output: { item: ItemId.StoneAxe, count: 1 }, grid: 3, pattern: [ItemId.Cobblestone, ItemId.Cobblestone, null, ItemId.Cobblestone, ItemId.Stick, null, null, ItemId.Stick, null] },
  { id: RecipeId.StonePickaxe, name: 'Pico de piedra', inputs: [{ item: ItemId.Cobblestone, count: 3 }, { item: ItemId.Stick, count: 2 }], output: { item: ItemId.StonePickaxe, count: 1 }, grid: 3, pattern: [ItemId.Cobblestone, ItemId.Cobblestone, ItemId.Cobblestone, null, ItemId.Stick, null, null, ItemId.Stick, null] },
  { id: RecipeId.StoneSword, name: 'Espada de piedra', inputs: [{ item: ItemId.Cobblestone, count: 2 }, { item: ItemId.Stick, count: 1 }], output: { item: ItemId.StoneSword, count: 1 }, grid: 3, pattern: [null, ItemId.Cobblestone, null, null, ItemId.Cobblestone, null, null, ItemId.Stick, null] },
  { id: RecipeId.StoneShovel, name: 'Pala de piedra', inputs: [{ item: ItemId.Cobblestone, count: 1 }, { item: ItemId.Stick, count: 2 }], output: { item: ItemId.StoneShovel, count: 1 }, grid: 3, pattern: [null, ItemId.Cobblestone, null, null, ItemId.Stick, null, null, ItemId.Stick, null] },
  { id: RecipeId.StoneHoe, name: 'Azada de piedra', inputs: [{ item: ItemId.Cobblestone, count: 2 }, { item: ItemId.Stick, count: 2 }], output: { item: ItemId.StoneHoe, count: 1 }, grid: 3, pattern: [ItemId.Cobblestone, ItemId.Cobblestone, null, null, ItemId.Stick, null, null, ItemId.Stick, null] },
  { id: RecipeId.Furnace, name: 'Horno', inputs: [{ item: ItemId.Cobblestone, count: 8 }], output: { item: ItemId.Furnace, count: 1 }, grid: 3, pattern: [ItemId.Cobblestone, ItemId.Cobblestone, ItemId.Cobblestone, ItemId.Cobblestone, null, ItemId.Cobblestone, ItemId.Cobblestone, ItemId.Cobblestone, ItemId.Cobblestone] },
  { id: RecipeId.Lantern, name: 'Farol', inputs: [{ item: ItemId.Glass, count: 1 }, { item: ItemId.Stick, count: 1 }, { item: ItemId.SmoothStone, count: 1 }], output: { item: ItemId.Lantern, count: 1 }, grid: 2, pattern: [ItemId.Glass, ItemId.Stick, ItemId.SmoothStone, null] },
  { id: RecipeId.Chest, name: 'Cofre', inputs: [{ item: ItemId.Planks, count: 8 }], output: { item: ItemId.Chest, count: 1 }, grid: 3, pattern: [ItemId.Planks, ItemId.Planks, ItemId.Planks, ItemId.Planks, null, ItemId.Planks, ItemId.Planks, ItemId.Planks, ItemId.Planks] },
  { id: RecipeId.IronPickaxe, name: 'Pico de hierro', inputs: [{ item: ItemId.IronIngot, count: 3 }, { item: ItemId.Stick, count: 2 }], output: { item: ItemId.IronPickaxe, count: 1 }, grid: 3, pattern: [ItemId.IronIngot, ItemId.IronIngot, ItemId.IronIngot, null, ItemId.Stick, null, null, ItemId.Stick, null] },
  { id: RecipeId.IronAxe, name: 'Hacha de hierro', inputs: [{ item: ItemId.IronIngot, count: 3 }, { item: ItemId.Stick, count: 2 }], output: { item: ItemId.IronAxe, count: 1 }, grid: 3, pattern: [ItemId.IronIngot, ItemId.IronIngot, null, ItemId.IronIngot, ItemId.Stick, null, null, ItemId.Stick, null] },
  { id: RecipeId.IronShovel, name: 'Pala de hierro', inputs: [{ item: ItemId.IronIngot, count: 1 }, { item: ItemId.Stick, count: 2 }], output: { item: ItemId.IronShovel, count: 1 }, grid: 3, pattern: [null, ItemId.IronIngot, null, null, ItemId.Stick, null, null, ItemId.Stick, null] },
  { id: RecipeId.IronSword, name: 'Espada de hierro', inputs: [{ item: ItemId.IronIngot, count: 2 }, { item: ItemId.Stick, count: 1 }], output: { item: ItemId.IronSword, count: 1 }, grid: 3, pattern: [null, ItemId.IronIngot, null, null, ItemId.IronIngot, null, null, ItemId.Stick, null] },
  { id: RecipeId.IronBlock, name: 'Bloque de hierro', inputs: [{ item: ItemId.IronIngot, count: 9 }], output: { item: ItemId.IronBlock, count: 1 }, grid: 3, pattern: Array(9).fill(ItemId.IronIngot) },
  { id: RecipeId.IronIngots, name: 'Lingotes de hierro', inputs: [{ item: ItemId.IronBlock, count: 1 }], output: { item: ItemId.IronIngot, count: 9 }, grid: 2, pattern: [ItemId.IronBlock, null, null, null] },
  { id: RecipeId.StoneBricks, name: 'Ladrillos de piedra', inputs: [{ item: ItemId.SmoothStone, count: 4 }], output: { item: ItemId.StoneBricks, count: 4 }, grid: 2, pattern: Array(4).fill(ItemId.SmoothStone) },
  { id: RecipeId.Sandstone, name: 'Arenisca', inputs: [{ item: ItemId.Sand, count: 4 }], output: { item: ItemId.Sandstone, count: 4 }, grid: 2, pattern: Array(4).fill(ItemId.Sand) },
  { id: RecipeId.CharcoalBlock, name: 'Bloque de carbón vegetal', inputs: [{ item: ItemId.Charcoal, count: 9 }], output: { item: ItemId.CharcoalBlock, count: 1 }, grid: 3, pattern: Array(9).fill(ItemId.Charcoal) },
  { id: RecipeId.Charcoal, name: 'Carbón vegetal', inputs: [{ item: ItemId.CharcoalBlock, count: 1 }], output: { item: ItemId.Charcoal, count: 9 }, grid: 2, pattern: [ItemId.CharcoalBlock, null, null, null] },
  { id: RecipeId.CutSandstone, name: 'Arenisca labrada', inputs: [{ item: ItemId.Sandstone, count: 4 }], output: { item: ItemId.CutSandstone, count: 4 }, grid: 2, pattern: Array(4).fill(ItemId.Sandstone) },
  { id: RecipeId.StoneTiles, name: 'Baldosas de piedra', inputs: [{ item: ItemId.StoneBricks, count: 4 }], output: { item: ItemId.StoneTiles, count: 4 }, grid: 2, pattern: Array(4).fill(ItemId.StoneBricks) },
  { id: RecipeId.DarkPlanks, name: 'Tablones sombríos', inputs: [{ item: ItemId.DarkLog, count: 1 }], output: { item: ItemId.DarkPlanks, count: 4 }, grid: 2, pattern: [ItemId.DarkLog, null, null, null] },
  { id: RecipeId.Bed, name: 'Cama', inputs: [{ item: ItemId.Wool, count: 3 }, { item: ItemId.Planks, count: 3 }], output: { item: ItemId.Bed, count: 1 }, grid: 3, pattern: [ItemId.Wool, ItemId.Wool, ItemId.Wool, ItemId.Planks, ItemId.Planks, ItemId.Planks, null, null, null] },
]

export function recipeById(id: RecipeId): Recipe | undefined {
  return RECIPES.find(recipe => recipe.id === id)
}

export function canUseRecipe(recipe: Recipe, nearWorkbench: boolean): boolean {
  return recipe.grid === 2 || nearWorkbench
}
