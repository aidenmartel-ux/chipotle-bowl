import { chromium } from 'playwright-core'

const url = process.env.CHIPOTLE_QA_URL ?? 'http://127.0.0.1:4173'
const browser = await chromium.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: true,
  args: ['--enable-webgl', '--ignore-gpu-blocklist'] })
const errors = []
const seed = 'chipotle-bowl'
const key = `chipotle-bowl:save:v1:${seed}`

function fixture(player, edits = []) {
  return { version: 1, seed, terrainVersion: 4, edits, drops: [], chests: [], worldTimeSeconds: 400,
    survival: { health: 20, hunger: 20, sprintExhaustion: 0, starvationTime: 0 },
    inventory: { slots: Array(8).fill(null), inventory: Array(24).fill(null), crafting: Array(9).fill(null),
      cursor: null, cursorSource: null, selected: 0 }, player }
}

async function open(save) {
  const context = await browser.newContext({ viewport: { width: 1280, height: 720 } })
  const page = await context.newPage()
  page.on('pageerror', error => errors.push(error.message))
  page.on('console', message => { if (message.type() === 'error') errors.push(message.text()) })
  await page.addInitScript(({ key, payload }) => {
    if (sessionStorage.getItem('fall-fixture')) return
    localStorage.setItem(key, payload)
    sessionStorage.setItem('fall-fixture', '1')
  }, { key, payload: JSON.stringify(save) })
  await page.goto(url, { waitUntil: 'networkidle' })
  await page.locator('#play').click()
  await page.waitForFunction(() => document.pointerLockElement instanceof HTMLCanvasElement)
  return { page, context }
}

try {
  const dry = await open(fixture({ x: 0.5, y: 35, z: 0.5, yaw: 0, pitch: 0 }))
  await dry.page.waitForFunction(() => /Health (1[0-9]|[1-9])\/20/.test(document.querySelector('#coordinates')?.textContent ?? ''),
    undefined, { timeout: 7000 })
  const dryStatus = await dry.page.locator('#coordinates').innerText()
  const dryHealth = Number(dryStatus.match(/Health (\d+)\/20/)?.[1])
  if (!dryStatus.includes('Hard landing:')) throw new Error(`Dry fall had no clear feedback: ${dryStatus}`)
  await dry.page.waitForFunction(({ key, health }) => JSON.parse(localStorage.getItem(key))?.survival?.health === health,
    { key, health: dryHealth }, { timeout: 7000 })
  await dry.page.waitForFunction(() => !document.querySelector('#coordinates')?.textContent?.includes('Hard landing:'),
    undefined, { timeout: 5000 })
  await dry.page.reload({ waitUntil: 'networkidle' })
  const reloadedHealth = await dry.page.evaluate(key => JSON.parse(localStorage.getItem(key)).survival.health, key)
  if (reloadedHealth !== dryHealth) throw new Error(`Fall damage changed after reload: ${dryHealth} vs ${reloadedHealth}`)
  await dry.context.close()

  const waterEdits = [[5, 34, 5, 3], [5, 35, 5, 24], [5, 36, 5, 24], [5, 37, 5, 24]]
  const wet = await open(fixture({ x: 5.5, y: 44, z: 5.5, yaw: 0, pitch: 0 }, waterEdits))
  await wet.page.waitForFunction(() => document.querySelector('#coordinates')?.textContent?.includes('Swimming'),
    undefined, { timeout: 7000 })
  await wet.page.waitForTimeout(1000)
  const wetStatus = await wet.page.locator('#coordinates').innerText()
  if (!wetStatus.includes('Health 20/20')) throw new Error(`Water did not cushion the fall: ${wetStatus}`)
  await wet.context.close()

  const fatalSave = fixture({ x: 0.5, y: 46, z: 0.5, yaw: 0, pitch: 0 })
  fatalSave.inventory.slots[0] = { item: 7, count: 3 }
  const fatal = await open(fatalSave)
  await fatal.page.waitForFunction(key => {
    const saved = JSON.parse(localStorage.getItem(key))
    return saved.player.y < 20 && saved.survival.health === 20 && saved.inventory.slots[0]?.count === 3
  }, key, { timeout: 10000 })
  await fatal.page.waitForTimeout(450)
  const respawnStatus = await fatal.page.locator('#coordinates').innerText()
  if (!respawnStatus.includes('Health 20/20') || !respawnStatus.includes('Fatal fall; respawned with inventory')) {
    throw new Error(`Fatal fall did not settle safely with feedback: ${respawnStatus}`)
  }
  await fatal.context.close()
  if (errors.length) throw new Error(`Browser errors: ${errors.join(' | ')}`)
  console.log(JSON.stringify({ dryHealth, reloadedHealth, wetHealth: 20, fatalFallRespawnedWithItems: true, errors }))
} finally {
  await browser.close()
}
