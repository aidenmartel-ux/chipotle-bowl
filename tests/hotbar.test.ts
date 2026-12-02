import { describe, expect, it } from 'vitest'
import { BlockId } from '../src/world/blocks'
import { HOTBAR_SIZE, Hotbar, INVENTORY_SIZE, MAX_STACK, TOTAL_SLOTS } from '../src/items/Hotbar'
import { DROP_LIFETIME_SECONDS, DroppedBlock } from '../src/entities/DroppedBlock'
import { World } from '../src/world/World'
import { placeSelectedBlock } from '../src/player/BlockInteraction'
import { ItemId, itemForBlock } from '../src/items/ItemRegistry'
import { RECIPES, RecipeId, canUseRecipe, recipeById } from '../src/items/Crafting'
import { effectiveTool, isEffectiveTool, minedDropBlock, miningSeconds, STONE_TOOL_DURABILITY, WOODEN_TOOL_DURABILITY } from '../src/items/ToolRules'
import { SMELT_RECIPES, SmeltRecipeId, smeltRecipeById } from '../src/items/Smelting'

describe('eight-slot hotbar', () => {
  it('stacks collected blocks, selects all eight slots, and consumes only the selected stack', () => {
    const hotbar = new Hotbar()
    expect(hotbar.view.slots).toHaveLength(8)
    expect(hotbar.add(ItemId.Dirt, MAX_STACK + 1)).toBe(0)
    expect(hotbar.view.slots[0]).toEqual({ item: ItemId.Dirt, count: MAX_STACK })
    expect(hotbar.view.slots[1]).toEqual({ item: ItemId.Dirt, count: 1 })
    expect(hotbar.select(7)).toBe(true)
    expect(hotbar.view.selected).toBe(7)
    hotbar.moveSelection(1)
    expect(hotbar.view.selected).toBe(0)
    hotbar.moveSelection(-1)
    expect(hotbar.view.selected).toBe(7)
    expect(hotbar.consumeSelected()).toBeNull()
    hotbar.select(1)
    expect(hotbar.consumeSelected()).toBe(ItemId.Dirt)
    expect(hotbar.view.slots[1]).toBeNull()
    expect(hotbar.select(HOTBAR_SIZE)).toBe(false)
  })

  it('fills inventory storage after the hotbar and leaves excess items in the world', () => {
    const hotbar = new Hotbar()
    expect(hotbar.view.inventory).toHaveLength(INVENTORY_SIZE)
    expect(hotbar.add(ItemId.Stone, TOTAL_SLOTS * MAX_STACK)).toBe(0)
    expect(hotbar.add(ItemId.Stone, 2)).toBe(2)
    expect(hotbar.view.slots.every(stack => stack?.count === MAX_STACK)).toBe(true)
    expect(hotbar.view.inventory.every(stack => stack?.count === MAX_STACK)).toBe(true)
  })

  it('merges, splits, places one, and swaps stacks without duplication', () => {
    const hotbar = new Hotbar()
    hotbar.add(ItemId.Dirt, 65)
    expect(hotbar.clickSlot(0, 'left')).toBe(true)
    expect(hotbar.view.cursor).toEqual({ item: ItemId.Dirt, count: 64 })
    expect(hotbar.clickSlot(1, 'left')).toBe(true)
    expect(hotbar.view.slots[1]).toEqual({ item: ItemId.Dirt, count: 64 })
    expect(hotbar.view.cursor).toEqual({ item: ItemId.Dirt, count: 1 })
    expect(hotbar.clickSlot(HOTBAR_SIZE, 'left')).toBe(true)
    expect(hotbar.view.inventory[0]).toEqual({ item: ItemId.Dirt, count: 1 })
    expect(hotbar.view.cursor).toBeNull()

    hotbar.add(ItemId.Stone, 5)
    expect(hotbar.clickSlot(0, 'right')).toBe(true)
    expect(hotbar.view.cursor).toEqual({ item: ItemId.Stone, count: 3 })
    expect(hotbar.view.slots[0]).toEqual({ item: ItemId.Stone, count: 2 })
    expect(hotbar.clickSlot(2, 'right')).toBe(true)
    expect(hotbar.view.slots[2]).toEqual({ item: ItemId.Stone, count: 1 })
    expect(hotbar.view.cursor).toEqual({ item: ItemId.Stone, count: 2 })
    expect(hotbar.clickSlot(HOTBAR_SIZE, 'left')).toBe(true)
    expect(hotbar.view.cursor).toEqual({ item: ItemId.Dirt, count: 1 })
    expect(hotbar.view.inventory[0]).toEqual({ item: ItemId.Stone, count: 2 })
  })

  it('rejects invalid inventory transactions without changing state', () => {
    const hotbar = new Hotbar()
    const before = hotbar.view
    expect(hotbar.clickSlot(-1, 'left')).toBe(false)
    expect(hotbar.clickSlot(TOTAL_SLOTS, 'right')).toBe(false)
    expect(hotbar.clickSlot(0, 'left')).toBe(false)
    expect(hotbar.view).toEqual(before)
  })

  it('keeps a source marker while holding and safely returns held items when closing', () => {
    const hotbar = new Hotbar()
    hotbar.add(ItemId.Grass, 7)
    hotbar.clickSlot(0, 'right')
    expect(hotbar.view.cursorSource).toBe(0)
    expect(hotbar.view.cursor).toEqual({ item: ItemId.Grass, count: 4 })
    expect(hotbar.view.slots[0]).toEqual({ item: ItemId.Grass, count: 3 })
    hotbar.stowCursor()
    expect(hotbar.view.cursor).toBeNull()
    expect(hotbar.view.cursorSource).toBeNull()
    expect(hotbar.view.slots[0]).toEqual({ item: ItemId.Grass, count: 7 })
  })

  it('stows a swapped cursor stack without loss even when every inventory slot is occupied', () => {
    const hotbar = new Hotbar()
    hotbar.add(ItemId.Dirt, MAX_STACK)
    hotbar.add(ItemId.Stone, (TOTAL_SLOTS - 1) * MAX_STACK)
    hotbar.clickSlot(0, 'left')
    hotbar.clickSlot(1, 'left')
    expect(hotbar.view.cursor).toEqual({ item: ItemId.Stone, count: MAX_STACK })
    hotbar.stowCursor()
    expect(hotbar.view.cursor).toBeNull()
    expect(hotbar.count(ItemId.Dirt)).toBe(MAX_STACK)
    expect(hotbar.count(ItemId.Stone)).toBe((TOTAL_SLOTS - 1) * MAX_STACK)
  })

  it('crafts wood progression and all five tools transactionally', () => {
    const hotbar = new Hotbar()
    hotbar.add(ItemId.Log, 8)
    const craft = (id: RecipeId): void => expect(hotbar.craft(recipeById(id)!)).toBe(true)
    for (let i = 0; i < 6; i++) craft(RecipeId.Planks)
    for (let i = 0; i < 3; i++) craft(RecipeId.Sticks)
    craft(RecipeId.Workbench)
    craft(RecipeId.WoodenAxe)
    craft(RecipeId.WoodenPickaxe)
    craft(RecipeId.WoodenSword)
    craft(RecipeId.WoodenShovel)
    craft(RecipeId.WoodenHoe)
    for (const tool of [ItemId.WoodenAxe, ItemId.WoodenPickaxe, ItemId.WoodenSword, ItemId.WoodenShovel, ItemId.WoodenHoe]) {
      expect(hotbar.count(tool)).toBe(1)
    }
    expect(hotbar.count(ItemId.Workbench)).toBe(1)
    expect(RECIPES).toHaveLength(30)
  })

  it('crafts a durable iron sword from two ingots and one stick', () => {
    const hotbar = new Hotbar()
    hotbar.add(ItemId.IronIngot, 2)
    hotbar.add(ItemId.Stick, 1)
    const recipe = recipeById(RecipeId.IronSword)!
    expect(recipe.grid).toBe(3)
    expect(recipe.pattern).toEqual([null, ItemId.IronIngot, null, null, ItemId.IronIngot, null, null, ItemId.Stick, null])
    expect(hotbar.craft(recipe)).toBe(true)
    expect(hotbar.count(ItemId.IronSword)).toBe(1)
    expect(hotbar.count(ItemId.IronIngot)).toBe(0)
    expect(hotbar.count(ItemId.Stick)).toBe(0)
    const slot = hotbar.view.slots.find(stack => stack?.item === ItemId.IronSword)
    expect(slot?.durability).toBe(250)
  })

  it('requires a workbench for every three by three tool recipe and keeps patterns consistent', () => {
    for (const recipe of RECIPES) {
      expect(recipe.pattern).toHaveLength(recipe.grid ** 2)
      for (const input of recipe.inputs) {
        expect(recipe.pattern.filter(item => item === input.item)).toHaveLength(input.count)
      }
      expect(canUseRecipe(recipe, false)).toBe(recipe.grid === 2)
      expect(canUseRecipe(recipe, true)).toBe(true)
    }
  })

  it('crafts a furnace from eight cobblestone around the center', () => {
    const recipe = recipeById(RecipeId.Furnace)!
    expect(recipe.pattern[4]).toBeNull()
    const hotbar = new Hotbar()
    hotbar.add(ItemId.Cobblestone, 8)
    expect(hotbar.craft(recipe)).toBe(true)
    expect(hotbar.count(ItemId.Cobblestone)).toBe(0)
    expect(hotbar.count(ItemId.Furnace)).toBe(1)
  })

  it('turns umbral wood into four planks and charcoal without losing the other log', () => {
    const planks = recipeById(RecipeId.DarkPlanks)!
    const charcoal = smeltRecipeById(SmeltRecipeId.DarkCharcoal)!
    expect(planks.grid).toBe(2)
    expect(planks.pattern).toEqual([ItemId.DarkLog, null, null, null])
    const hotbar = new Hotbar()
    hotbar.add(ItemId.DarkLog, 2)
    expect(hotbar.craft(planks)).toBe(true)
    expect(hotbar.count(ItemId.DarkLog)).toBe(1)
    expect(hotbar.count(ItemId.DarkPlanks)).toBe(4)
    expect(hotbar.smelt(charcoal)).toBe(true)
    expect(hotbar.count(ItemId.DarkLog)).toBe(0)
    expect(hotbar.count(ItemId.DarkPlanks)).toBe(3)
    expect(hotbar.count(ItemId.Charcoal)).toBe(8)
    expect(hotbar.smelt(charcoal)).toBe(false)
  })

  it('uses dark and ordinary planks together for recipes without losing either stack on failure', () => {
    const sticks = recipeById(RecipeId.Sticks)!
    const hotbar = new Hotbar()
    hotbar.add(ItemId.Planks, 1)
    hotbar.add(ItemId.DarkPlanks, 1)
    const beforeInsufficient = hotbar.view
    expect(hotbar.craft({ ...sticks, inputs: [{ item: ItemId.Planks, count: 2 }, { item: ItemId.DarkPlanks, count: 1 }] })).toBe(false)
    expect(hotbar.view).toEqual(beforeInsufficient)
    expect(hotbar.canCraft(sticks)).toBe(true)
    expect(hotbar.craft(sticks)).toBe(true)
    expect(hotbar.count(ItemId.Planks)).toBe(0)
    expect(hotbar.count(ItemId.DarkPlanks)).toBe(0)
    expect(hotbar.count(ItemId.Stick)).toBe(4)
    const before = hotbar.view
    expect(hotbar.craft(sticks)).toBe(false)
    expect(hotbar.view).toEqual(before)
  })

  it('accepts dark planks in manual crafting patterns', () => {
    const hotbar = new Hotbar()
    hotbar.add(ItemId.DarkPlanks, 4)
    hotbar.clickSlot(0, 'left')
    for (const index of [32, 33, 35, 36]) hotbar.clickSlot(index, 'right')
    expect(hotbar.previewCrafting(2)?.id).toBe(RecipeId.Workbench)
    expect(hotbar.stowCursor()).toBe(true)
    expect(hotbar.takeCraftingOutput(2)?.id).toBe(RecipeId.Workbench)
    expect(hotbar.count(ItemId.Workbench)).toBe(1)
    expect(hotbar.view.crafting.every(stack => stack === null)).toBe(true)
  })

  it('smelts sand and cobblestone with one wood fuel each, without duplicating items', () => {
    expect(SMELT_RECIPES).toHaveLength(6)
    const hotbar = new Hotbar()
    const glass = smeltRecipeById(SmeltRecipeId.Glass)!
    const smooth = smeltRecipeById(SmeltRecipeId.SmoothStone)!
    hotbar.add(ItemId.Sand, 1)
    hotbar.add(ItemId.Cobblestone, 1)
    expect(hotbar.canSmelt(glass)).toBe(false)
    hotbar.add(ItemId.Planks, 1)
    hotbar.add(ItemId.Log, 1)
    hotbar.clickSlot(0, 'left')
    const held = hotbar.view
    expect(hotbar.canSmelt(glass)).toBe(false)
    expect(hotbar.smelt(glass)).toBe(false)
    expect(hotbar.view).toEqual(held)
    hotbar.stowCursor()
    const before = hotbar.view
    expect(hotbar.canSmelt(glass)).toBe(true)
    expect(hotbar.view).toEqual(before)
    expect(hotbar.smelt(glass)).toBe(true)
    expect(hotbar.count(ItemId.Sand)).toBe(0)
    expect(hotbar.count(ItemId.Planks)).toBe(0)
    expect(hotbar.count(ItemId.Glass)).toBe(1)
    expect(hotbar.smelt(smooth)).toBe(true)
    expect(hotbar.count(ItemId.Cobblestone)).toBe(0)
    expect(hotbar.count(ItemId.Log)).toBe(0)
    expect(hotbar.count(ItemId.SmoothStone)).toBe(1)
    expect(hotbar.smelt(smooth)).toBe(false)
  })

  it('rejects full-inventory smelting without consuming fuel or input', () => {
    const hotbar = new Hotbar()
    hotbar.add(ItemId.Sand, MAX_STACK)
    hotbar.add(ItemId.Planks, MAX_STACK)
    hotbar.add(ItemId.Stone, (TOTAL_SLOTS - 2) * MAX_STACK)
    const before = hotbar.view
    const glass = smeltRecipeById(SmeltRecipeId.Glass)!
    expect(hotbar.canSmelt(glass)).toBe(false)
    expect(hotbar.smelt(glass)).toBe(false)
    expect(hotbar.view).toEqual(before)
  })

  it('makes matching tools mine faster and wears a tool only on successful matching use', () => {
    expect(effectiveTool(BlockId.Log)).toBe(ItemId.WoodenAxe)
    expect(effectiveTool(BlockId.DarkLog)).toBe(ItemId.WoodenAxe)
    expect(effectiveTool(BlockId.Stone)).toBe(ItemId.WoodenPickaxe)
    expect(effectiveTool(BlockId.Dirt)).toBe(ItemId.WoodenShovel)
    expect(effectiveTool(BlockId.Leaves)).toBe(ItemId.WoodenSword)
    expect(effectiveTool(BlockId.DarkLeaves)).toBe(ItemId.WoodenSword)
    expect(miningSeconds(BlockId.Log, ItemId.WoodenAxe)).toBeLessThan(miningSeconds(BlockId.Log, null))
    expect(miningSeconds(BlockId.Stone, ItemId.WoodenAxe)).toBe(miningSeconds(BlockId.Stone, null))
    const hotbar = new Hotbar()
    hotbar.add(ItemId.WoodenAxe, 1)
    expect(hotbar.selectedStack?.durability).toBe(WOODEN_TOOL_DURABILITY)
    expect(hotbar.damageSelectedTool(ItemId.WoodenPickaxe)).toBe(false)
    expect(hotbar.selectedStack?.durability).toBe(WOODEN_TOOL_DURABILITY)
    for (let i = 1; i < WOODEN_TOOL_DURABILITY; i++) expect(hotbar.damageSelectedTool(ItemId.WoodenAxe)).toBe(true)
    expect(hotbar.selectedStack?.durability).toBe(1)
    expect(hotbar.damageSelectedTool(ItemId.WoodenAxe)).toBe(true)
    expect(hotbar.selectedStack).toBeNull()
    expect(hotbar.damageSelectedTool(ItemId.WoodenAxe)).toBe(false)
  })

  it('uses block hardness and tool tier for mining time, and only yields stone with a pickaxe', () => {
    expect(miningSeconds(BlockId.Stone, null)).toBeGreaterThan(miningSeconds(BlockId.Dirt, null))
    expect(miningSeconds(BlockId.Stone, ItemId.WoodenPickaxe)).toBeLessThan(miningSeconds(BlockId.Stone, null))
    expect(miningSeconds(BlockId.Stone, ItemId.StonePickaxe)).toBeLessThan(miningSeconds(BlockId.Stone, ItemId.WoodenPickaxe))
    expect(miningSeconds(BlockId.Dirt, ItemId.StonePickaxe)).toBe(miningSeconds(BlockId.Dirt, null))
    expect(isEffectiveTool(BlockId.Cobblestone, ItemId.StonePickaxe)).toBe(true)
    expect(minedDropBlock(BlockId.Stone, null)).toBeNull()
    expect(minedDropBlock(BlockId.Stone, ItemId.WoodenAxe)).toBeNull()
    expect(minedDropBlock(BlockId.Stone, ItemId.WoodenPickaxe)).toBe(BlockId.Cobblestone)
    expect(minedDropBlock(BlockId.Cobblestone, ItemId.StonePickaxe)).toBe(BlockId.Cobblestone)
    expect(minedDropBlock(BlockId.Log, null)).toBe(BlockId.Log)
    expect(minedDropBlock(BlockId.DarkLog, null)).toBe(BlockId.DarkLog)
    expect(minedDropBlock(BlockId.DarkLeaves, null)).toBe(BlockId.DarkLeaves)
    expect(itemForBlock(BlockId.DarkLog)).toBe(ItemId.DarkLog)
    expect(itemForBlock(BlockId.DarkLeaves)).toBe(ItemId.DarkLeaves)
    expect(minedDropBlock(BlockId.Furnace, null)).toBeNull()
    expect(minedDropBlock(BlockId.Furnace, ItemId.WoodenPickaxe)).toBe(BlockId.Furnace)
    expect(minedDropBlock(BlockId.SmoothStone, ItemId.StonePickaxe)).toBe(BlockId.SmoothStone)
    expect(minedDropBlock(BlockId.Glass, null)).toBe(BlockId.Glass)
    expect(itemForBlock(BlockId.Furnace)).toBe(ItemId.Furnace)
    expect(itemForBlock(BlockId.SmoothStone)).toBe(ItemId.SmoothStone)
    expect(itemForBlock(BlockId.Glass)).toBe(ItemId.Glass)
  })

  it('crafts each stone tool from cobblestone at full stone durability', () => {
    for (const [recipeId, tool] of [[RecipeId.StoneAxe, ItemId.StoneAxe], [RecipeId.StonePickaxe, ItemId.StonePickaxe], [RecipeId.StoneSword, ItemId.StoneSword], [RecipeId.StoneShovel, ItemId.StoneShovel], [RecipeId.StoneHoe, ItemId.StoneHoe]] as const) {
      const hotbar = new Hotbar()
      hotbar.add(ItemId.Cobblestone, 3)
      hotbar.add(ItemId.Stick, 2)
      expect(hotbar.craft(recipeById(recipeId)!)).toBe(true)
      expect(hotbar.count(tool)).toBe(1)
      expect(hotbar.view.slots.find(stack => stack?.item === tool)?.durability).toBe(STONE_TOOL_DURABILITY)
    }
  })

  it('keeps durability through inventory moves and restores older tool stacks at full durability', () => {
    const hotbar = new Hotbar()
    hotbar.add(ItemId.WoodenPickaxe, 1)
    hotbar.damageSelectedTool(ItemId.WoodenPickaxe)
    hotbar.clickSlot(0, 'right')
    hotbar.clickSlot(8, 'right')
    expect(hotbar.view.inventory[0]?.durability).toBe(WOODEN_TOOL_DURABILITY - 1)
    const restored = new Hotbar()
    restored.restore(hotbar.view)
    expect(restored.view.inventory[0]?.durability).toBe(WOODEN_TOOL_DURABILITY - 1)
    const legacy = { ...restored.view, slots: [...restored.view.slots] }
    legacy.slots[0] = { item: ItemId.WoodenAxe, count: 1 }
    restored.restore(legacy)
    expect(restored.selectedStack?.durability).toBe(WOODEN_TOOL_DURABILITY)
  })

  it('keeps a worn tool worn when closing a crafting grid', () => {
    const hotbar = new Hotbar()
    hotbar.add(ItemId.StonePickaxe, 1)
    hotbar.damageSelectedTool(ItemId.StonePickaxe)
    expect(hotbar.clickSlot(0, 'left')).toBe(true)
    expect(hotbar.clickSlot(32, 'left')).toBe(true)
    expect(hotbar.stowCraftingGrid()).toBe(true)
    expect(hotbar.view.crafting[0]).toBeNull()
    expect(hotbar.selectedStack).toEqual({ item: ItemId.StonePickaxe, count: 1, durability: STONE_TOOL_DURABILITY - 1 })
  })

  it('leaves an unreturnable held stack untouched instead of losing an occupied slot', () => {
    const hotbar = new Hotbar()
    hotbar.add(ItemId.Dirt, TOTAL_SLOTS * MAX_STACK)
    const packed = hotbar.view
    hotbar.restore({ ...packed, cursor: { item: ItemId.Stone, count: 1 }, cursorSource: 0 })
    const before = hotbar.view
    expect(hotbar.stowCursor()).toBe(false)
    expect(hotbar.view).toEqual(before)
  })

  it('shows four planks from a log in the personal grid, then spends the log only when output is taken', () => {
    const hotbar = new Hotbar()
    hotbar.add(ItemId.Log, 1)
    expect(hotbar.clickSlot(0, 'left')).toBe(true)
    expect(hotbar.clickSlot(32, 'left')).toBe(true)
    expect(hotbar.previewCrafting(2)?.output).toEqual({ item: ItemId.Planks, count: 4 })
    expect(hotbar.view.crafting[0]).toEqual({ item: ItemId.Log, count: 1 })
    expect(hotbar.takeCraftingOutput(2)?.id).toBe(RecipeId.Planks)
    expect(hotbar.count(ItemId.Planks)).toBe(4)
    expect(hotbar.view.crafting[0]).toBeNull()
    expect(hotbar.takeCraftingOutput(2)).toBeNull()
  })

  it('requires the full table pattern and preserves ingredients if output has no space', () => {
    const hotbar = new Hotbar()
    hotbar.add(ItemId.Planks, 4)
    hotbar.clickSlot(0, 'left')
    for (const cell of [0, 1, 3, 4]) expect(hotbar.clickSlot(32 + cell, 'right')).toBe(true)
    expect(hotbar.previewCrafting(2)?.id).toBe(RecipeId.Workbench)
    expect(hotbar.takeCraftingOutput(2)?.id).toBe(RecipeId.Workbench)
    expect(hotbar.count(ItemId.Workbench)).toBe(1)

    const full = new Hotbar()
    full.add(ItemId.Log, 1)
    full.clickSlot(0, 'left')
    full.clickSlot(32, 'left')
    full.add(ItemId.Stone, TOTAL_SLOTS * MAX_STACK)
    expect(full.previewCrafting(2)?.id).toBe(RecipeId.Planks)
    expect(full.takeCraftingOutput(2)).toBeNull()
    expect(full.view.crafting[0]).toEqual({ item: ItemId.Log, count: 1 })
    expect(full.stowCraftingGrid()).toBe(false)
    expect(full.view.crafting[0]).toEqual({ item: ItemId.Log, count: 1 })
  })

  it('does not consume ingredients when a recipe fails or its output has no room', () => {
    const missing = new Hotbar()
    expect(missing.craft(recipeById(RecipeId.WoodenSword)!)).toBe(false)
    expect(missing.count(ItemId.Planks)).toBe(0)

    const full = new Hotbar()
    full.add(ItemId.Log, MAX_STACK)
    full.add(ItemId.Stone, (TOTAL_SLOTS - 1) * MAX_STACK)
    expect(full.craft(recipeById(RecipeId.Planks)!)).toBe(false)
    expect(full.count(ItemId.Log)).toBe(MAX_STACK)
    expect(full.count(ItemId.Stone)).toBe((TOTAL_SLOTS - 1) * MAX_STACK)
  })

  it('previews recipe availability without spending ingredients or changing inventory', () => {
    const hotbar = new Hotbar()
    const planks = recipeById(RecipeId.Planks)!
    expect(hotbar.canCraft(planks)).toBe(false)
    hotbar.add(ItemId.Log, 1)
    const before = hotbar.view
    expect(hotbar.canCraft(planks)).toBe(true)
    expect(hotbar.canCraft(planks)).toBe(true)
    expect(hotbar.view).toEqual(before)
    expect(hotbar.craft(planks)).toBe(true)
    expect(hotbar.canCraft(planks)).toBe(false)
    expect(hotbar.count(ItemId.Planks)).toBe(4)
  })
})

describe('dropped-block physics', () => {
  it('falls onto solid terrain and can be picked up only when close to the player', () => {
    const world = new World('drop')
    world.generateChunk(0, 0)
    for (let y = 1; y < 30; y++) world.setBlock(0, y, 0, BlockId.Air)
    const drop = new DroppedBlock(BlockId.Stone, 0, 5, 0)
    for (let i = 0; i < 180; i++) drop.update(world, 1 / 60)
    expect(drop.position.y).toBeCloseTo(1.14, 3)
    expect(drop.velocityY).toBe(0)
    expect(drop.nearPlayer({ x: 0.5, y: 1, z: 0.5 })).toBe(true)
    expect(drop.nearPlayer({ x: 4, y: 1, z: 4 })).toBe(false)
  })

  it('supports mining an adjacent floor block, collecting its drop, and placing it once', () => {
    const world = new World('mine-collect-place')
    world.generateChunk(0, 0)
    for (const x of [0, 1]) {
      for (let y = 1; y < 30; y++) world.setBlock(x, y, 0, BlockId.Air)
      world.setBlock(x, 1, 0, BlockId.Stone)
    }
    const player = { x: 0.5, y: 2, z: 0.5 }
    const hotbar = new Hotbar()
    expect(world.setBlock(1, 1, 0, BlockId.Air)).toBe(true)
    const drop = new DroppedBlock(BlockId.Stone, 1, 1, 0)
    for (let i = 0; i < 60; i++) drop.update(world, 1 / 60)
    expect(drop.nearPlayer(player)).toBe(true)
    expect(hotbar.add(itemForBlock(drop.block), 1)).toBe(0)
    expect(hotbar.selectedStack).toEqual({ item: ItemId.Stone, count: 1 })
    expect(placeSelectedBlock(world, hotbar, player, 1, 1, 0)).toBe(true)
    expect(hotbar.selectedStack).toBeNull()
    expect(world.getBlock(1, 1, 0)).toBe(BlockId.Stone)
  })

  it('holds a distant saved drop until its negative-coordinate chunk is loaded', () => {
    const world = new World('remote-drop')
    world.generateChunk(0, 0)
    const drop = new DroppedBlock(BlockId.DarkLog, -65, 30, -1)
    drop.position.y = 30.14
    drop.velocityY = -3
    drop.age = 119.5
    for (let i = 0; i < 120; i++) drop.update(world, 1 / 60)
    expect(drop.hasLoadedTerrain(world)).toBe(false)
    expect(drop.position.y).toBe(30.14)
    expect(drop.velocityY).toBe(-3)
    expect(drop.age).toBe(119.5)
    expect(drop.expired).toBe(false)
    world.generateChunk(-5, -1)
    expect(drop.hasLoadedTerrain(world)).toBe(true)
    drop.update(world, 1 / 60)
    expect(drop.position.y).toBeLessThan(30.14)
    expect(drop.age).toBeGreaterThan(119.5)
    for (let i = 0; i < 40; i++) drop.update(world, 1 / 60)
    expect(drop.expired).toBe(true)
  })

  it('expires old drops so abandoned mining cannot grow the scene forever', () => {
    const world = new World('drop-lifetime')
    world.generateChunk(0, 0)
    const drop = new DroppedBlock(BlockId.Dirt, 0, 30, 0)

    for (let elapsed = 0; elapsed < DROP_LIFETIME_SECONDS; elapsed += 0.1) {
      drop.update(world, 0.1)
    }

    expect(drop.expired).toBe(true)
  })
})
