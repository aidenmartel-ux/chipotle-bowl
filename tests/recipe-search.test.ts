import { describe, expect, it } from 'vitest'
import { RECIPES, RecipeId, recipeById } from '../src/items/Crafting'
import { ITEMS } from '../src/items/ItemRegistry'
import { ENGLISH_ITEM_NAMES, matchesRecipeSearch, matchesSmeltSearch } from '../src/items/RecipeSearch'
import { SMELT_RECIPES, SmeltRecipeId, smeltRecipeById } from '../src/items/Smelting'

describe('bilingual recipe search', () => {
  it('has a nonempty English search name for every current item without changing Spanish display names', () => {
    for (const id of Object.keys(ITEMS).map(Number)) {
      expect(ENGLISH_ITEM_NAMES[id as keyof typeof ENGLISH_ITEM_NAMES]?.trim()).toBeTruthy()
    }
    expect(ITEMS[14].name).toBe('Mesa de trabajo')
  })

  it('finds crafting products using English, Spanish, accents, and recipe-specific aliases', () => {
    expect(matchesRecipeSearch(recipeById(RecipeId.Workbench)!, 'crafting table')).toBe(true)
    expect(matchesRecipeSearch(recipeById(RecipeId.Workbench)!, 'mesa de trabajo')).toBe(true)
    expect(matchesRecipeSearch(recipeById(RecipeId.StonePickaxe)!, 'stone pickaxe')).toBe(true)
    expect(matchesRecipeSearch(recipeById(RecipeId.DarkPlanks)!, 'dark oak planks')).toBe(true)
    expect(matchesRecipeSearch(recipeById(RecipeId.CharcoalBlock)!, 'carbon vegetal')).toBe(true)
    expect(matchesRecipeSearch(recipeById(RecipeId.Workbench)!, 'iron axe')).toBe(false)
    for (const recipe of RECIPES) expect(matchesRecipeSearch(recipe, '')).toBe(true)
  })

  it('finds smelting products in either language, including dark-wood variants', () => {
    expect(matchesSmeltSearch(smeltRecipeById(SmeltRecipeId.Glass)!, 'glass')).toBe(true)
    expect(matchesSmeltSearch(smeltRecipeById(SmeltRecipeId.Charcoal)!, 'carbón vegetal')).toBe(true)
    expect(matchesSmeltSearch(smeltRecipeById(SmeltRecipeId.DarkCharcoal)!, 'dark oak charcoal')).toBe(true)
    expect(matchesSmeltSearch(smeltRecipeById(SmeltRecipeId.Glass)!, 'crafting table')).toBe(false)
    for (const recipe of SMELT_RECIPES) expect(matchesSmeltSearch(recipe, ' ')).toBe(true)
  })
})
