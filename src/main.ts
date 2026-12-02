import { Game } from './app/Game'
import { ITEMS, ItemId } from './items/ItemRegistry'
import { RECIPES, RecipeId } from './items/Crafting'
import type { HotbarView, ItemStack } from './items/Hotbar'
import { maxToolDurability } from './items/ToolRules'
import { SMELT_RECIPES, SmeltRecipeId } from './items/Smelting'
import { matchesRecipeSearch, matchesSmeltSearch } from './items/RecipeSearch'
import './style.css'

const app = document.querySelector<HTMLDivElement>('#app')
if (!app) throw new Error('Missing application root.')

app.innerHTML = `
  <div class="viewport" id="viewport" aria-label="First-person voxel world"></div>
  <header class="topbar">
    <div class="brand"><span class="brand-mark">◈</span><div><strong>CHIPOTLE BOWL</strong><small>ORIGINAL VOXEL SANDBOX</small></div></div>
    <div class="build-tag">AI FORGE · 2026</div>
  </header>
  <section class="panel" id="menu" aria-label="World menu">
    <p class="eyebrow">SURVIVAL WORLD</p>
    <h1>Step into a new world.</h1>
    <p class="intro">Explore original terrain. Progress saves in this browser for each world seed. New seeds include caves and villages; saved worlds keep their original landscape.</p>
    <form id="seed-form">
      <label for="seed">World seed</label>
      <div class="seed-row"><input id="seed" name="seed" maxlength="48" value="chipotle-bowl" autocomplete="off" /><button type="submit">Load world</button></div>
    </form>
    <button class="play-button" id="play" type="button">Enter world <span>→</span></button>
    <div class="world-summary" id="world-summary">Loading terrain…</div>
    <p class="help">Open in a desktop browser tab. WASD follows the mouse <span>·</span> Space jumps or swims up <span>·</span> Shift sprints <span>·</span> Esc pauses</p>
    <div class="roadmap-note">Mine with left click, collect the falling blocks, choose an eight-slot hotbar slot with 1–8 or the wheel, then place with right click.</div>
  </section>
  <section class="welcome-message" id="welcome-message" aria-label="World welcome" aria-live="polite">
    <h2 lang="es">¡Bienvenido a Chipotle Bowl!</h2>
    <div class="welcome-spanish" lang="es"><p>Es básicamente Minecraft, pero todos los objetos están en español.</p><p>¡Disfruta del juego!</p></div>
    <p class="welcome-translation-label">TRANSLATION</p>
    <div class="welcome-english" lang="en"><p>Welcome to Chipotle Bowl!</p><p>It's basically Minecraft, but all the items are in Spanish. Enjoy the game!</p></div>
    <button class="welcome-enter" id="welcome-enter" type="button">Enter World →</button>
  </section>
  <div class="crosshair" id="crosshair" aria-hidden="true"></div>
  <div class="boss-bar" id="boss-bar" role="progressbar" aria-label="Herobrine health" aria-valuemin="0" aria-valuemax="150" aria-valuenow="150" hidden><strong>HEROBRINE</strong><span class="boss-track"><span id="boss-fill"></span></span><small id="boss-health">150 / 150</small></div>
  <div class="mine-progress" id="mine-progress" role="progressbar" aria-label="Mining progress" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0"><span></span></div>
  <div class="block-palette" id="block-palette" aria-label="Eight-slot hotbar">
    ${Array.from({ length: 8 }, (_, slot) => `<div class="palette-slot${slot === 0 ? ' selected' : ''}" data-slot="${slot}"><span class="slot-color empty"></span><b class="slot-count"></b><small>${slot + 1}</small></div>`).join('')}
  </div>
  <div class="survival-bars" id="survival-bars" aria-label="Player survival">
    <div class="survival-stat"><span>HEALTH</span><div class="survival-track health-track" id="health-bar" role="progressbar" aria-label="Health" aria-valuemin="0" aria-valuemax="20" aria-valuenow="20"><span id="health-fill"></span></div><b id="health-value">20 / 20</b></div>
    <div class="survival-stat"><span>HUNGER</span><div class="survival-track hunger-track" id="hunger-bar" role="progressbar" aria-label="Hunger" aria-valuemin="0" aria-valuemax="20" aria-valuenow="20"><span id="hunger-fill"></span></div><b id="hunger-value">20 / 20</b></div>
  </div>
  <div class="play-hud" id="play-hud"><span>SURVIVAL WORLD</span><span id="coordinates"></span></div>
  <section class="inventory-panel" id="inventory-panel" aria-label="Inventory and crafting" aria-hidden="true">
    <div class="inventory-heading"><div><p class="eyebrow">SURVIVAL WORKSPACE</p><h2 id="inventory-title">Inventory &amp; crafting</h2></div><button id="inventory-close" type="button">Resume world</button></div>
    <p class="inventory-help" id="inventory-help">Choose a product icon to see its recipe, then click the output square to craft or smelt. Hover icons for names. Use Manual grid to place ingredients yourself.</p>
    <div class="crafting-section">
      <div class="crafting-title"><strong id="crafting-title">Personal crafting · 2×2</strong><div class="craft-mode"><button id="recipe-mode" class="active" type="button" aria-pressed="true">Recipes</button><button id="manual-mode" type="button" aria-pressed="false">Manual grid</button><button id="smelt-mode" type="button" aria-pressed="false" hidden>Smelting</button></div></div>
      <div class="recipe-tools"><label class="recipe-search-label" for="recipe-search">Find recipe <input id="recipe-search" type="search" placeholder="English or Spanish name" autocomplete="off" /></label><button id="available-only" type="button" aria-pressed="false">Available only</button><span id="recipe-results" aria-live="polite"></span></div>
      <div class="crafting-layout">
        <div><p class="crafting-caption">Choose a product</p><div class="recipe-list" aria-label="Craftable products">
          ${RECIPES.map(recipe => `<button class="recipe-button" data-recipe="${recipe.id}" type="button" title="${recipe.name}" aria-label="${recipe.name}"><span class="slot-color ${itemClass(recipe.output.item)}" aria-hidden="true"></span></button>`).join('')}
        </div><div class="smelt-list" aria-label="Smeltable products">${SMELT_RECIPES.map(recipe => `<button class="recipe-button" data-smelt="${recipe.id}" type="button" title="${recipe.name}" aria-label="${recipe.name}"><span class="slot-color ${itemClass(recipe.output)}" aria-hidden="true"></span></button>`).join('')}</div></div>
        <div class="crafting-stage"><p class="crafting-caption" id="crafting-stage-label">Recipe preview</p><div class="crafting-workspace"><div class="crafting-pattern" id="crafting-pattern" aria-label="Recipe arrangement"></div><div class="crafting-input" id="crafting-input" aria-label="Crafting ingredients">${Array.from({ length: 9 }, (_, slot) => `<button class="inventory-slot craft-slot" data-craft-slot="${slot}" type="button"><span class="slot-color empty"></span><b class="slot-count"></b></button>`).join('')}</div><span class="crafting-arrow">→</span><button class="inventory-slot craft-output" id="craft-output" type="button" aria-label="Crafting result"><span class="slot-color empty"></span><b class="slot-count"></b></button></div><p class="fuel-note">Consumes one charcoal, plank, or log as fuel.</p></div>
      </div>
      <div class="crafting-feedback" id="crafting-feedback" role="status">Select a recipe to craft.</div>
    </div>
    <div class="chest-section" id="chest-section"><strong>Chest · 16 slots</strong><p>Click a player slot to deposit a stack, or a chest slot to withdraw it. Right click moves one item.</p><div class="chest-grid">${Array.from({ length: 16 }, (_, slot) => `<button class="inventory-slot" data-chest-slot="${slot}" type="button"><span class="slot-color empty"></span><b class="slot-count"></b></button>`).join('')}</div><p id="chest-feedback" role="status"></p></div>
    <div class="inventory-grid" id="inventory-grid">
      ${Array.from({ length: 24 }, (_, slot) => `<button class="inventory-slot" data-inventory-slot="${slot + 8}" type="button"><span class="slot-color empty"></span><b class="slot-count"></b></button>`).join('')}
    </div>
    <div class="inventory-hotbar" id="inventory-hotbar">
      ${Array.from({ length: 8 }, (_, slot) => `<button class="inventory-slot hotbar-copy" data-inventory-slot="${slot}" type="button"><span class="slot-color empty"></span><b class="slot-count"></b><small>${slot + 1}</small></button>`).join('')}
    </div>
    <div class="cursor-stack" id="cursor-stack"><span class="slot-color empty"></span><b></b></div>
  </section>
  <div class="item-tooltip" id="item-tooltip" role="tooltip" hidden></div>
  <div class="footer-label">ORIGINAL TERRAIN STUDY <span>↗</span> 04 / 04</div>
`

const viewport = document.querySelector<HTMLElement>('#viewport')!
const form = document.querySelector<HTMLFormElement>('#seed-form')!
const seedInput = document.querySelector<HTMLInputElement>('#seed')!
const summary = document.querySelector<HTMLElement>('#world-summary')!
const coordinates = document.querySelector<HTMLElement>('#coordinates')!
const bossBar = document.querySelector<HTMLElement>('#boss-bar')!
const bossFill = document.querySelector<HTMLElement>('#boss-fill')!
const bossHealth = document.querySelector<HTMLElement>('#boss-health')!
const healthBar = document.querySelector<HTMLElement>('#health-bar')!
const healthFill = document.querySelector<HTMLElement>('#health-fill')!
const healthValue = document.querySelector<HTMLElement>('#health-value')!
const hungerBar = document.querySelector<HTMLElement>('#hunger-bar')!
const hungerFill = document.querySelector<HTMLElement>('#hunger-fill')!
const hungerValue = document.querySelector<HTMLElement>('#hunger-value')!
const play = document.querySelector<HTMLButtonElement>('#play')!
const welcomeMessage = document.querySelector<HTMLElement>('#welcome-message')!
const welcomeEnter = document.querySelector<HTMLButtonElement>('#welcome-enter')!
const inventoryPanel = document.querySelector<HTMLElement>('#inventory-panel')!
const inventoryClose = document.querySelector<HTMLButtonElement>('#inventory-close')!
const inventoryTitle = document.querySelector<HTMLElement>('#inventory-title')!
const inventoryHelp = document.querySelector<HTMLElement>('#inventory-help')!
const chestFeedback = document.querySelector<HTMLElement>('#chest-feedback')!
const cursorStack = document.querySelector<HTMLElement>('#cursor-stack')!
const itemTooltip = document.querySelector<HTMLElement>('#item-tooltip')!
const craftingFeedback = document.querySelector<HTMLElement>('#crafting-feedback')!
const craftingTitle = document.querySelector<HTMLElement>('#crafting-title')!
const craftingPattern = document.querySelector<HTMLElement>('#crafting-pattern')!
const craftingInput = document.querySelector<HTMLElement>('#crafting-input')!
const craftingSection = document.querySelector<HTMLElement>('.crafting-section')!
const recipeSearch = document.querySelector<HTMLInputElement>('#recipe-search')!
const availableOnlyButton = document.querySelector<HTMLButtonElement>('#available-only')!
const recipeResults = document.querySelector<HTMLElement>('#recipe-results')!
const craftingStageLabel = document.querySelector<HTMLElement>('#crafting-stage-label')!
const recipeModeButton = document.querySelector<HTMLButtonElement>('#recipe-mode')!
const manualModeButton = document.querySelector<HTMLButtonElement>('#manual-mode')!
const smeltModeButton = document.querySelector<HTMLButtonElement>('#smelt-mode')!
const craftOutput = document.querySelector<HTMLButtonElement>('#craft-output')!
const mineProgress = document.querySelector<HTMLElement>('#mine-progress')!
let game: Game | undefined
let hasPlayed = false
let welcomeTimer = 0
let inventoryOpen = false
let chestOpen = false
let craftingStation: 2 | 3 = 2
let craftingMode: 'recipes' | 'manual' | 'smelting' = 'recipes'
let selectedRecipe: RecipeId = RecipeId.Planks
let selectedSmeltRecipe: SmeltRecipeId = SmeltRecipeId.SmoothStone
let recipeStation: 'personal' | 'workbench' | 'furnace' | 'chest' = 'personal'
let showAvailableOnly = false
let tooltipPointer: { x: number; y: number } | null = null

function updateRecipeVisibility(): void {
  const search = recipeSearch.value
  let recipeCount = 0
  let smeltCount = 0
  document.querySelectorAll<HTMLButtonElement>('[data-recipe]').forEach(button => {
    const recipe = RECIPES.find(entry => entry.id === button.dataset.recipe)
    button.hidden = !recipe || recipe.grid === 3 && recipeStation === 'personal' || !matchesRecipeSearch(recipe, search) || showAvailableOnly && !(game?.canCraftRecipe(recipe.id) ?? false)
    if (!button.hidden) recipeCount++
  })
  document.querySelectorAll<HTMLButtonElement>('[data-smelt]').forEach(button => {
    const recipe = SMELT_RECIPES.find(entry => entry.id === button.dataset.smelt)
    button.hidden = !recipe || !matchesSmeltSearch(recipe, search) || showAvailableOnly && !(game?.canSmeltRecipe(recipe.id) ?? false)
    if (!button.hidden) smeltCount++
  })
  const count = craftingMode === 'smelting' ? smeltCount : recipeCount
  recipeResults.textContent = `${count} ${count === 1 ? 'result' : 'results'}`
}

function itemClass(item: number): string {
  return ['', 'grass', 'dirt', 'stone', 'sand', 'log', 'leaves', 'planks', 'stick', 'axe', 'pickaxe', 'sword', 'shovel', 'hoe', 'workbench', 'cobblestone', 'stone-axe', 'stone-pickaxe', 'stone-sword', 'stone-shovel', 'stone-hoe', 'furnace', 'smooth-stone', 'glass', 'lantern', 'chest', 'iron-ore', 'iron-ingot', 'iron-pickaxe', 'iron-axe', 'iron-shovel', 'iron-block', 'charcoal', 'stone-bricks', 'sandstone', 'charcoal-block', 'cut-sandstone', 'stone-tiles', 'dark-log', 'dark-leaves', 'dark-planks', 'wool', 'raw-mutton', 'cooked-mutton', 'rotten-flesh', 'bed', 'raw-chicken', 'feather', 'raw-beef', 'leather', 'iron-sword', 'boss-emblem'][item] ?? 'empty'
}

function renderChest(): void {
  const stacks = game?.chestView ?? []
  document.querySelectorAll<HTMLElement>('[data-chest-slot]').forEach(slot => {
    const stack = stacks[Number(slot.dataset.chestSlot)] ?? null
    setDurability(slot, stack)
    slot.querySelector<HTMLElement>('.slot-color')!.className = `slot-color ${stack ? itemClass(stack.item) : 'empty'}`
    slot.querySelector<HTMLElement>('.slot-count')!.textContent = visibleStackCount(stack)
    slot.title = stack ? stackLabel(stack) : 'Empty chest slot'
  })
}

function stackLabel(stack: ItemStack): string {
  return `${ITEMS[stack.item].name} ×${stack.count}${stack.durability === undefined ? '' : ` · Durability ${stack.durability}/${maxToolDurability(stack.item)}`}`
}

function visibleStackCount(stack: ItemStack | null): string {
  return stack && ITEMS[stack.item].maxStack > 1 ? String(stack.count) : ''
}

function showItemTooltip(target: EventTarget | null, x: number, y: number): void {
  const item = target instanceof Element ? target.closest<HTMLElement>('[data-inventory-slot], [data-craft-slot], [data-chest-slot], [data-recipe], [data-smelt], .pattern-cell, #craft-output') : null
  const label = item?.getAttribute('title')
  if (!inventoryOpen || !item || !label || !inventoryPanel.contains(item) || item.closest('[hidden]')) {
    itemTooltip.hidden = true
    return
  }
  itemTooltip.textContent = label
  itemTooltip.hidden = false
  const bounds = itemTooltip.getBoundingClientRect()
  itemTooltip.style.left = `${Math.max(8, Math.min(x + 14, window.innerWidth - bounds.width - 8))}px`
  itemTooltip.style.top = `${Math.max(8, Math.min(y + 18, window.innerHeight - bounds.height - 8))}px`
}

function setDurability(element: HTMLElement, stack: ItemStack | null): void {
  element.classList.toggle('durable', stack?.durability !== undefined)
  if (stack?.durability !== undefined) element.style.setProperty('--durability', `${stack.durability / (maxToolDurability(stack.item) ?? 1) * 100}%`)
}

function showRecipe(id: RecipeId): void {
  const recipe = RECIPES.find(entry => entry.id === id)
  if (!recipe) return
  selectedRecipe = id
  const pattern = recipe.grid === 3 ? recipe.pattern : [recipe.pattern[0], recipe.pattern[1], null, recipe.pattern[2], recipe.pattern[3], null, null, null, null]
  craftingPattern.innerHTML = pattern.map(item => `<span class="pattern-cell${item ? '' : ' empty'}" title="${item ? ITEMS[item].name : 'Empty'}">${item ? `<span class="slot-color ${itemClass(item)}"></span>` : ''}</span>`).join('')
  craftingPattern.setAttribute('aria-label', `${recipe.name}: ${recipe.grid} by ${recipe.grid} recipe shown in nine boxes`)
  document.querySelectorAll<HTMLButtonElement>('[data-recipe]').forEach(button => {
    button.classList.toggle('selected', button.dataset.recipe === id)
    button.setAttribute('aria-pressed', String(button.dataset.recipe === id))
  })
  updateCrafting()
}

function showSmeltRecipe(id: SmeltRecipeId): void {
  const recipe = SMELT_RECIPES.find(entry => entry.id === id)
  if (!recipe) return
  selectedSmeltRecipe = id
  const pattern: Array<ItemId | null> = [null, recipe.input, null, null, null, null, null, ItemId.Planks, null]
  craftingPattern.innerHTML = pattern.map(item => `<span class="pattern-cell${item ? '' : ' empty'}" title="${item ? ITEMS[item].name : 'Empty'}">${item ? `<span class="slot-color ${itemClass(item)}"></span>` : ''}</span>`).join('')
  craftingPattern.setAttribute('aria-label', `${recipe.name}: ${ITEMS[recipe.input].name} plus fuel`)
  document.querySelectorAll<HTMLButtonElement>('[data-smelt]').forEach(button => {
    button.classList.toggle('selected', button.dataset.smelt === id)
    button.setAttribute('aria-pressed', String(button.dataset.smelt === id))
  })
  updateCrafting()
}

function setCraftingMode(mode: 'recipes' | 'manual' | 'smelting'): void {
  craftingMode = mode
  craftingSection.classList.toggle('manual-mode', mode === 'manual')
  craftingSection.classList.toggle('smelting-mode', mode === 'smelting')
  craftingStageLabel.textContent = mode === 'recipes' ? 'Recipe preview' : mode === 'manual' ? 'Manual ingredients' : 'Input and fuel'
  recipeModeButton.classList.toggle('active', mode === 'recipes')
  manualModeButton.classList.toggle('active', mode === 'manual')
  smeltModeButton.classList.toggle('active', mode === 'smelting')
  recipeModeButton.setAttribute('aria-pressed', String(mode === 'recipes'))
  manualModeButton.setAttribute('aria-pressed', String(mode === 'manual'))
  smeltModeButton.setAttribute('aria-pressed', String(mode === 'smelting'))
  craftingFeedback.textContent = mode === 'smelting' ? 'Select a product, then click its output to smelt.' : mode === 'manual' ? 'Place ingredients in the grid, then click the output.' : 'Select a product, then click its output to craft.'
  if (mode === 'recipes') showRecipe(selectedRecipe)
  if (mode === 'smelting') showSmeltRecipe(selectedSmeltRecipe)
  updateCrafting()
  updateRecipeVisibility()
}

function updateCrafting(view?: HotbarView): void {
  if (view) {
    document.querySelectorAll<HTMLElement>('[data-craft-slot]').forEach(slot => {
      const index = Number(slot.dataset.craftSlot)
      const stack = view.crafting[index] ?? (view.cursorSource === index + 32 ? view.cursor : null)
      slot.classList.toggle('holding-source', view.cursorSource === index + 32)
      setDurability(slot, stack)
      slot.querySelector<HTMLElement>('.slot-color')!.className = `slot-color ${stack ? itemClass(stack.item) : 'empty'}`
      slot.querySelector<HTMLElement>('.slot-count')!.textContent = visibleStackCount(stack)
      slot.title = stack ? stackLabel(stack) : 'Empty crafting slot'
    })
  }
  const recipe = craftingMode === 'recipes' ? RECIPES.find(entry => entry.id === selectedRecipe) : craftingMode === 'manual' ? game?.craftingPreview(craftingStation) : undefined
  const smelt = craftingMode === 'smelting' ? SMELT_RECIPES.find(entry => entry.id === selectedSmeltRecipe) : undefined
  const available = craftingMode === 'recipes' ? (game?.canCraftRecipe(selectedRecipe) ?? false) : craftingMode === 'smelting' ? (game?.canSmeltRecipe(selectedSmeltRecipe) ?? false) : !!recipe
  const outputItem = smelt?.output ?? recipe?.output.item
  const outputCount = smelt ? smelt.outputCount : recipe?.output.count
  const outputName = smelt?.name ?? recipe?.name
  craftOutput.classList.toggle('unavailable', !available)
  craftOutput.setAttribute('aria-label', outputName ? `${outputName}, ${available ? 'ready to take' : 'missing ingredients, fuel, or space'}` : 'No matching recipe')
  craftOutput.querySelector<HTMLElement>('.slot-color')!.className = `slot-color ${outputItem ? itemClass(outputItem) : 'empty'}`
  craftOutput.querySelector<HTMLElement>('.slot-count')!.textContent = outputCount ? String(outputCount) : ''
  craftOutput.title = outputName ? `${outputName} ×${outputCount}${available ? ' · Click to take' : ' · Missing ingredients, fuel, or space'}` : 'No matching recipe'
  if (view && showAvailableOnly) updateRecipeVisibility()
}

function closeInventoryAndResume(): void {
  game?.closeInventory()
  inventoryOpen = false
  tooltipPointer = null
  itemTooltip.hidden = true
  chestOpen = false
  app!.classList.remove('inventory-open')
  app!.classList.remove('chest-open')
  inventoryPanel.setAttribute('aria-hidden', 'true')
  game?.requestStart()
}

function hideWelcome(): void {
  window.clearTimeout(welcomeTimer)
  welcomeTimer = 0
  welcomeMessage.classList.remove('visible')
}

function showWelcome(): void {
  hideWelcome()
  welcomeMessage.classList.add('visible')
  welcomeTimer = window.setTimeout(hideWelcome, 10_000)
}

function start(seed: string): void {
  hideWelcome()
  try {
    game?.dispose()
    game = undefined
    chestOpen = false
    app!.classList.remove('chest-open')
    app!.classList.remove('playing')
    game = new Game(
      viewport,
      seed,
      (active) => {
        app!.classList.toggle('playing', active)
        if (!active && game) summary.textContent = game.summary
        if (active) {
          hideWelcome()
          inventoryOpen = false
          app!.classList.remove('inventory-open')
          inventoryPanel.setAttribute('aria-hidden', 'true')
          hasPlayed = true
          play.textContent = 'Resume world →'
          summary.textContent = game?.summary ?? ''
          summary.classList.remove('error')
        }
      },
      (status) => {
        coordinates.textContent = status
        if (status.startsWith('Pointer lock was blocked')) {
          summary.textContent = status
          summary.classList.add('error')
        }
      },
      (view) => {
        document.querySelectorAll<HTMLElement>('.palette-slot').forEach((slot) => {
          const index = Number(slot.dataset.slot)
          const stack = view.slots[index]
          slot.classList.toggle('selected', index === view.selected)
          setDurability(slot, stack)
          slot.querySelector<HTMLElement>('.slot-color')!.className = `slot-color ${stack ? itemClass(stack.item) : 'empty'}`
          slot.querySelector<HTMLElement>('.slot-count')!.textContent = visibleStackCount(stack)
          slot.title = stack ? stackLabel(stack) : `Empty slot ${index + 1}`
        })
        document.querySelectorAll<HTMLElement>('[data-inventory-slot]').forEach((slot) => {
          const index = Number(slot.dataset.inventorySlot)
          const actualStack = index < 8 ? view.slots[index] : view.inventory[index - 8]
          const stack = actualStack ?? (view.cursorSource === index ? view.cursor : null)
          slot.classList.toggle('holding-source', view.cursorSource === index)
          setDurability(slot, stack)
          slot.querySelector<HTMLElement>('.slot-color')!.className = `slot-color ${stack ? itemClass(stack.item) : 'empty'}`
          slot.querySelector<HTMLElement>('.slot-count')!.textContent = visibleStackCount(stack)
          slot.title = stack ? stackLabel(stack) : 'Empty slot'
        })
        cursorStack.classList.toggle('visible', view.cursor !== null)
        cursorStack.querySelector<HTMLElement>('.slot-color')!.className = `slot-color ${view.cursor ? itemClass(view.cursor.item) : 'empty'}`
        cursorStack.querySelector<HTMLElement>('b')!.textContent = view.cursor ? stackLabel(view.cursor) : ''
        updateCrafting(view)
      },
      (station) => {
        recipeStation = station
        recipeSearch.value = ''
        showAvailableOnly = false
        availableOnlyButton.setAttribute('aria-pressed', 'false')
        chestOpen = station === 'chest'
        app!.classList.toggle('chest-open', chestOpen)
        inventoryTitle.textContent = chestOpen ? 'Chest & inventory' : 'Inventory & crafting'
        inventoryHelp.textContent = chestOpen ? 'Move items between your inventory and this chest. All items stay with this chest after reload.' : 'Choose a product icon to see its recipe, then click the output square to craft or smelt. Hover icons for names. Use Manual grid to place ingredients yourself.'
        chestFeedback.textContent = ''
        if (chestOpen) renderChest()
        craftingStation = station === 'workbench' ? 3 : 2
        craftingInput.classList.toggle('personal', craftingStation === 2)
        craftingTitle.textContent = station === 'workbench' ? 'Workbench crafting · 3×3' : station === 'furnace' ? 'Furnace nearby · smelting' : 'Personal crafting · 2×2'
        smeltModeButton.hidden = station !== 'furnace'
        updateRecipeVisibility()
        showRecipe(station === 'workbench' ? RecipeId.WoodenPickaxe : RecipeId.Planks)
        setCraftingMode(station === 'furnace' ? 'smelting' : 'recipes')
        inventoryOpen = true
        app!.classList.add('inventory-open')
        inventoryPanel.setAttribute('aria-hidden', 'false')
      },
      (progress, duration) => {
        const percentage = Math.round(progress * 100)
        mineProgress.classList.toggle('active', progress > 0)
        mineProgress.setAttribute('aria-valuenow', String(percentage))
        mineProgress.setAttribute('aria-valuetext', progress > 0 ? `${percentage}% of ${duration.toFixed(2)} seconds` : 'Idle')
        mineProgress.dataset.durationSeconds = duration.toFixed(2)
        mineProgress.querySelector<HTMLElement>('span')!.style.width = `${percentage}%`
      },
      (health, maximum, visible) => {
        bossBar.hidden = !visible
        bossBar.setAttribute('aria-valuenow', String(health))
        bossFill.style.width = `${health / maximum * 100}%`
        bossHealth.textContent = `${health} / ${maximum}`
      },
      (health, hunger) => {
        healthBar.setAttribute('aria-valuenow', String(health))
        healthFill.style.width = `${health * 5}%`
        healthValue.textContent = `${health} / 20`
        hungerBar.setAttribute('aria-valuenow', String(hunger))
        hungerFill.style.width = `${hunger * 5}%`
        hungerValue.textContent = `${hunger} / 20`
      },
    )
    summary.textContent = game.summary
    summary.classList.remove('error')
    showWelcome()
  } catch (error) {
    console.error(error)
    summary.textContent = 'Unable to start the 3D view. Check that WebGL is available and reload.'
    summary.classList.add('error')
  }
}

form.addEventListener('submit', (event) => {
  event.preventDefault()
  const seed = seedInput.value.trim() || 'chipotle-bowl'
  seedInput.value = seed
  hasPlayed = false
  play.textContent = 'Enter world →'
  start(seed)
})

play.addEventListener('click', () => {
  hideWelcome()
  game?.requestStart()
  if (!game && !hasPlayed) summary.textContent = 'World is unavailable. Reload to try again.'
})
welcomeEnter.addEventListener('click', () => {
  hideWelcome()
  game?.requestStart()
})
window.addEventListener('keydown', (event) => {
  if (event.code !== 'Escape' || !welcomeMessage.classList.contains('visible')) return
  event.preventDefault()
  event.stopImmediatePropagation()
  hideWelcome()
}, { capture: true })

inventoryClose.addEventListener('click', closeInventoryAndResume)
recipeModeButton.addEventListener('click', () => setCraftingMode('recipes'))
manualModeButton.addEventListener('click', () => setCraftingMode('manual'))
smeltModeButton.addEventListener('click', () => setCraftingMode('smelting'))
recipeSearch.addEventListener('input', updateRecipeVisibility)
availableOnlyButton.addEventListener('click', () => {
  showAvailableOnly = !showAvailableOnly
  availableOnlyButton.setAttribute('aria-pressed', String(showAvailableOnly))
  updateRecipeVisibility()
})
inventoryPanel.addEventListener('contextmenu', event => event.preventDefault())
inventoryPanel.addEventListener('pointermove', event => {
  tooltipPointer = { x: event.clientX, y: event.clientY }
  showItemTooltip(event.target, event.clientX, event.clientY)
})
inventoryPanel.addEventListener('pointerleave', () => { tooltipPointer = null; itemTooltip.hidden = true })
inventoryPanel.addEventListener('scroll', () => {
  itemTooltip.hidden = true
  requestAnimationFrame(() => {
    if (tooltipPointer) showItemTooltip(document.elementFromPoint(tooltipPointer.x, tooltipPointer.y), tooltipPointer.x, tooltipPointer.y)
  })
}, true)
inventoryPanel.addEventListener('focusin', event => {
  if (!(event.target instanceof HTMLElement)) return
  const bounds = event.target.getBoundingClientRect()
  showItemTooltip(event.target, bounds.right, bounds.top)
})
inventoryPanel.addEventListener('focusout', () => { itemTooltip.hidden = true })
inventoryPanel.addEventListener('mousedown', (event) => {
  const slot = (event.target as HTMLElement).closest<HTMLElement>('[data-inventory-slot], [data-craft-slot], [data-chest-slot]')
  if (!slot || (event.button !== 0 && event.button !== 2)) return
  event.preventDefault()
  if (chestOpen) {
    const one = event.button === 2
    const moved = slot.dataset.chestSlot !== undefined
      ? game?.transferFromChest(Number(slot.dataset.chestSlot), one)
      : slot.dataset.inventorySlot !== undefined && game?.transferToChest(Number(slot.dataset.inventorySlot), one)
    chestFeedback.textContent = moved ? 'Items moved.' : 'No items moved; check the source slot and available space.'
    renderChest()
    return
  }
  cursorStack.style.transform = `translate(${event.clientX + 16}px, ${event.clientY + 16}px)`
  game?.clickInventorySlot(slot.dataset.craftSlot === undefined ? Number(slot.dataset.inventorySlot) : Number(slot.dataset.craftSlot) + 32, event.button === 2 ? 'right' : 'left')
  showItemTooltip(slot, event.clientX, event.clientY)
})
inventoryPanel.addEventListener('click', (event) => {
  if ((event.target as HTMLElement).closest('#craft-output')) {
    const crafted = craftingMode === 'recipes' ? (game?.craftRecipe(selectedRecipe) ?? false) : craftingMode === 'smelting' ? (game?.smeltRecipe(selectedSmeltRecipe) ?? false) : (game?.takeCraftingOutput(craftingStation) ?? false)
    craftingFeedback.textContent = crafted
      ? craftingMode === 'smelting' ? 'Smelted the shown result.' : 'Crafted the shown result.'
      : craftingMode === 'smelting' ? 'Missing input, fuel, inventory space, or a nearby furnace.' : 'Missing ingredients, inventory space, or a nearby workbench.'
    updateCrafting()
    return
  }
  const smeltButton = (event.target as HTMLElement).closest<HTMLButtonElement>('[data-smelt]')
  if (smeltButton) {
    setCraftingMode('smelting')
    showSmeltRecipe(smeltButton.dataset.smelt as SmeltRecipeId)
    craftingFeedback.textContent = smeltButton.dataset.smelt === SmeltRecipeId.IronIngot
      ? 'Find iron ore at Y 2–15. Mine it with a stone or iron pickaxe, then click the output to smelt.'
      : 'Click the output square to smelt the selected product.'
    return
  }
  const button = (event.target as HTMLElement).closest<HTMLButtonElement>('[data-recipe]')
  if (!button) return
  setCraftingMode('recipes')
  showRecipe(button.dataset.recipe as RecipeId)
  craftingFeedback.textContent = 'Click the output square to craft the selected product.'
})
window.addEventListener('mousemove', (event) => {
  if (!inventoryOpen) return
  cursorStack.style.transform = `translate(${event.clientX + 16}px, ${event.clientY + 16}px)`
})
window.addEventListener('keydown', (event) => {
  if (!inventoryOpen || (event.code !== 'KeyE' && event.code !== 'Escape')) return
  if (event.code === 'KeyE' && event.target instanceof HTMLElement && event.target.closest('input, textarea, [contenteditable="true"]')) return
  event.preventDefault()
  closeInventoryAndResume()
})

start(seedInput.value)
