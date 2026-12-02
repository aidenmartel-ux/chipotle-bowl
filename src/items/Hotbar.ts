import { RECIPES, type Recipe } from './Crafting'
import { ITEMS, ItemId } from './ItemRegistry'
import { isDurableTool, maxToolDurability } from './ToolRules'
import { FURNACE_FUELS, type SmeltRecipe } from './Smelting'

export const HOTBAR_SIZE = 8
export const INVENTORY_SIZE = 24
export const TOTAL_SLOTS = HOTBAR_SIZE + INVENTORY_SIZE
export const CRAFTING_SLOTS = 9
export const MAX_STACK = 64
export type ItemStack = { item: ItemId; count: number; durability?: number }
export type HotbarView = {
  slots: ReadonlyArray<ItemStack | null>
  inventory: ReadonlyArray<ItemStack | null>
  crafting: ReadonlyArray<ItemStack | null>
  cursor: ItemStack | null
  cursorSource: number | null
  selected: number
}

export class Hotbar {
  private readonly slots: Array<ItemStack | null> = Array(TOTAL_SLOTS + CRAFTING_SLOTS).fill(null)
  private cursor: ItemStack | null = null
  private cursorSource: number | null = null
  private selected = 0

  get view(): HotbarView {
    return {
      slots: this.slots.slice(0, HOTBAR_SIZE).map(stack => stack ? { ...stack } : null),
      inventory: this.slots.slice(HOTBAR_SIZE, TOTAL_SLOTS).map(stack => stack ? { ...stack } : null),
      crafting: this.slots.slice(TOTAL_SLOTS).map(stack => stack ? { ...stack } : null),
      cursor: this.cursor ? { ...this.cursor } : null,
      cursorSource: this.cursorSource,
      selected: this.selected,
    }
  }

  get selectedStack(): ItemStack | null {
    const stack = this.slots[this.selected]
    return stack ? { ...stack } : null
  }

  restore(view: HotbarView): void {
    const saved = [...view.slots, ...view.inventory, ...view.crafting]
    for (let i = 0; i < this.slots.length; i++) this.slots[i] = this.copyStack(saved[i])
    this.cursor = this.copyStack(view.cursor)
    this.cursorSource = view.cursorSource
    this.selected = view.selected
  }

  select(index: number): boolean {
    if (!Number.isInteger(index) || index < 0 || index >= HOTBAR_SIZE) return false
    this.selected = index
    return true
  }

  moveSelection(delta: number): void {
    if (!Number.isInteger(delta)) return
    this.selected = ((this.selected + delta) % HOTBAR_SIZE + HOTBAR_SIZE) % HOTBAR_SIZE
  }

  transferToContainer(container: Array<ItemStack | null>, inventoryIndex: number, one = false): boolean {
    if (this.cursor || !Number.isInteger(inventoryIndex) || inventoryIndex < 0 || inventoryIndex >= TOTAL_SLOTS) return false
    return this.transferStack(this.slots, inventoryIndex, container, one)
  }

  transferFromContainer(container: Array<ItemStack | null>, containerIndex: number, one = false): boolean {
    if (this.cursor || !Number.isInteger(containerIndex) || containerIndex < 0 || containerIndex >= container.length) return false
    return this.transferStack(container, containerIndex, this.slots, one, TOTAL_SLOTS)
  }

  private transferStack(source: Array<ItemStack | null>, sourceIndex: number, destination: Array<ItemStack | null>, one: boolean, destinationLength = destination.length): boolean {
    const original = source[sourceIndex]
    if (!original) return false
    const count = one ? 1 : original.count
    const next = destination.slice(0, destinationLength).map(stack => stack ? { ...stack } : null)
    let remaining = count
    for (const stack of next) {
      if (stack?.item !== original.item || stack.durability !== original.durability) continue
      const added = Math.min(remaining, ITEMS[stack.item].maxStack - stack.count)
      stack.count += added
      remaining -= added
      if (remaining === 0) break
    }
    for (let i = 0; i < next.length && remaining > 0; i++) {
      if (next[i]) continue
      const added = Math.min(remaining, ITEMS[original.item].maxStack)
      next[i] = { ...original, count: added }
      remaining -= added
    }
    if (remaining !== 0) return false
    for (let i = 0; i < next.length; i++) destination[i] = next[i]
    original.count -= count
    if (original.count === 0) source[sourceIndex] = null
    return true
  }

  clickSlot(index: number, button: 'left' | 'right'): boolean {
    if (!Number.isInteger(index) || index < 0 || index >= this.slots.length) return false
    const slot = this.slots[index]
    if (button === 'right') {
      if (!this.cursor && slot) {
        const taken = Math.ceil(slot.count / 2)
        this.cursor = { ...slot, count: taken }
        this.cursorSource = index
        slot.count -= taken
        if (slot.count === 0) this.slots[index] = null
        return true
      }
      if (this.cursor && (!slot || (slot.item === this.cursor.item && slot.count < ITEMS[slot.item].maxStack))) {
        if (slot) slot.count++
        else this.slots[index] = { ...this.cursor, count: 1 }
        this.cursor.count--
        if (this.cursor.count === 0) {
          this.cursor = null
          this.cursorSource = null
        }
        return true
      }
      return false
    }

    if (!this.cursor) {
      if (!slot) return false
      this.cursor = slot
      this.cursorSource = index
      this.slots[index] = null
      return true
    }
    if (!slot) {
      this.slots[index] = this.cursor
      this.cursor = null
      this.cursorSource = null
      return true
    }
    if (slot.item === this.cursor.item && slot.count < ITEMS[slot.item].maxStack) {
      const moved = Math.min(this.cursor.count, ITEMS[slot.item].maxStack - slot.count)
      slot.count += moved
      this.cursor.count -= moved
      if (this.cursor.count === 0) {
        this.cursor = null
        this.cursorSource = null
      }
      return moved > 0
    }
    this.slots[index] = this.cursor
    this.cursor = slot
    return true
  }

  stowCursor(): boolean {
    if (!this.cursor) return true
    const held = this.cursor
    const source = this.cursorSource
    const simulated = this.slots.map(stack => stack ? { ...stack } : null)
    if (source === null) {
      if (this.addStackTo(simulated, held, TOTAL_SLOTS) !== 0) return false
    } else {
      const displaced = simulated[source]
      simulated[source] = { ...held }
      if (displaced && this.addStackTo(simulated, displaced, TOTAL_SLOTS) !== 0) return false
    }
    for (let i = 0; i < simulated.length; i++) this.slots[i] = simulated[i]
    this.cursor = null
    this.cursorSource = null
    return true
  }

  add(item: ItemId, count: number): number {
    if (!Number.isInteger(count) || count < 0) return count
    let remaining = count
    for (const stack of this.slots.slice(0, TOTAL_SLOTS)) {
      if (stack?.item !== item) continue
      const added = Math.min(remaining, ITEMS[item].maxStack - stack.count)
      stack.count += added
      remaining -= added
      if (remaining === 0) return 0
    }
    for (let i = 0; i < TOTAL_SLOTS && remaining > 0; i++) {
      if (this.slots[i]) continue
      const added = Math.min(remaining, ITEMS[item].maxStack)
      this.slots[i] = this.newStack(item, added)
      remaining -= added
    }
    return remaining
  }

  consumeSelected(): ItemId | null {
    const stack = this.slots[this.selected]
    if (!stack || stack.count < 1) return null
    stack.count--
    if (stack.count === 0) this.slots[this.selected] = null
    return stack.item
  }

  damageSelectedTool(expected: ItemId): boolean {
    const stack = this.slots[this.selected]
    if (!stack || stack.item !== expected || !isDurableTool(expected)) return false
    const remaining = (stack.durability ?? maxToolDurability(expected)!) - 1
    if (remaining <= 0) this.slots[this.selected] = null
    else stack.durability = remaining
    return true
  }

  count(item: ItemId): number {
    return this.slots.slice(0, TOTAL_SLOTS).reduce((total, stack) => total + (stack?.item === item ? stack.count : 0), 0)
  }

  craft(recipe: Recipe): boolean {
    const simulated = this.recipeResult(recipe)
    if (!simulated) return false
    for (let i = 0; i < TOTAL_SLOTS; i++) this.slots[i] = simulated[i]
    return true
  }

  canCraft(recipe: Recipe): boolean {
    return this.recipeResult(recipe) !== null
  }

  private recipeResult(recipe: Recipe): Array<ItemStack | null> | null {
    if (this.cursor) return null
    const simulated = this.slots.slice(0, TOTAL_SLOTS).map(stack => stack ? { ...stack } : null)
    const available = (item: ItemId): number => simulated.reduce((total, stack) => total + (stack?.item === item ? stack.count : 0), 0)
    for (const input of recipe.inputs) {
      if (input.item === ItemId.Planks) {
        if (available(ItemId.Planks) + available(ItemId.DarkPlanks) < input.count) return null
        const ordinary = Math.min(input.count, available(ItemId.Planks))
        this.removeFrom(simulated, ItemId.Planks, ordinary)
        this.removeFrom(simulated, ItemId.DarkPlanks, input.count - ordinary)
      } else {
        if (available(input.item) < input.count) return null
        this.removeFrom(simulated, input.item, input.count)
      }
    }
    if (this.addTo(simulated, recipe.output.item, recipe.output.count) !== 0) return null
    return simulated
  }

  canSmelt(recipe: SmeltRecipe): boolean {
    return this.smeltResult(recipe) !== null
  }

  smelt(recipe: SmeltRecipe): boolean {
    const simulated = this.smeltResult(recipe)
    if (!simulated) return false
    for (let i = 0; i < TOTAL_SLOTS; i++) this.slots[i] = simulated[i]
    return true
  }

  private smeltResult(recipe: SmeltRecipe): Array<ItemStack | null> | null {
    if (this.cursor || this.count(recipe.input) < 1) return null
    for (const fuel of FURNACE_FUELS) {
      if (this.count(fuel) < (fuel === recipe.input ? 2 : 1)) continue
      const simulated = this.slots.slice(0, TOTAL_SLOTS).map(stack => stack ? { ...stack } : null)
      this.removeFrom(simulated, recipe.input, 1)
      this.removeFrom(simulated, fuel, 1)
      if (this.addTo(simulated, recipe.output, recipe.outputCount) === 0) return simulated
    }
    return null
  }

  previewCrafting(grid: 2 | 3): Recipe | null {
    const visible = grid === 2 ? [0, 1, 3, 4] : [0, 1, 2, 3, 4, 5, 6, 7, 8]
    for (const recipe of RECIPES) {
      if (recipe.grid > grid) continue
      for (let offsetY = 0; offsetY <= grid - recipe.grid; offsetY++) {
        for (let offsetX = 0; offsetX <= grid - recipe.grid; offsetX++) {
          const matches = visible.every((cell, visibleIndex) => {
            const x = visibleIndex % grid - offsetX
            const y = Math.floor(visibleIndex / grid) - offsetY
            const expected = x >= 0 && y >= 0 && x < recipe.grid && y < recipe.grid
              ? recipe.pattern[y * recipe.grid + x] : null
            const actual = this.slots[TOTAL_SLOTS + cell]?.item ?? null
            return actual === expected || expected === ItemId.Planks && actual === ItemId.DarkPlanks
          })
          if (matches) return recipe
        }
      }
    }
    return null
  }

  takeCraftingOutput(grid: 2 | 3): Recipe | null {
    if (this.cursor) return null
    const recipe = this.previewCrafting(grid)
    if (!recipe) return null
    const simulated = this.slots.slice(0, TOTAL_SLOTS).map(stack => stack ? { ...stack } : null)
    if (this.addTo(simulated, recipe.output.item, recipe.output.count) !== 0) return null
    const visible = grid === 2 ? [0, 1, 3, 4] : [0, 1, 2, 3, 4, 5, 6, 7, 8]
    for (const cell of visible) {
      const stack = this.slots[TOTAL_SLOTS + cell]
      if (!stack) continue
      stack.count--
      if (stack.count === 0) this.slots[TOTAL_SLOTS + cell] = null
    }
    for (let i = 0; i < TOTAL_SLOTS; i++) this.slots[i] = simulated[i]
    return recipe
  }

  stowCraftingGrid(): boolean {
    const simulated = this.slots.slice(0, TOTAL_SLOTS).map(stack => stack ? { ...stack } : null)
    for (let i = TOTAL_SLOTS; i < this.slots.length; i++) {
      const stack = this.slots[i]
      if (stack && this.addStackTo(simulated, stack) !== 0) return false
    }
    for (let i = 0; i < TOTAL_SLOTS; i++) this.slots[i] = simulated[i]
    this.slots.fill(null, TOTAL_SLOTS)
    return true
  }

  private removeFrom(slots: Array<ItemStack | null>, item: ItemId, count: number): void {
    let remaining = count
    for (let i = 0; i < slots.length && remaining > 0; i++) {
      const stack = slots[i]
      if (stack?.item !== item) continue
      const removed = Math.min(stack.count, remaining)
      stack.count -= removed
      remaining -= removed
      if (stack.count === 0) slots[i] = null
    }
  }

  private addTo(slots: Array<ItemStack | null>, item: ItemId, count: number): number {
    return this.addStackTo(slots, this.newStack(item, count))
  }

  private addStackTo(slots: Array<ItemStack | null>, input: ItemStack, limit = slots.length): number {
    let remaining = input.count
    const maxStack = ITEMS[input.item].maxStack
    for (let i = 0; i < limit; i++) {
      const stack = slots[i]
      if (stack?.item !== input.item || stack.durability !== input.durability) continue
      const added = Math.min(remaining, maxStack - stack.count)
      stack.count += added
      remaining -= added
    }
    for (let i = 0; i < limit && remaining > 0; i++) {
      if (slots[i]) continue
      const added = Math.min(remaining, maxStack)
      slots[i] = { ...input, count: added }
      remaining -= added
    }
    return remaining
  }

  private newStack(item: ItemId, count: number): ItemStack {
    const durability = maxToolDurability(item)
    return durability === null ? { item, count } : { item, count, durability }
  }

  private copyStack(stack: ItemStack | null | undefined): ItemStack | null {
    if (!stack) return null
    return isDurableTool(stack.item)
      ? { ...stack, durability: stack.durability ?? maxToolDurability(stack.item)! }
      : { ...stack }
  }
}
