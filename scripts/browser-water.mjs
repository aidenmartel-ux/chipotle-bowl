import { chromium } from 'playwright-core'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const url = process.env.CHIPOTLE_QA_URL ?? 'http://127.0.0.1:4173'
const executablePath = process.env.CHIPOTLE_CHROME_PATH ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
const browser = await chromium.launch({ executablePath, headless: true, args: ['--enable-webgl', '--ignore-gpu-blocklist'] })
const context = await browser.newContext({ viewport: { width: 1280, height: 720 } })
const page = await context.newPage()
const screenshot = join(tmpdir(), 'chipotle-water-playing.png')
const errors = []
page.on('pageerror', error => errors.push(error.message))
page.on('console', message => { if (message.type() === 'error') errors.push(message.text()) })

function position(status) {
  const match = status.match(/X (-?\d+\.\d+) · Y (-?\d+\.\d+) · Z (-?\d+\.\d+)/)
  if (!match) throw new Error(`Missing coordinates: ${status}`)
  return { x: Number(match[1]), y: Number(match[2]), z: Number(match[3]) }
}

try {
  const save = {
    version: 1, seed: 'chipotle-bowl', edits: [], drops: [],
    inventory: {
      slots: Array(8).fill(null), inventory: Array(24).fill(null), crafting: Array(9).fill(null),
      cursor: null, cursorSource: null, selected: 0,
    },
    player: { x: 20.5, y: 13, z: 26.5, yaw: 0, pitch: -0.35 },
  }
  await page.addInitScript(payload => {
    const key = 'chipotle-bowl:save:v1:chipotle-bowl'
    if (localStorage.getItem(key) === null) localStorage.setItem(key, JSON.stringify(payload))
  }, save)
  await page.goto(url, { waitUntil: 'networkidle' })
  await page.locator('canvas').waitFor({ state: 'visible' })
  await page.locator('#play').click()
  await page.waitForFunction(() => document.pointerLockElement instanceof HTMLCanvasElement)
  await page.waitForFunction(() => document.querySelector('#coordinates')?.textContent?.includes('Swimming'), undefined, { timeout: 8000 })
  const entered = position(await page.locator('#coordinates').innerText())
  if (entered.y >= 13 || entered.x < 19 || entered.x > 22) throw new Error(`Player did not enter natural water: ${JSON.stringify(entered)}`)
  await page.screenshot({ path: screenshot })

  await page.keyboard.down('Space')
  await page.waitForFunction(y => {
    const current = Number(document.querySelector('#coordinates')?.textContent?.match(/Y (-?\d+\.\d+)/)?.[1])
    return current >= y + 0.25
  }, entered.y, { timeout: 3000 })
  const risen = position(await page.locator('#coordinates').innerText())
  await page.keyboard.up('Space')
  await page.waitForTimeout(1200)
  const settled = position(await page.locator('#coordinates').innerText())
  if (settled.y >= risen.y - 0.15) throw new Error(`Player did not sink after releasing Space: ${JSON.stringify({ risen, settled })}`)

  await page.keyboard.down('KeyW')
  await page.waitForTimeout(900)
  await page.keyboard.up('KeyW')
  const moved = position(await page.locator('#coordinates').innerText())
  if (moved.z >= settled.z - 0.5) throw new Error(`Player did not move while swimming: ${JSON.stringify({ settled, moved })}`)

  await page.keyboard.down('KeyW')
  await page.keyboard.down('Space')
  await page.waitForTimeout(2500)
  await page.keyboard.up('Space')
  await page.keyboard.up('KeyW')
  const shore = position(await page.locator('#coordinates').innerText())
  const shoreStatus = await page.locator('#coordinates').innerText()
  if (shore.z >= 22 || shoreStatus.includes('Swimming')) throw new Error(`Player did not leave the pond: ${shoreStatus}`)

  await page.reload({ waitUntil: 'networkidle' })
  const restored = position(await page.locator('#coordinates').innerText())
  if (Math.hypot(restored.x - shore.x, restored.y - shore.y, restored.z - shore.z) > 0.3) {
    throw new Error(`Shore position did not survive reload: ${JSON.stringify({ shore, restored })}`)
  }

  const placementContext = await browser.newContext({ viewport: { width: 1280, height: 720 } })
  const placementPage = await placementContext.newPage()
  placementPage.on('pageerror', error => errors.push(error.message))
  placementPage.on('console', message => { if (message.type() === 'error') errors.push(message.text()) })
  const placementSave = {
    ...save,
    inventory: { ...save.inventory, slots: [{ item: 3, count: 1 }, ...save.inventory.slots.slice(1)] },
    player: { x: 17.5, y: 12, z: 24.5, yaw: 0, pitch: -1.1 },
  }
  await placementPage.addInitScript(payload => {
    const key = 'chipotle-bowl:save:v1:chipotle-bowl'
    if (localStorage.getItem(key) === null) localStorage.setItem(key, JSON.stringify(payload))
  }, placementSave)
  await placementPage.goto(url, { waitUntil: 'networkidle' })
  await placementPage.locator('#play').click()
  await placementPage.waitForFunction(() => document.pointerLockElement instanceof HTMLCanvasElement)
  await placementPage.waitForTimeout(900)
  const beforePlacement = await placementPage.locator('#coordinates').innerText()
  if (!beforePlacement.includes('Target Arena ocre')) throw new Error(`Could not target submerged sand: ${beforePlacement}`)
  await placementPage.locator('canvas').dispatchEvent('mousedown', { button: 2 })
  await placementPage.waitForFunction(() => JSON.parse(localStorage.getItem('chipotle-bowl:save:v1:chipotle-bowl') ?? '{}').edits?.some(edit => edit[3] === 3), undefined, { timeout: 3000 })
  const placed = await placementPage.evaluate(() => JSON.parse(localStorage.getItem('chipotle-bowl:save:v1:chipotle-bowl') ?? '{}').edits.find(edit => edit[3] === 3))
  if (placed[1] > 12) throw new Error(`Placed block was above the water level: ${JSON.stringify(placed)}`)
  await placementPage.reload({ waitUntil: 'networkidle' })
  const persistedEdit = await placementPage.evaluate(target => JSON.parse(localStorage.getItem('chipotle-bowl:save:v1:chipotle-bowl') ?? '{}').edits?.some(edit =>
    edit[0] === target[0] && edit[1] === target[1] && edit[2] === target[2] && edit[3] === 3), placed)
  if (!persistedEdit || await placementPage.locator('.palette-slot .slot-count').first().innerText() !== '') {
    throw new Error('Placed submerged stone or consumed inventory did not survive reload')
  }
  await placementPage.locator('#play').click()
  await placementPage.waitForFunction(() => document.pointerLockElement instanceof HTMLCanvasElement)
  await placementPage.waitForFunction(() => document.querySelector('#coordinates')?.textContent?.includes('Target Piedra'))
  await placementPage.locator('canvas').dispatchEvent('mousedown', { button: 0 })
  try {
    await placementPage.waitForFunction(target => JSON.parse(localStorage.getItem('chipotle-bowl:save:v1:chipotle-bowl') ?? '{}').edits?.some(edit =>
      edit[0] === target[0] && edit[1] === target[1] && edit[2] === target[2] && edit[3] === 24), placed, { timeout: 6000 })
  } catch (error) {
    const state = await placementPage.evaluate(() => JSON.parse(localStorage.getItem('chipotle-bowl:save:v1:chipotle-bowl') ?? '{}'))
    throw new Error(`Placed block was not mined back to water: ${JSON.stringify({ placed, edits: state.edits, status: await placementPage.locator('#coordinates').innerText(), progress: await placementPage.locator('#mine-progress').getAttribute('aria-valuenow') })}`, { cause: error })
  }
  await placementPage.locator('canvas').dispatchEvent('mouseup', { button: 0 })
  await placementContext.close()
  if (errors.length) throw new Error(`Browser errors: ${JSON.stringify(errors)}`)
  console.log(JSON.stringify({ naturalWaterEntered: entered, roseWithSpace: risen, sankAfterRelease: settled, movedInWater: moved, leftPond: shore, restoredAfterReload: restored, placedAndMinedBlockInWater: placed, browserErrors: errors.length, screenshot }, null, 2))
} finally {
  await browser.close()
}
