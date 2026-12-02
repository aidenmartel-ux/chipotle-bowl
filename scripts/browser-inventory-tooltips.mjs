import { chromium } from 'playwright-core'

const url = process.env.CHIPOTLE_QA_URL ?? 'http://127.0.0.1:4173'
const browser = await chromium.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: true,
  args: ['--enable-webgl', '--ignore-gpu-blocklist'] })
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } })
const errors = []
page.on('pageerror', error => errors.push(error.message))
page.on('console', message => { if (message.type() === 'error') errors.push(message.text()) })

try {
  const seed = 'tooltip-qa'
  const slots = Array(8).fill(null)
  slots[0] = { item: 40, count: 4 }
  const inventory = Array(24).fill(null)
  inventory[0] = { item: 43, count: 2 }
  const save = { version: 1, seed, terrainVersion: 3, edits: [], drops: [], chests: [], worldTimeSeconds: 400,
    inventory: { slots, inventory, crafting: Array(9).fill(null), cursor: null, cursorSource: null, selected: 0 },
    player: { x: 0.5, y: 18, z: 0.5, yaw: 0, pitch: 0 } }
  await page.addInitScript(({ key, payload }) => {
    if (sessionStorage.getItem('tooltip-fixture')) return
    localStorage.setItem(key, payload)
    sessionStorage.setItem('tooltip-fixture', '1')
  }, { key: `chipotle-bowl:save:v1:${seed}`, payload: JSON.stringify(save) })
  await page.goto(url, { waitUntil: 'networkidle' })
  await page.locator('#seed').fill(seed)
  await page.locator('#seed-form button').click()
  await page.locator('#play').click()
  await page.waitForFunction(() => document.pointerLockElement instanceof HTMLCanvasElement)
  await page.keyboard.press('KeyE')
  await page.locator('#inventory-panel').waitFor({ state: 'visible' })

  const tooltip = page.locator('#item-tooltip')
  const held = page.locator('[data-inventory-slot="0"]')
  await held.hover()
  if (!await tooltip.isVisible() || !await tooltip.innerText().then(text => text.includes('Tablones sombríos ×4'))) {
    throw new Error(`Hotbar inventory tooltip missing: ${await tooltip.innerText()}`)
  }
  await held.dispatchEvent('mousedown', { button: 0, clientX: 600, clientY: 600 })
  if (!await tooltip.innerText().then(text => text.includes('Tablones sombríos ×4'))) {
    throw new Error('Held source item lost its name after click')
  }
  await page.locator('[data-inventory-slot="8"]').hover()
  if (!await tooltip.innerText().then(text => text.includes('Cordero cocido ×2'))) {
    throw new Error(`Inventory item tooltip missing after moving the mouse: ${await tooltip.innerText()}`)
  }
  await page.locator('[data-recipe="planks"]').hover()
  if (!await tooltip.innerText().then(text => text.includes('Tablones'))) throw new Error('Recipe icon tooltip missing')
  await page.locator('.pattern-cell').first().hover()
  if (!await tooltip.isVisible() || !await tooltip.innerText()) throw new Error('Recipe ingredient tooltip missing')
  await page.mouse.move(0, 0)
  if (await tooltip.isVisible()) throw new Error('Tooltip remained visible after leaving inventory')
  if (errors.length) throw new Error(`Browser errors: ${errors.join(' | ')}`)
  console.log(JSON.stringify({ inventoryNames: true, heldSourceName: true, recipeNames: true, errors }))
} finally {
  await browser.close()
}
