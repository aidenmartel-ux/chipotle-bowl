import { ItemId } from './ItemRegistry'

export const enum SmeltRecipeId {
  SmoothStone = 'smooth-stone',
  Glass = 'glass',
  IronIngot = 'iron-ingot',
  Charcoal = 'charcoal',
  DarkCharcoal = 'dark-charcoal',
  CookedMutton = 'cooked-mutton',
}

export type SmeltRecipe = {
  id: SmeltRecipeId
  name: string
  input: ItemId
  output: ItemId
  outputCount: number
}

export const SMELT_RECIPES: readonly SmeltRecipe[] = [
  { id: SmeltRecipeId.SmoothStone, name: 'Piedra lisa', input: ItemId.Cobblestone, output: ItemId.SmoothStone, outputCount: 1 },
  { id: SmeltRecipeId.Glass, name: 'Vidrio', input: ItemId.Sand, output: ItemId.Glass, outputCount: 1 },
  { id: SmeltRecipeId.IronIngot, name: 'Lingote de hierro', input: ItemId.IronOre, output: ItemId.IronIngot, outputCount: 1 },
  { id: SmeltRecipeId.Charcoal, name: 'Carbón vegetal', input: ItemId.Log, output: ItemId.Charcoal, outputCount: 8 },
  { id: SmeltRecipeId.DarkCharcoal, name: 'Carbón vegetal sombrío', input: ItemId.DarkLog, output: ItemId.Charcoal, outputCount: 8 },
  { id: SmeltRecipeId.CookedMutton, name: 'Cordero cocido', input: ItemId.RawMutton, output: ItemId.CookedMutton, outputCount: 1 },
]

export const FURNACE_FUELS: readonly ItemId[] = [ItemId.Charcoal, ItemId.Planks, ItemId.DarkPlanks, ItemId.Log, ItemId.DarkLog]

export function smeltRecipeById(id: SmeltRecipeId): SmeltRecipe | undefined {
  return SMELT_RECIPES.find(recipe => recipe.id === id)
}
