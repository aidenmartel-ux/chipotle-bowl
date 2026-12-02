import { chromium } from 'playwright-core'

const url = process.env.CHIPOTLE_QA_URL ?? 'http://127.0.0.1:4173'
const executablePath = process.env.CHIPOTLE_CHROME_PATH ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
const browser = await chromium.launch({
  executablePath,
  headless: true,
  args: ['--enable-webgl', '--ignore-gpu-blocklist'],
})

const page = await browser.newPage({ viewport: { width: 1280, height: 720 } })
const pageErrors = []
const consoleErrors = []
page.on('pageerror', error => pageErrors.push(error.message))
page.on('console', message => {
  if (message.type() === 'error') consoleErrors.push(message.text())
})

function position(status) {
  const match = status.match(/X (-?\d+\.\d+) · Y (-?\d+\.\d+) · Z (-?\d+\.\d+)/)
  if (!match) throw new Error(`Could not parse player status: ${status}`)
  return { x: Number(match[1]), y: Number(match[2]), z: Number(match[3]) }
}

function distance2d(a, b) {
  return Math.hypot(a.x - b.x, a.z - b.z)
}

try {
  await page.goto(url, { waitUntil: 'networkidle' })
  await page.locator('canvas').waitFor({ state: 'visible' })
  const startup = await page.evaluate(() => {
    const mark = name => performance.getEntriesByName(name, 'mark').at(-1)?.startTime
    return {
      terrainMs: Math.round(mark('chipotle-terrain-ready') - mark('chipotle-game-start')),
      meshingMs: Math.round(mark('chipotle-meshes-ready') - mark('chipotle-terrain-ready')),
      totalMs: Math.round(mark('chipotle-game-ready') - mark('chipotle-game-start')),
    }
  })
  if (Object.values(startup).some(value => !Number.isFinite(value))) throw new Error(`Missing startup timing marks: ${JSON.stringify(startup)}`)
  const canvasCount = await page.locator('canvas').count()
  if (canvasCount !== 1) throw new Error(`Expected one canvas, found ${canvasCount}`)
  const webgl = await page.locator('canvas').evaluate(canvas => Boolean(canvas.getContext('webgl2') || canvas.getContext('webgl')))
  if (!webgl) throw new Error('Chrome did not create a WebGL context')

  await page.locator('#play').click()
  await page.waitForFunction(() => document.pointerLockElement instanceof HTMLCanvasElement, undefined, { timeout: 5000 })
  await page.waitForTimeout(350)
  const start = position(await page.locator('#coordinates').innerText())

  await page.keyboard.down('KeyW')
  await page.waitForTimeout(500)
  await page.keyboard.up('KeyW')
  await page.waitForTimeout(700)
  const walked = position(await page.locator('#coordinates').innerText())
  if (distance2d(start, walked) < 0.5) throw new Error(`Forward input did not move the player: ${JSON.stringify({ start, walked })}`)

  await page.keyboard.down('Space')
  try {
    await page.waitForFunction(y => {
      const current = Number(document.querySelector('#coordinates')?.textContent?.match(/Y (-?\d+\.\d+)/)?.[1])
      return current > y + 0.05
    }, walked.y, { timeout: 3000 })
  } finally {
    await page.keyboard.up('Space')
  }
  const jumping = position(await page.locator('#coordinates').innerText())
  if (jumping.y <= walked.y + 0.05) throw new Error(`Jump input did not raise the player: ${JSON.stringify({ walked, jumping })}`)
  await page.waitForTimeout(1100)
  const landed = position(await page.locator('#coordinates').innerText())
  if (Math.abs(landed.y - walked.y) > 0.15) throw new Error(`Gravity did not return the player to the surface: ${JSON.stringify({ walked, landed })}`)

  const box = await page.locator('canvas').boundingBox()
  if (!box) throw new Error('Canvas has no bounding box')
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
  await page.mouse.move(box.x + box.width / 2, box.y + box.height - 4, { steps: 8 })
  await page.mouse.move(box.x + box.width / 2, box.y + 4)
  await page.mouse.move(box.x + box.width / 2, box.y + box.height - 4, { steps: 8 })
  await page.waitForTimeout(100)
  await page.locator('canvas').dispatchEvent('mousedown', { button: 0 })
  await page.waitForFunction(() => Number(document.querySelector('#mine-progress')?.getAttribute('aria-valuenow')) > 0, undefined, { timeout: 10000 })
  const handDuration = Number(await page.locator('#mine-progress').getAttribute('data-duration-seconds'))
  if (!Number.isFinite(handDuration) || handDuration <= 0) throw new Error(`Mining bar did not show a valid hand duration: ${handDuration}`)
  if (await page.locator('#mine-progress').innerText() !== '') throw new Error('Mining bar exposed a visible hit or time count')
  await page.waitForFunction(() => JSON.parse(localStorage.getItem('chipotle-bowl:save:v1:chipotle-bowl') ?? '{}').edits?.length > 0, undefined, { timeout: 15000 })
  await page.locator('canvas').dispatchEvent('mouseup', { button: 0 })
  await page.keyboard.down('KeyW')
  try {
    await page.waitForFunction(() => document.querySelector('.palette-slot .slot-count')?.textContent === '1', undefined, { timeout: 5000 })
  } finally {
    await page.keyboard.up('KeyW')
  }
  const collectedCount = await page.locator('.slot-count').first().innerText()
  if (collectedCount !== '1') {
    const state = await page.evaluate(() => JSON.parse(localStorage.getItem('chipotle-bowl:save:v1:chipotle-bowl') ?? '{}'))
    throw new Error(`Mining/pickup did not produce one hotbar item: ${JSON.stringify({ collectedCount, status: await page.locator('#coordinates').innerText(), edits: state.edits, drops: state.drops })}`)
  }

  await page.keyboard.press('KeyE')
  await page.waitForFunction(() => document.pointerLockElement === null)
  await page.locator('#inventory-panel').waitFor({ state: 'visible' })
  const panelBounds = await page.locator('#inventory-panel').evaluate(panel => ({ top: panel.getBoundingClientRect().top, bottom: panel.getBoundingClientRect().bottom, scrollHeight: panel.scrollHeight, clientHeight: panel.clientHeight }))
  if (panelBounds.top < 0 || panelBounds.bottom > 720 || panelBounds.scrollHeight > panelBounds.clientHeight && panelBounds.clientHeight < 500) throw new Error(`Inventory panel is clipped: ${JSON.stringify(panelBounds)}`)
  const iconFiles = ['grass', 'dirt', 'stone', 'sand', 'log', 'leaves', 'planks', 'stick', 'wooden-axe', 'wooden-pickaxe', 'wooden-sword', 'wooden-shovel', 'wooden-hoe', 'workbench']
  for (const file of iconFiles) {
    const response = await page.request.get(`${url}/assets/items/${file}.png`)
    if (!response.ok() || !response.headers()['content-type']?.includes('image/png')) throw new Error(`Missing item icon: ${file}`)
  }
  const svgIcons = ['cobblestone', 'furnace', 'smooth-stone', 'glass', 'lantern', 'chest', 'iron-ore', 'iron-ingot', 'iron-block', 'charcoal', 'stone-bricks', 'sandstone', 'charcoal-block', 'cut-sandstone', 'stone-tiles', 'dark-log', 'dark-leaves', 'dark-planks', 'wool', 'raw-mutton', 'cooked-mutton', 'rotten-flesh', 'bed', 'raw-chicken', 'feather', 'raw-beef', 'leather', 'boss-emblem']
  for (const file of svgIcons) {
    const response = await page.request.get(`${url}/assets/items/${file}.svg`)
    if (!response.ok() || !response.headers()['content-type']?.includes('image/svg+xml')) throw new Error(`Missing item icon: ${file}`)
  }
  for (const kind of ['axe', 'pickaxe', 'sword', 'shovel', 'hoe']) {
    const icons = await page.evaluate(kind => {
      const wooden = document.querySelector(`.slot-color.${kind}`)
      const stone = document.querySelector(`.slot-color.stone-${kind}`)
      return [wooden, stone].map(icon => icon ? { image: getComputedStyle(icon).backgroundImage, filter: getComputedStyle(icon).filter } : null)
    }, kind)
    if (!icons[0] || !icons[1] || icons[0].image !== icons[1].image || icons[1].filter === 'none') throw new Error(`Stone ${kind} did not reuse the wooden silhouette with a stone palette: ${JSON.stringify(icons)}`)
  }
  for (const kind of ['axe', 'pickaxe', 'shovel', 'sword']) {
    const icons = await page.evaluate(kind => [document.querySelector(`.slot-color.${kind}`), document.querySelector(`.slot-color.iron-${kind}`)]
      .map(icon => icon ? { image: getComputedStyle(icon).backgroundImage, filter: getComputedStyle(icon).filter } : null), kind)
    if (!icons[0] || !icons[1] || icons[0].image !== icons[1].image || icons[1].filter === 'none') throw new Error(`Iron ${kind} did not reuse the base silhouette with a metal palette: ${JSON.stringify(icons)}`)
  }
  if (await page.locator('[data-recipe]').count() !== 30) throw new Error('Expected thirty crafting recipes')
  if (await page.locator('[data-recipe]:visible').count() !== 11) throw new Error('Personal crafting exposed table-only recipes')
  await page.locator('#recipe-search').focus()
  await page.keyboard.press('KeyE')
  if (await page.locator('#recipe-search').inputValue() !== 'e' || !await page.locator('#inventory-panel').isVisible()) {
    throw new Error('Typing E in recipe search closed the inventory')
  }
  await page.locator('#recipe-search').fill('crafting table')
  if (!await page.locator('[data-recipe="workbench"]').isVisible() ||
    await page.locator('[data-recipe="workbench"]').getAttribute('title') !== 'Mesa de trabajo' ||
    !await page.locator('[data-recipe="workbench"] .workbench').count()) {
    throw new Error('English crafting-table search did not reveal the Spanish-hover icon')
  }
  await page.locator('#recipe-search').fill('dark oak planks')
  if (!await page.locator('[data-recipe="dark-planks"]').isVisible()) throw new Error('English dark-oak search did not find the dark plank recipe')
  await page.locator('#recipe-search').fill('ARENISCA')
  if (await page.locator('[data-recipe]:visible').count() !== 2 || !await page.locator('[data-recipe="sandstone"]').isVisible()) throw new Error('Recipe search did not find sandstone by Spanish name')
  if (await page.locator('#recipe-results').innerText() !== '2 results') throw new Error('Recipe result count did not update')
  await page.locator('#available-only').click()
  if (await page.locator('[data-recipe]:visible').count() !== 0) throw new Error('Available-only filter showed a recipe without ingredients')
  await page.locator('#available-only').click()
  await page.locator('#recipe-search').fill('')
  if (await page.locator('[data-recipe="wooden-pickaxe"]').isVisible()) throw new Error('Pickaxe recipe was available without a workbench')
  if (await page.locator('.pattern-cell:visible').count() !== 9) throw new Error('Recipe preview did not show nine boxes')
  if (await page.locator('[data-recipe="planks"]').getAttribute('title') !== 'Tablones') throw new Error('Recipe icon did not expose its Spanish name on hover')
  if ((await page.locator('[data-recipe="planks"]').innerText()).trim() !== '') throw new Error('Recipe button showed text instead of only its icon')
  await page.locator('[data-recipe="planks"]').click()
  if (await page.locator('.palette-slot .slot-count').first().innerText() !== '1') throw new Error('Selecting a recipe spent inventory before output pickup')
  if (await page.locator('#craft-output .slot-count').innerText() !== '4') throw new Error('Selected plank recipe did not appear in the output square')
  await page.locator('#craft-output').click()
  if (await page.locator('#crafting-feedback').innerText() !== 'Missing ingredients, inventory space, or a nearby workbench.') {
    throw new Error('Failed crafting did not provide truthful feedback')
  }
  await page.locator('#manual-mode').click()
  if (await page.locator('[data-craft-slot]:visible').count() !== 4) throw new Error('Manual personal crafting grid did not show four slots')
  await page.locator('[data-inventory-slot="0"]').click()
  if (!await page.locator('[data-inventory-slot="0"]').evaluate(slot => slot.classList.contains('holding-source'))) {
    throw new Error('Picked inventory source was not highlighted')
  }
  await page.locator('#cursor-stack').waitFor({ state: 'visible' })
  await page.locator('[data-craft-slot="0"]').click()
  if (await page.locator('[data-craft-slot="0"] .slot-count').innerText() !== '1') throw new Error('Crafting grid did not accept an inventory item')
  if (await page.locator('#craft-output .slot-count').innerText() !== '') throw new Error('Unmatched crafting input showed an output')
  await page.locator('[data-craft-slot="0"]').click()
  await page.locator('[data-inventory-slot="0"]').click()
  await page.locator('[data-inventory-slot="0"]').click()
  await page.locator('[data-inventory-slot="8"]').click()
  const storedCount = await page.locator('[data-inventory-slot="8"] .slot-count').innerText()
  if (storedCount !== '1') throw new Error(`Inventory transfer failed; storage slot showed ${JSON.stringify(storedCount)}`)
  await page.locator('[data-inventory-slot="8"]').click()
  await page.locator('[data-inventory-slot="0"]').click()
  await page.keyboard.press('KeyE')
  try {
    await page.waitForFunction(() => document.pointerLockElement instanceof HTMLCanvasElement, undefined, { timeout: 5000 })
  } catch {
    const state = await page.evaluate(() => ({
      inventoryOpen: document.querySelector('#inventory-panel')?.getAttribute('aria-hidden') === 'false',
      pointerLock: document.pointerLockElement?.tagName ?? null,
      status: document.querySelector('#coordinates')?.textContent,
      summary: document.querySelector('#world-summary')?.textContent,
    }))
    throw new Error(`Inventory close did not resume pointer lock: ${JSON.stringify({ state, pageErrors, consoleErrors })}`)
  }
  await page.waitForTimeout(200)
  await page.keyboard.press('KeyE')
  await page.locator('#inventory-panel').waitFor({ state: 'visible' })
  await page.keyboard.press('Escape')
  await page.waitForFunction(() => document.pointerLockElement instanceof HTMLCanvasElement)

  const beforeReload = position(await page.locator('#coordinates').innerText())
  await page.reload({ waitUntil: 'networkidle' })
  await page.locator('canvas').waitFor({ state: 'visible' })
  if (await page.locator('.palette-slot .slot-count').first().innerText() !== '1') throw new Error('Collected inventory did not survive reload')
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('chipotle-bowl:save:v1:chipotle-bowl') ?? 'null'))
  if (!saved || saved.version !== 1 || saved.edits.length < 1) throw new Error('Mined world edit was not saved')
  const afterReload = position(await page.locator('#coordinates').innerText())
  if (distance2d(beforeReload, afterReload) > 0.2) throw new Error(`Player position did not survive reload: ${JSON.stringify({ beforeReload, afterReload })}`)
  await page.locator('#play').click()
  await page.waitForFunction(() => document.pointerLockElement instanceof HTMLCanvasElement)

  let placedCount = '1'
  for (let attempt = 0; attempt < 3 && placedCount !== ''; attempt++) {
    await page.keyboard.down('KeyS')
    await page.waitForTimeout(350)
    await page.keyboard.up('KeyS')
    await page.waitForTimeout(200)
    await page.locator('canvas').dispatchEvent('mousedown', { button: 2 })
    await page.waitForTimeout(250)
    placedCount = await page.locator('.slot-count').first().innerText()
  }
  if (placedCount !== '') throw new Error(`Placement did not consume the collected item: ${JSON.stringify({ placedCount, status: await page.locator('#coordinates').innerText() })}`)

  // Headless DevTools input cannot invoke Chrome's privileged Escape-to-unlock action.
  // Exercise the same real pointerlockchange path through the browser API instead.
  await page.evaluate(() => document.exitPointerLock())
  await page.waitForFunction(() => document.pointerLockElement === null, undefined, { timeout: 3000 })
  if (await page.locator('#app').evaluate(app => app.classList.contains('playing'))) {
    throw new Error('Pause UI stayed in playing state after pointer lock was released')
  }
  await page.locator('#play').click()
  await page.waitForFunction(() => document.pointerLockElement instanceof HTMLCanvasElement, undefined, { timeout: 3000 })

  const traversalContext = await browser.newContext({ viewport: { width: 1280, height: 720 } })
  const traversalPage = await traversalContext.newPage()
  await traversalPage.goto(url, { waitUntil: 'networkidle' })
  await traversalPage.locator('canvas').waitFor({ state: 'visible' })
  await traversalPage.locator('#play').click()
  await traversalPage.waitForFunction(() => document.pointerLockElement instanceof HTMLCanvasElement)
  await traversalPage.keyboard.down('KeyW')
  await traversalPage.waitForTimeout(6000)
  await traversalPage.keyboard.up('KeyW')
  const traversalStatus = await traversalPage.locator('#coordinates').innerText()
  const streamed = position(traversalStatus)
  const generatedChunks = Number(traversalStatus.match(/(\d+) chunks/)?.[1])
  if (streamed.z > -0.5 || !Number.isFinite(generatedChunks) || generatedChunks <= 16) throw new Error(`World did not stream across the starting chunk edge: ${JSON.stringify({ streamed, generatedChunks, traversalStatus })}`)
  await traversalContext.close()

  const farEdges = []
  for (const side of [-1, 1]) {
    const edgeContext = await browser.newContext({ viewport: { width: 1280, height: 720 } })
    const edgePage = await edgeContext.newPage()
    const edgeErrors = []
    edgePage.on('pageerror', error => edgeErrors.push(error.message))
    const edgeSave = structuredClone(saved)
    edgeSave.edits = []
    edgeSave.drops = []
    edgeSave.player = { x: side * 254.5, y: 45, z: 0.5, yaw: side < 0 ? Math.PI / 2 : -Math.PI / 2, pitch: 0 }
    await edgePage.addInitScript(({ key, payload }) => localStorage.setItem(key, payload), {
      key: 'chipotle-bowl:save:v1:chipotle-bowl', payload: JSON.stringify(edgeSave),
    })
    await edgePage.goto(url, { waitUntil: 'networkidle' })
    await edgePage.locator('#play').click()
    await edgePage.waitForFunction(() => document.pointerLockElement instanceof HTMLCanvasElement)
    await edgePage.keyboard.down('KeyW')
    await edgePage.waitForTimeout(1200)
    await edgePage.keyboard.up('KeyW')
    const edgeStatus = await edgePage.locator('#coordinates').innerText()
    const edgePosition = position(edgeStatus)
    if (side * edgePosition.x < 255.5 || side * edgePosition.x > 255.71 || !edgeStatus.includes('World edge') || edgeErrors.length) throw new Error(`World edge did not stop and inform the player safely: ${JSON.stringify({ side, edgePosition, edgeStatus, edgeErrors })}`)
    farEdges.push(edgePosition)
    await edgeContext.close()
  }

  const toolContext = await browser.newContext({ viewport: { width: 1280, height: 720 } })
  const toolPage = await toolContext.newPage()
  const toolErrors = []
  toolPage.on('pageerror', error => toolErrors.push(error.message))
  const toolSave = structuredClone(saved)
  toolSave.edits = []
  toolSave.drops = []
  toolSave.player = { x: start.x, y: start.y, z: start.z, yaw: 0, pitch: 0 }
  toolSave.inventory = {
    slots: [{ item: 12, count: 1, durability: 20 }, ...Array(7).fill(null)],
    inventory: Array(24).fill(null), crafting: Array(9).fill(null),
    cursor: null, cursorSource: null, selected: 0,
  }
  await toolPage.addInitScript(({ key, payload }) => {
    if (sessionStorage.getItem('tool-fixture')) return
    localStorage.setItem(key, payload)
    sessionStorage.setItem('tool-fixture', '1')
  }, { key: 'chipotle-bowl:save:v1:chipotle-bowl', payload: JSON.stringify(toolSave) })
  await toolPage.goto(url, { waitUntil: 'networkidle' })
  await toolPage.locator('canvas').waitFor({ state: 'visible' })
  if (!await toolPage.locator('.palette-slot').first().getAttribute('title').then(title => title?.includes('Durability 20/60'))) throw new Error('Saved tool durability was not shown')
  if (await toolPage.locator('.palette-slot .slot-count').first().innerText() !== '') throw new Error('A single tool showed a redundant visible count')
  await toolPage.locator('#play').click()
  await toolPage.waitForFunction(() => document.pointerLockElement instanceof HTMLCanvasElement)
  const toolBox = await toolPage.locator('canvas').boundingBox()
  if (!toolBox) throw new Error('Tool test canvas has no bounding box')
  await toolPage.mouse.move(toolBox.x + toolBox.width / 2, toolBox.y + toolBox.height / 2)
  await toolPage.mouse.move(toolBox.x + toolBox.width / 2, toolBox.y + toolBox.height - 4, { steps: 8 })
  await toolPage.mouse.move(toolBox.x + toolBox.width / 2, toolBox.y + 4)
  await toolPage.mouse.move(toolBox.x + toolBox.width / 2, toolBox.y + toolBox.height - 4, { steps: 8 })
  await toolPage.locator('canvas').dispatchEvent('mousedown', { button: 0 })
  await toolPage.waitForFunction(() => Number(document.querySelector('#mine-progress')?.getAttribute('aria-valuenow')) > 0, undefined, { timeout: 10000 })
  const shovelDuration = Number(await toolPage.locator('#mine-progress').getAttribute('data-duration-seconds'))
  if (!Number.isFinite(shovelDuration) || shovelDuration >= handDuration) throw new Error(`Matching shovel did not speed up the mining bar: ${JSON.stringify({ handDuration, shovelDuration })}`)
  try {
    await toolPage.waitForFunction(() => {
      const match = document.querySelector('.palette-slot')?.getAttribute('title')?.match(/Durability (\d+)\/60/)
      return match && Number(match[1]) < 20
    }, undefined, { timeout: 10000 })
  } catch {
    const state = await toolPage.evaluate(() => JSON.parse(localStorage.getItem('chipotle-bowl:save:v1:chipotle-bowl') ?? '{}'))
    throw new Error(`Worn shovel did not mine a matching block: ${JSON.stringify({ status: await toolPage.locator('#coordinates').innerText(), progress: await toolPage.locator('#mine-progress').getAttribute('aria-valuenow'), edits: state.edits, slot: state.inventory?.slots?.[0], toolErrors })}`)
  }
  await toolPage.locator('canvas').dispatchEvent('mouseup', { button: 0 })
  const remainingDurability = Number((await toolPage.locator('.palette-slot').first().getAttribute('title'))?.match(/Durability (\d+)\/60/)?.[1])
  if (!Number.isFinite(remainingDurability) || remainingDurability < 1 || remainingDurability >= 20) throw new Error(`Unexpected remaining tool durability: ${remainingDurability}`)
  await toolPage.waitForFunction(expected => JSON.parse(localStorage.getItem('chipotle-bowl:save:v1:chipotle-bowl') ?? '{}').inventory?.slots?.[0]?.durability === expected, remainingDurability, { timeout: 5000 })
  await toolPage.reload({ waitUntil: 'networkidle' })
  if (!await toolPage.locator('.palette-slot').first().getAttribute('title').then(title => title?.includes(`Durability ${remainingDurability}/60`))) throw new Error('Worn tool durability did not survive reload')
  if (toolErrors.length) throw new Error(`Tool browser errors: ${JSON.stringify(toolErrors)}`)
  await toolContext.close()

  const stoneContext = await browser.newContext({ viewport: { width: 1280, height: 720 } })
  const stonePage = await stoneContext.newPage()
  const stoneSave = structuredClone(saved)
  stoneSave.edits = [[2, 18, 0, 8]]
  stoneSave.drops = []
  stoneSave.player = { x: 0.5, y: 18, z: 0.5, yaw: 0, pitch: 0 }
  stoneSave.inventory = {
    slots: [{ item: 15, count: 3 }, { item: 8, count: 2 }, ...Array(6).fill(null)],
    inventory: Array(24).fill(null), crafting: Array(9).fill(null),
    cursor: null, cursorSource: null, selected: 0,
  }
  await stonePage.addInitScript(({ key, payload }) => localStorage.setItem(key, payload), { key: 'chipotle-bowl:save:v1:chipotle-bowl', payload: JSON.stringify(stoneSave) })
  await stonePage.goto(url, { waitUntil: 'networkidle' })
  await stonePage.locator('#play').click()
  await stonePage.waitForFunction(() => document.pointerLockElement instanceof HTMLCanvasElement)
  await stonePage.keyboard.press('KeyE')
  await stonePage.locator('#inventory-panel').waitFor({ state: 'visible' })
  if (!await stonePage.locator('[data-recipe="stone-pickaxe"]').isVisible()) throw new Error('Stone pickaxe recipe was hidden beside a placed workbench')
  await stonePage.locator('[data-recipe="stone-pickaxe"]').click()
  if (await stonePage.locator('.pattern-cell:visible').count() !== 9) throw new Error('Stone recipe preview did not show nine boxes')
  if (await stonePage.locator('.pattern-cell .cobblestone').count() !== 3) throw new Error('Stone pickaxe pattern was not displayed')
  if (await stonePage.locator('.palette-slot .slot-count').first().innerText() !== '3') throw new Error('Selecting a stone recipe spent ingredients early')
  await stonePage.locator('#craft-output').click()
  const stoneSlots = await stonePage.locator('.palette-slot').evaluateAll(slots => slots.map(slot => slot.getAttribute('title')))
  if (!stoneSlots.some(title => title?.includes('Pico de piedra') && title.includes('Durability 132/132'))) throw new Error(`Stone recipe did not produce a full-durability tool: ${JSON.stringify(stoneSlots)}`)
  if (stoneSlots.some(title => title?.includes('Adoquín'))) throw new Error('Stone recipe failed to consume cobblestone')
  await stoneContext.close()

  const furnaceContext = await browser.newContext({ viewport: { width: 1280, height: 720 } })
  const furnacePage = await furnaceContext.newPage()
  const furnaceSave = structuredClone(saved)
  furnaceSave.edits = [[0, 19, -2, 10]]
  furnaceSave.drops = []
  furnaceSave.player = { x: 0.5, y: 18, z: 0.5, yaw: 0, pitch: 0 }
  furnaceSave.inventory = {
    slots: [{ item: 15, count: 1 }, { item: 4, count: 1 }, { item: 7, count: 2 }, { item: 8, count: 1 }, ...Array(4).fill(null)],
    inventory: Array(24).fill(null), crafting: Array(9).fill(null),
    cursor: null, cursorSource: null, selected: 0,
  }
  await furnacePage.addInitScript(({ key, payload }) => {
    if (sessionStorage.getItem('furnace-fixture')) return
    localStorage.setItem(key, payload)
    sessionStorage.setItem('furnace-fixture', '1')
  }, { key: 'chipotle-bowl:save:v1:chipotle-bowl', payload: JSON.stringify(furnaceSave) })
  await furnacePage.goto(url, { waitUntil: 'networkidle' })
  await furnacePage.locator('#play').click()
  await furnacePage.waitForFunction(() => document.pointerLockElement instanceof HTMLCanvasElement)
  await furnacePage.waitForTimeout(300)
  await furnacePage.locator('canvas').dispatchEvent('mousedown', { button: 2 })
  await furnacePage.locator('#inventory-panel').waitFor({ state: 'visible' })
  if (!await furnacePage.locator('#smelt-mode').isVisible() || await furnacePage.locator('[data-smelt]:visible').count() !== 6) throw new Error('Furnace did not expose six smelting choices')
  if (await furnacePage.locator('.pattern-cell .cobblestone').count() !== 1) throw new Error('Smooth-stone input was not previewed')
  await furnacePage.locator('#craft-output').click()
  let smeltedSlots = await furnacePage.locator('.palette-slot').evaluateAll(slots => slots.map(slot => slot.getAttribute('title')))
  if (!smeltedSlots.some(title => title?.includes('Piedra lisa'))) throw new Error(`Furnace did not produce smooth stone: ${JSON.stringify(smeltedSlots)}`)
  await furnacePage.locator('[data-smelt="glass"]').click()
  if (await furnacePage.locator('.pattern-cell .sand').count() !== 1) throw new Error('Glass input was not previewed')
  await furnacePage.locator('#craft-output').click()
  smeltedSlots = await furnacePage.locator('.palette-slot').evaluateAll(slots => slots.map(slot => slot.getAttribute('title')))
  if (!smeltedSlots.some(title => title?.includes('Vidrio')) || smeltedSlots.some(title => title?.includes('Tablones'))) throw new Error(`Furnace did not consume fuel and produce glass: ${JSON.stringify(smeltedSlots)}`)
  await furnacePage.locator('#recipe-mode').click()
  await furnacePage.locator('[data-recipe="lantern"]').click()
  if (!await furnacePage.locator('#craft-output').getAttribute('title').then(title => title?.includes('Farol'))) throw new Error('Lantern output was not previewed')
  await furnacePage.locator('#craft-output').click()
  smeltedSlots = await furnacePage.locator('.palette-slot').evaluateAll(slots => slots.map(slot => slot.getAttribute('title')))
  if (!smeltedSlots.some(title => title?.includes('Farol'))) throw new Error(`Lantern was not crafted from smelted outputs: ${JSON.stringify(smeltedSlots)}`)
  await furnacePage.waitForFunction(() => {
    const slots = JSON.parse(localStorage.getItem('chipotle-bowl:save:v1:chipotle-bowl') ?? '{}').inventory?.slots ?? []
    return slots.some(slot => slot?.item === 24)
  }, undefined, { timeout: 5000 })
  await furnacePage.reload({ waitUntil: 'networkidle' })
  smeltedSlots = await furnacePage.locator('.palette-slot').evaluateAll(slots => slots.map(slot => slot.getAttribute('title')))
  if (!smeltedSlots.some(title => title?.includes('Farol'))) throw new Error(`Crafted lantern did not survive reload: ${JSON.stringify(smeltedSlots)}`)
  await furnaceContext.close()

  const chestContext = await browser.newContext({ viewport: { width: 1280, height: 720 } })
  const chestPage = await chestContext.newPage()
  const chestErrors = []
  chestPage.on('pageerror', error => chestErrors.push(error.message))
  const chestSave = structuredClone(saved)
  chestSave.edits = [[0, 19, -2, 14]]
  chestSave.drops = []
  chestSave.player = { x: 0.5, y: 18, z: 0.5, yaw: 0, pitch: 0 }
  chestSave.inventory = {
    slots: [{ item: 7, count: 5 }, ...Array(7).fill(null)],
    inventory: Array(24).fill(null), crafting: Array(9).fill(null),
    cursor: null, cursorSource: null, selected: 0,
  }
  await chestPage.addInitScript(({ key, payload }) => {
    if (sessionStorage.getItem('chest-fixture')) return
    localStorage.setItem(key, payload)
    sessionStorage.setItem('chest-fixture', '1')
  }, { key: 'chipotle-bowl:save:v1:chipotle-bowl', payload: JSON.stringify(chestSave) })
  await chestPage.goto(url, { waitUntil: 'networkidle' })
  await chestPage.locator('#play').click()
  await chestPage.waitForFunction(() => document.pointerLockElement instanceof HTMLCanvasElement)
  await chestPage.waitForTimeout(300)
  await chestPage.locator('canvas').dispatchEvent('mousedown', { button: 2 })
  await chestPage.locator('#chest-section').waitFor({ state: 'visible' })
  const chestPanel = await chestPage.locator('#inventory-panel').evaluate(panel => ({ top: panel.getBoundingClientRect().top, bottom: panel.getBoundingClientRect().bottom, scrollHeight: panel.scrollHeight, clientHeight: panel.clientHeight }))
  if (chestPanel.top < 0 || chestPanel.bottom > 720 || chestPanel.scrollHeight > chestPanel.clientHeight) throw new Error(`Chest workspace is clipped: ${JSON.stringify(chestPanel)}`)
  await chestPage.screenshot({ path: '/tmp/chipotle-chest-workspace.png' })
  await chestPage.locator('[data-inventory-slot="0"]').click()
  if (await chestPage.locator('[data-chest-slot="0"] .slot-count').innerText() !== '5') throw new Error('Chest deposit did not move the whole stack')
  if (await chestPage.locator('.palette-slot .slot-count').first().innerText() !== '') throw new Error('Chest deposit did not clear the player slot')
  await chestPage.waitForFunction(() => JSON.parse(localStorage.getItem('chipotle-bowl:save:v1:chipotle-bowl') ?? '{}').chests?.[0]?.slots?.[0]?.count === 5)
  await chestPage.locator('#inventory-close').click()
  await chestPage.waitForFunction(() => document.pointerLockElement instanceof HTMLCanvasElement)
  await chestPage.locator('canvas').dispatchEvent('mousedown', { button: 0 })
  await chestPage.waitForTimeout(1100)
  await chestPage.locator('canvas').dispatchEvent('mouseup', { button: 0 })
  const protectedSave = await chestPage.evaluate(() => JSON.parse(localStorage.getItem('chipotle-bowl:save:v1:chipotle-bowl') ?? '{}'))
  if (!protectedSave.edits?.some(edit => edit[0] === 0 && edit[1] === 19 && edit[2] === -2 && edit[3] === 14)) throw new Error('Mining a nonempty chest erased its block')
  await chestPage.reload({ waitUntil: 'networkidle' })
  await chestPage.locator('#play').click()
  await chestPage.waitForFunction(() => document.pointerLockElement instanceof HTMLCanvasElement)
  await chestPage.waitForTimeout(250)
  await chestPage.locator('canvas').dispatchEvent('mousedown', { button: 2 })
  await chestPage.locator('#chest-section').waitFor({ state: 'visible' })
  if (await chestPage.locator('[data-chest-slot="0"] .slot-count').innerText() !== '5') throw new Error('Chest contents did not survive reload')
  await chestPage.locator('[data-chest-slot="0"]').click()
  if (await chestPage.locator('.palette-slot .slot-count').first().innerText() !== '5') throw new Error('Chest withdrawal did not restore the player stack')
  if (chestErrors.length) throw new Error(`Chest browser errors: ${JSON.stringify(chestErrors)}`)
  await chestContext.close()

  const oreContext = await browser.newContext({ viewport: { width: 1280, height: 720 } })
  const orePage = await oreContext.newPage()
  const oreSave = structuredClone(saved)
  oreSave.edits = [[0, 19, -2, 15]]
  oreSave.drops = []
  oreSave.player = { x: 0.5, y: 18, z: 0.5, yaw: 0, pitch: 0 }
  oreSave.inventory = {
    slots: [{ item: 17, count: 1, durability: 132 }, ...Array(7).fill(null)],
    inventory: Array(24).fill(null), crafting: Array(9).fill(null),
    cursor: null, cursorSource: null, selected: 0,
  }
  await orePage.addInitScript(({ key, payload }) => {
    if (sessionStorage.getItem('ore-fixture')) return
    localStorage.setItem(key, payload)
    sessionStorage.setItem('ore-fixture', '1')
  }, { key: 'chipotle-bowl:save:v1:chipotle-bowl', payload: JSON.stringify(oreSave) })
  await orePage.goto(url, { waitUntil: 'networkidle' })
  await orePage.locator('#play').click()
  await orePage.waitForFunction(() => document.pointerLockElement instanceof HTMLCanvasElement)
  await orePage.waitForTimeout(300)
  await orePage.screenshot({ path: '/tmp/chipotle-iron-ore.png' })
  await orePage.locator('canvas').dispatchEvent('mousedown', { button: 0 })
  await orePage.waitForFunction(() => JSON.parse(localStorage.getItem('chipotle-bowl:save:v1:chipotle-bowl') ?? '{}').edits?.some(edit => edit[0] === 0 && edit[1] === 19 && edit[2] === -2 && edit[3] === 0), undefined, { timeout: 7000 })
  await orePage.locator('canvas').dispatchEvent('mouseup', { button: 0 })
  await orePage.keyboard.down('KeyW')
  try {
    await orePage.waitForFunction(() => [...document.querySelectorAll('.palette-slot')].some(slot => slot.getAttribute('title')?.includes('Mineral de hierro')), undefined, { timeout: 5000 })
  } finally {
    await orePage.keyboard.up('KeyW')
  }
  const oreTool = await orePage.locator('.palette-slot').first().getAttribute('title')
  if (!oreTool?.includes('Durability 131/132')) throw new Error(`Stone pickaxe did not wear after collecting iron ore: ${oreTool}`)
  await oreContext.close()

  const ironContext = await browser.newContext({ viewport: { width: 1280, height: 720 } })
  const ironPage = await ironContext.newPage()
  const ironErrors = []
  ironPage.on('pageerror', error => ironErrors.push(error.message))
  const ironSave = structuredClone(saved)
  ironSave.edits = [[0, 19, -2, 10], [1, 19, -2, 8]]
  ironSave.drops = []
  ironSave.player = { x: 0.5, y: 18, z: 0.5, yaw: 0, pitch: 0 }
  ironSave.inventory = {
    slots: [{ item: 26, count: 9 }, { item: 7, count: 9 }, { item: 8, count: 7 }, ...Array(5).fill(null)],
    inventory: Array(24).fill(null), crafting: Array(9).fill(null),
    cursor: null, cursorSource: null, selected: 0,
  }
  await ironPage.addInitScript(({ key, payload }) => {
    if (sessionStorage.getItem('iron-fixture')) return
    localStorage.setItem(key, payload)
    sessionStorage.setItem('iron-fixture', '1')
  }, { key: 'chipotle-bowl:save:v1:chipotle-bowl', payload: JSON.stringify(ironSave) })
  await ironPage.goto(url, { waitUntil: 'networkidle' })
  await ironPage.locator('#play').click()
  await ironPage.waitForFunction(() => document.pointerLockElement instanceof HTMLCanvasElement)
  await ironPage.waitForTimeout(300)
  await ironPage.locator('canvas').dispatchEvent('mousedown', { button: 2 })
  await ironPage.locator('#smelt-mode').waitFor({ state: 'visible' })
  await ironPage.locator('[data-smelt="iron-ingot"]').click()
  if (await ironPage.locator('.pattern-cell .iron-ore').count() !== 1) throw new Error('Iron ore input was not previewed')
  if (!await ironPage.locator('#crafting-feedback').innerText().then(text => text.includes('Y 2–15'))) throw new Error('Iron ore depth guidance was missing')
  for (let i = 0; i < 9; i++) await ironPage.locator('#craft-output').click()
  const ironSlots = await ironPage.locator('.palette-slot').evaluateAll(slots => slots.map(slot => slot.getAttribute('title')))
  if (!ironSlots.some(title => title?.includes('Lingote de hierro ×9'))) throw new Error(`Furnace did not make nine iron ingots: ${JSON.stringify(ironSlots)}`)
  await ironPage.locator('#recipe-mode').click()
  for (const recipe of ['iron-pickaxe', 'iron-axe', 'iron-shovel', 'iron-sword']) {
    await ironPage.locator(`[data-recipe="${recipe}"]`).click()
    await ironPage.locator('#craft-output').click()
  }
  const craftedIron = await ironPage.locator('.palette-slot').evaluateAll(slots => slots.map(slot => slot.getAttribute('title')))
  for (const name of ['Pico de hierro', 'Hacha de hierro', 'Pala de hierro', 'Espada de hierro']) {
    if (!craftedIron.some(title => title?.includes(name) && title.includes('Durability 250/250'))) throw new Error(`Iron ${name} was not crafted at the nearby workbench: ${JSON.stringify(craftedIron)}`)
  }
  await ironPage.waitForFunction(() => {
    const slots = JSON.parse(localStorage.getItem('chipotle-bowl:save:v1:chipotle-bowl') ?? '{}').inventory?.slots ?? []
    return [28, 29, 30, 50].every(item => slots.some(slot => slot?.item === item))
  })
  await ironPage.reload({ waitUntil: 'networkidle' })
  const restoredIron = await ironPage.locator('.palette-slot').evaluateAll(slots => slots.map(slot => slot.getAttribute('title')))
  if (!['Pico de hierro', 'Hacha de hierro', 'Pala de hierro', 'Espada de hierro'].every(name => restoredIron.some(title => title?.includes(name) && title.includes('Durability 250/250')))) throw new Error('Iron tools did not survive reload')
  if (ironErrors.length) throw new Error(`Iron browser errors: ${JSON.stringify(ironErrors)}`)
  await ironContext.close()

  const fuelContext = await browser.newContext({ viewport: { width: 1280, height: 720 } })
  const fuelPage = await fuelContext.newPage()
  const fuelSave = structuredClone(saved)
  fuelSave.edits = [[0, 19, -2, 10], [1, 19, -2, 8]]
  fuelSave.drops = []
  fuelSave.player = { x: 0.5, y: 18, z: 0.5, yaw: 0, pitch: 0 }
  fuelSave.inventory = {
    slots: [{ item: 5, count: 1 }, { item: 7, count: 1 }, { item: 4, count: 1 }, { item: 27, count: 9 }, ...Array(4).fill(null)],
    inventory: Array(24).fill(null), crafting: Array(9).fill(null),
    cursor: null, cursorSource: null, selected: 0,
  }
  await fuelPage.addInitScript(({ key, payload }) => {
    if (sessionStorage.getItem('fuel-fixture')) return
    localStorage.setItem(key, payload)
    sessionStorage.setItem('fuel-fixture', '1')
  }, { key: 'chipotle-bowl:save:v1:chipotle-bowl', payload: JSON.stringify(fuelSave) })
  await fuelPage.goto(url, { waitUntil: 'networkidle' })
  await fuelPage.locator('#play').click()
  await fuelPage.waitForFunction(() => document.pointerLockElement instanceof HTMLCanvasElement)
  await fuelPage.waitForTimeout(300)
  await fuelPage.locator('canvas').dispatchEvent('mousedown', { button: 2 })
  await fuelPage.locator('[data-smelt="charcoal"]').click()
  if (await fuelPage.locator('#craft-output .slot-count').innerText() !== '8') throw new Error('Charcoal recipe did not show eight output')
  await fuelPage.locator('#craft-output').click()
  if (!await fuelPage.locator('.palette-slot').evaluateAll(slots => slots.some(slot => slot.getAttribute('title')?.includes('Carbón vegetal ×8')))) throw new Error('Log did not smelt into eight charcoal')
  await fuelPage.locator('[data-smelt="glass"]').click()
  await fuelPage.locator('#craft-output').click()
  if (!await fuelPage.locator('.palette-slot').evaluateAll(slots => slots.some(slot => slot.getAttribute('title')?.includes('Carbón vegetal ×7')))) throw new Error('Charcoal did not fuel glass smelting')
  await fuelPage.locator('#recipe-mode').click()
  await fuelPage.locator('[data-recipe="iron-block"]').click()
  await fuelPage.locator('#craft-output').click()
  if (!await fuelPage.locator('.palette-slot').evaluateAll(slots => slots.some(slot => slot.getAttribute('title')?.includes('Bloque de hierro')))) throw new Error('Nine ingots did not craft an iron block')
  await fuelPage.locator('[data-recipe="iron-ingots"]').click()
  await fuelPage.locator('#craft-output').click()
  if (!await fuelPage.locator('.palette-slot').evaluateAll(slots => slots.some(slot => slot.getAttribute('title')?.includes('Lingote de hierro ×9')))) throw new Error('Iron block did not unpack into nine ingots')
  await fuelContext.close()

  const darkContext = await browser.newContext({ viewport: { width: 1280, height: 720 } })
  const darkPage = await darkContext.newPage()
  const darkSave = structuredClone(saved)
  darkSave.edits = [[0, 19, -2, 10], [2, 19, 0, 22], [3, 19, 0, 23]]
  darkSave.drops = []
  darkSave.player = { x: 0.5, y: 18, z: 0.5, yaw: 0, pitch: 0 }
  darkSave.inventory = {
    slots: [{ item: 38, count: 2 }, { item: 7, count: 1 }, { item: 39, count: 1 }, ...Array(5).fill(null)],
    inventory: Array(24).fill(null), crafting: Array(9).fill(null),
    cursor: null, cursorSource: null, selected: 0,
  }
  await darkPage.addInitScript(({ key, payload }) => {
    if (sessionStorage.getItem('dark-wood-fixture')) return
    localStorage.setItem(key, payload)
    sessionStorage.setItem('dark-wood-fixture', '1')
  }, { key: 'chipotle-bowl:save:v1:chipotle-bowl', payload: JSON.stringify(darkSave) })
  await darkPage.goto(url, { waitUntil: 'networkidle' })
  if (!await darkPage.locator('.palette-slot .dark-log').count() || !await darkPage.locator('.palette-slot .dark-leaves').count()) throw new Error('Umbral wood and leaves did not render as distinct inventory items')
  await darkPage.locator('#play').click()
  await darkPage.waitForFunction(() => document.pointerLockElement instanceof HTMLCanvasElement)
  await darkPage.waitForTimeout(300)
  await darkPage.locator('canvas').dispatchEvent('mousedown', { button: 2 })
  await darkPage.locator('[data-smelt="dark-charcoal"]').click()
  if (await darkPage.locator('.pattern-cell .dark-log').count() !== 1) throw new Error('Umbral charcoal preview did not show dark wood')
  await darkPage.locator('#craft-output').click()
  await darkPage.locator('#recipe-mode').click()
  await darkPage.locator('[data-recipe="dark-planks"]').click()
  if (await darkPage.locator('.pattern-cell .dark-log').count() !== 1 || await darkPage.locator('#craft-output .slot-count').innerText() !== '4') throw new Error('Umbral plank recipe did not show one log becoming four planks')
  await darkPage.locator('#craft-output').click()
  const darkItems = await darkPage.locator('.palette-slot').evaluateAll(slots => slots.map(slot => slot.getAttribute('title')))
  if (!darkItems.some(title => title?.includes('Carbón vegetal ×8')) || !darkItems.some(title => title?.includes('Tablones sombríos ×4')) || !darkItems.some(title => title?.includes('Hojas sombrías'))) throw new Error(`Umbral crafting and smelting lost an item: ${JSON.stringify(darkItems)}`)
  await darkPage.waitForFunction(() => JSON.parse(localStorage.getItem('chipotle-bowl:save:v1:chipotle-bowl') ?? '{}').inventory?.slots?.some(slot => slot?.item === 32))
  await darkPage.reload({ waitUntil: 'networkidle' })
  if (!await darkPage.locator('.palette-slot .dark-leaves').count() || !await darkPage.locator('.palette-slot .charcoal').count()) throw new Error('Umbral items did not survive browser reload')
  await darkContext.close()

  const naturalContext = await browser.newContext({ viewport: { width: 1280, height: 720 } })
  const naturalPage = await naturalContext.newPage()
  const naturalSave = structuredClone(saved)
  naturalSave.edits = []
  naturalSave.drops = []
  naturalSave.player = { x: 38.5, y: 14, z: 15.5, yaw: 0, pitch: -0.6 }
  naturalSave.inventory = {
    slots: Array(8).fill(null), inventory: Array(24).fill(null), crafting: Array(9).fill(null),
    cursor: null, cursorSource: null, selected: 0,
  }
  await naturalPage.addInitScript(({ key, payload }) => {
    if (sessionStorage.getItem('natural-grove-fixture')) return
    localStorage.setItem(key, payload)
    sessionStorage.setItem('natural-grove-fixture', '1')
  }, { key: 'chipotle-bowl:save:v1:chipotle-bowl', payload: JSON.stringify(naturalSave) })
  await naturalPage.goto(url, { waitUntil: 'networkidle' })
  await naturalPage.locator('#play').click()
  await naturalPage.waitForFunction(() => document.pointerLockElement instanceof HTMLCanvasElement)
  await naturalPage.waitForFunction(() => document.querySelector('#coordinates')?.textContent?.includes('Target Tronco sombrío'))
  await naturalPage.locator('canvas').dispatchEvent('mousedown', { button: 0 })
  try {
    await naturalPage.waitForFunction(() => JSON.parse(localStorage.getItem('chipotle-bowl:save:v1:chipotle-bowl') ?? '{}').edits?.some(edit => edit[0] === 38 && edit[1] === 14 && edit[2] === 13 && edit[3] === 0), undefined, { timeout: 5000 })
  } finally {
    await naturalPage.locator('canvas').dispatchEvent('mouseup', { button: 0 })
  }
  await naturalPage.keyboard.down('KeyW')
  try {
    await naturalPage.waitForFunction(() => document.querySelector('.palette-slot')?.getAttribute('title')?.includes('Tronco sombrío ×1'), undefined, { timeout: 5000 })
  } finally {
    await naturalPage.keyboard.up('KeyW')
  }
  await naturalPage.keyboard.press('KeyE')
  await naturalPage.locator('#inventory-panel').waitFor({ state: 'visible' })
  await naturalPage.locator('[data-recipe="dark-planks"]').click()
  await naturalPage.locator('#craft-output').click()
  if (!await naturalPage.locator('.palette-slot').evaluateAll(slots => slots.some(slot => slot.getAttribute('title')?.includes('Tablones sombríos ×4')))) throw new Error('Natural Umbral log did not craft into four dark planks after pickup')
  await naturalContext.close()

  const rescueContext = await browser.newContext({ viewport: { width: 1280, height: 720 } })
  const rescuePage = await rescueContext.newPage()
  const rescueSave = structuredClone(saved)
  rescueSave.edits = [[80, 20, 80, 3], [0, 18, 0, 22]]
  rescueSave.drops = []
  rescueSave.chests = []
  rescueSave.player = { x: 80.5, y: 20, z: 80.5, yaw: 0, pitch: -1.3 }
  await rescuePage.addInitScript(({ key, payload }) => {
    if (sessionStorage.getItem('rescue-fixture')) return
    localStorage.setItem(key, payload)
    sessionStorage.setItem('rescue-fixture', '1')
  }, { key: 'chipotle-bowl:save:v1:chipotle-bowl', payload: JSON.stringify(rescueSave) })
  await rescuePage.goto(url, { waitUntil: 'networkidle' })
  const rescued = position(await rescuePage.locator('#coordinates').innerText())
  if (Math.abs(rescued.x - 0.5) > 0.1 || Math.abs(rescued.y - 19) > 0.1 || Math.abs(rescued.z - 0.5) > 0.1) throw new Error(`Unsafe saved position did not recover above the preserved spawn edit: ${JSON.stringify(rescued)}`)
  if (!await rescuePage.locator('#coordinates').innerText().then(status => status.includes('Saved player position was unsafe'))) throw new Error('Unsafe saved position did not explain its recovery')
  await rescuePage.locator('#play').click()
  await rescuePage.waitForFunction(() => document.querySelector('#coordinates')?.textContent?.includes('Target Tronco sombrío'), undefined, { timeout: 5000 })
  await rescuePage.reload({ waitUntil: 'networkidle' })
  const restored = position(await rescuePage.locator('#coordinates').innerText())
  if (Math.abs(restored.y - 19) > 0.1 || !await rescuePage.evaluate(() => JSON.parse(localStorage.getItem('chipotle-bowl:save:v1:chipotle-bowl') ?? '{}').edits?.some(edit => edit[0] === 0 && edit[1] === 18 && edit[2] === 0 && edit[3] === 22))) throw new Error('Recovered player or spawn edit did not survive reload')
  await rescueContext.close()

  const remoteDropContext = await browser.newContext({ viewport: { width: 1280, height: 720 } })
  const remoteDropPage = await remoteDropContext.newPage()
  const remoteDropSave = structuredClone(saved)
  remoteDropSave.edits = []
  remoteDropSave.drops = [{ block: 22, position: { x: 80.5, y: 30.14, z: 80.5 }, velocityY: 0, age: 119.5 }]
  remoteDropSave.player = { x: 0.5, y: 18, z: 0.5, yaw: 0, pitch: 0 }
  await remoteDropPage.addInitScript(({ key, payload }) => {
    if (sessionStorage.getItem('remote-drop-fixture')) return
    localStorage.setItem(key, payload)
    sessionStorage.setItem('remote-drop-fixture', '1')
  }, { key: 'chipotle-bowl:save:v1:chipotle-bowl', payload: JSON.stringify(remoteDropSave) })
  await remoteDropPage.goto(url, { waitUntil: 'networkidle' })
  await remoteDropPage.locator('#play').click()
  await remoteDropPage.waitForTimeout(1500)
  await remoteDropPage.reload({ waitUntil: 'networkidle' })
  const remoteDropAfter = await remoteDropPage.evaluate(() => JSON.parse(localStorage.getItem('chipotle-bowl:save:v1:chipotle-bowl') ?? '{}').drops)
  if (remoteDropAfter?.length !== 1 || remoteDropAfter[0].block !== 22 || remoteDropAfter[0].position.y !== 30.14 || remoteDropAfter[0].age !== 119.5) throw new Error(`Saved drop fell or expired while its terrain chunk was unloaded: ${JSON.stringify(remoteDropAfter)}`)
  await remoteDropContext.close()

  const buildingContext = await browser.newContext({ viewport: { width: 1280, height: 720 } })
  const buildingPage = await buildingContext.newPage()
  const buildingSave = structuredClone(saved)
  buildingSave.edits = [[0, 19, -2, 8]]
  buildingSave.drops = []
  buildingSave.player = { x: 0.5, y: 18, z: 0.5, yaw: 0, pitch: 0 }
  buildingSave.inventory = {
    slots: [{ item: 22, count: 4 }, { item: 4, count: 4 }, { item: 32, count: 9 }, ...Array(5).fill(null)],
    inventory: Array(24).fill(null), crafting: Array(9).fill(null),
    cursor: null, cursorSource: null, selected: 0,
  }
  await buildingPage.addInitScript(({ key, payload }) => localStorage.setItem(key, payload), {
    key: 'chipotle-bowl:save:v1:chipotle-bowl', payload: JSON.stringify(buildingSave),
  })
  await buildingPage.goto(url, { waitUntil: 'networkidle' })
  await buildingPage.locator('#play').click()
  await buildingPage.waitForFunction(() => document.pointerLockElement instanceof HTMLCanvasElement)
  await buildingPage.waitForTimeout(300)
  await buildingPage.locator('canvas').dispatchEvent('mousedown', { button: 2 })
  await buildingPage.locator('[data-recipe="stone-bricks"]').click()
  await buildingPage.locator('#craft-output').click()
  await buildingPage.locator('[data-recipe="stone-tiles"]').click()
  await buildingPage.locator('#craft-output').click()
  await buildingPage.locator('[data-recipe="sandstone"]').click()
  await buildingPage.locator('#craft-output').click()
  await buildingPage.locator('[data-recipe="cut-sandstone"]').click()
  await buildingPage.locator('#craft-output').click()
  await buildingPage.locator('[data-recipe="charcoal-block"]').click()
  await buildingPage.locator('#craft-output').click()
  const buildingTitles = await buildingPage.locator('.palette-slot').evaluateAll(slots => slots.map(slot => slot.getAttribute('title')))
  for (const name of ['Baldosas de piedra ×4', 'Arenisca labrada ×4', 'Bloque de carbón vegetal ×1']) {
    if (!buildingTitles.some(title => title?.includes(name))) throw new Error(`Building recipe failed: ${name}, ${JSON.stringify(buildingTitles)}`)
  }
  await buildingPage.locator('[data-recipe="charcoal"]').click()
  await buildingPage.locator('#craft-output').click()
  if (!await buildingPage.locator('.palette-slot').evaluateAll(slots => slots.some(slot => slot.getAttribute('title')?.includes('Carbón vegetal ×9')))) throw new Error('Charcoal block did not unpack in browser')
  await buildingContext.close()

  for (const [kind, item, block] of [['axe', 29, 5], ['shovel', 30, 2]]) {
    const context = await browser.newContext({ viewport: { width: 1280, height: 720 } })
    const toolPage = await context.newPage()
    const toolSave = structuredClone(saved)
    toolSave.edits = [[0, 19, -2, block]]
    toolSave.drops = []
    toolSave.player = { x: 0.5, y: 18, z: 0.5, yaw: 0, pitch: 0 }
    toolSave.inventory = {
      slots: [{ item, count: 1, durability: 250 }, ...Array(7).fill(null)],
      inventory: Array(24).fill(null), crafting: Array(9).fill(null),
      cursor: null, cursorSource: null, selected: 0,
    }
    await toolPage.addInitScript(({ key, payload }) => localStorage.setItem(key, payload), {
      key: 'chipotle-bowl:save:v1:chipotle-bowl', payload: JSON.stringify(toolSave),
    })
    await toolPage.goto(url, { waitUntil: 'networkidle' })
    await toolPage.locator('#play').click()
    await toolPage.waitForFunction(() => document.pointerLockElement instanceof HTMLCanvasElement)
    await toolPage.waitForTimeout(300)
    await toolPage.locator('canvas').dispatchEvent('mousedown', { button: 0 })
    try {
      await toolPage.waitForFunction(() => {
        const title = document.querySelector('.palette-slot')?.getAttribute('title') ?? ''
        const wear = Number(title.match(/Durability (\d+)\/250/)?.[1])
        return Number.isFinite(wear) && wear < 250
      }, undefined, { timeout: 5000 })
    } finally {
      await toolPage.locator('canvas').dispatchEvent('mouseup', { button: 0 })
    }
    await toolPage.waitForFunction(() => JSON.parse(localStorage.getItem('chipotle-bowl:save:v1:chipotle-bowl') ?? '{}').edits?.some(edit => edit[0] === 0 && edit[1] === 19 && edit[2] === -2 && edit[3] === 0), undefined, { timeout: 5000 })
    await context.close()
  }

  const idleContext = await browser.newContext({ viewport: { width: 1280, height: 720 } })
  const idlePage = await idleContext.newPage()
  await idlePage.addInitScript(() => {
    window.__saveWrites = 0
    const originalSetItem = Storage.prototype.setItem
    Storage.prototype.setItem = function (key, value) {
      if (key.startsWith('chipotle-bowl:save:')) window.__saveWrites++
      return originalSetItem.call(this, key, value)
    }
  })
  await idlePage.goto(url, { waitUntil: 'networkidle' })
  await idlePage.locator('#play').click()
  await idlePage.waitForFunction(() => window.__saveWrites === 1, undefined, { timeout: 7000 })
  await idlePage.waitForTimeout(5600)
  if (await idlePage.evaluate(() => window.__saveWrites) !== 1) throw new Error('Idle play rewrote an unchanged world save')
  await idlePage.keyboard.press('Digit2')
  await idlePage.waitForFunction(() => window.__saveWrites === 2, undefined, { timeout: 2000 })
  const idleStartZ = await idlePage.evaluate(() => JSON.parse(localStorage.getItem('chipotle-bowl:save:v1:chipotle-bowl') ?? '{}').player.z)
  await idlePage.keyboard.down('KeyW')
  await idlePage.waitForTimeout(1200)
  await idlePage.keyboard.up('KeyW')
  await idlePage.waitForFunction(startZ => {
    const data = JSON.parse(localStorage.getItem('chipotle-bowl:save:v1:chipotle-bowl') ?? '{}')
    return window.__saveWrites >= 3 && data.player?.z < startZ - 0.2
  }, idleStartZ, { timeout: 10000 })
  await idleContext.close()

  if (pageErrors.length || consoleErrors.length) {
    throw new Error(`Browser errors: ${JSON.stringify({ pageErrors, consoleErrors })}`)
  }

  console.log(JSON.stringify({
    rendered: true,
    startup,
    pointerLock: true,
    movement: { start, walked },
    jumpAndGravity: { jumping, landed },
    miningPickupPlacement: true,
    inventoryTransferAndKeyboardResume: true,
    saveAndReload: true,
    chunkBoundaryTraversal: { streamed, generatedChunks },
    finiteWorldEdges: farEdges,
    toolDurabilityAndReload: true,
    stoneToolCraftedAtWorkbench: true,
    furnaceSmeltingAndFuel: true,
    lanternCraftedAndReloaded: true,
    chestDepositReloadWithdraw: true,
    ironOreMinedAndCollected: true,
    ironToolsSmeltCraftReload: true,
    ironAxeAndShovelMine: true,
    charcoalFuelAndIronBlockRoundTrip: true,
    buildingMaterialChain: true,
    umbralWoodCraftSmeltAndReload: true,
    naturalUmbralTreeMinedPickedUpAndCrafted: true,
    unsafeFarSpawnPreservedNearbyEdit: true,
    unloadedSavedDropPreserved: true,
    idleAutosaveSkippedAndChangesSaved: true,
    craftingUiAndFailureFeedback: true,
    itemIconsLoaded: iconFiles.length + svgIcons.length + 8,
    miningBarDurations: { handDuration, shovelDuration },
    pointerLockReleaseAndResume: true,
    physicalEscapeRequiresManualCheck: true,
    pageErrors: 0,
    consoleErrors: 0,
  }, null, 2))
} finally {
  await browser.close()
}
