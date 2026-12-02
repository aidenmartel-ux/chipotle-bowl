import { ITEMS, ItemId } from './ItemRegistry'
import type { Recipe } from './Crafting'
import { RecipeId } from './Crafting'
import type { SmeltRecipe } from './Smelting'
import { SmeltRecipeId } from './Smelting'

/** Search-only aliases. Visible item, recipe, and tooltip names stay Spanish. */
export const ENGLISH_ITEM_NAMES: Record<ItemId, string> = {
  [ItemId.Grass]: 'grass block',
  [ItemId.Dirt]: 'dirt',
  [ItemId.Stone]: 'stone',
  [ItemId.Sand]: 'sand',
  [ItemId.Log]: 'oak log wood',
  [ItemId.Leaves]: 'oak leaves',
  [ItemId.Planks]: 'oak planks wood planks',
  [ItemId.Stick]: 'stick sticks',
  [ItemId.WoodenAxe]: 'wooden axe',
  [ItemId.WoodenPickaxe]: 'wooden pickaxe',
  [ItemId.WoodenSword]: 'wooden sword',
  [ItemId.WoodenShovel]: 'wooden shovel',
  [ItemId.WoodenHoe]: 'wooden hoe',
  [ItemId.Workbench]: 'crafting table workbench',
  [ItemId.Cobblestone]: 'cobblestone',
  [ItemId.StoneAxe]: 'stone axe',
  [ItemId.StonePickaxe]: 'stone pickaxe',
  [ItemId.StoneSword]: 'stone sword',
  [ItemId.IronSword]: 'iron sword',
  [ItemId.BossEmblem]: 'watcher medallion',
  [ItemId.StoneShovel]: 'stone shovel',
  [ItemId.StoneHoe]: 'stone hoe',
  [ItemId.Furnace]: 'furnace',
  [ItemId.SmoothStone]: 'smooth stone',
  [ItemId.Glass]: 'glass',
  [ItemId.Lantern]: 'lantern',
  [ItemId.Chest]: 'chest',
  [ItemId.IronOre]: 'iron ore',
  [ItemId.IronIngot]: 'iron ingot ingots',
  [ItemId.IronPickaxe]: 'iron pickaxe',
  [ItemId.IronAxe]: 'iron axe',
  [ItemId.IronShovel]: 'iron shovel',
  [ItemId.IronBlock]: 'iron block block of iron',
  [ItemId.Charcoal]: 'charcoal',
  [ItemId.StoneBricks]: 'stone bricks',
  [ItemId.Sandstone]: 'sandstone',
  [ItemId.CharcoalBlock]: 'charcoal block block of charcoal',
  [ItemId.CutSandstone]: 'cut sandstone',
  [ItemId.StoneTiles]: 'stone tiles',
  [ItemId.DarkLog]: 'dark oak log dark wood',
  [ItemId.DarkLeaves]: 'dark oak leaves',
  [ItemId.DarkPlanks]: 'dark oak planks dark wood planks',
  [ItemId.Wool]: 'wool',
  [ItemId.RawMutton]: 'raw mutton',
  [ItemId.CookedMutton]: 'cooked mutton',
  [ItemId.RottenFlesh]: 'rotten flesh',
  [ItemId.Bed]: 'bed sleeping',
  [ItemId.RawChicken]: 'raw chicken chicken meat',
  [ItemId.Feather]: 'feather',
  [ItemId.RawBeef]: 'raw beef beef meat',
  [ItemId.Leather]: 'leather hide',
}

const RECIPE_ALIASES: Partial<Record<RecipeId, string>> = {
  [RecipeId.DarkPlanks]: 'dark oak planks dark wood planks',
}
const SMELT_ALIASES: Partial<Record<SmeltRecipeId, string>> = {
  [SmeltRecipeId.DarkCharcoal]: 'dark oak charcoal',
}

function normalize(value: string): string {
  return value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase()
}

function matches(name: string, output: ItemId, extra: string, search: string): boolean {
  const query = normalize(search.trim())
  return !query || normalize(`${name} ${ITEMS[output].name} ${ENGLISH_ITEM_NAMES[output]} ${extra}`).includes(query)
}

export function matchesRecipeSearch(recipe: Recipe, search: string): boolean {
  return matches(recipe.name, recipe.output.item, RECIPE_ALIASES[recipe.id] ?? '', search)
}

export function matchesSmeltSearch(recipe: SmeltRecipe, search: string): boolean {
  return matches(recipe.name, recipe.output, SMELT_ALIASES[recipe.id] ?? '', search)
}
