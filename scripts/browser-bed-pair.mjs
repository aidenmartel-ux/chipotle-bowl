import { chromium } from 'playwright-core'
import { join } from 'node:path'
import { tmpdir } from 'node:os'

const url = process.env.CHIPOTLE_QA_URL ?? 'http://127.0.0.1:4173'
const browser = await chromium.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: true,
  args: ['--enable-webgl', '--ignore-gpu-blocklist'] })
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } })
const errors = []
page.on('pageerror', error => errors.push(error.message))
page.on('console', message => { if (message.type() === 'error') errors.push(message.text()) })

try {
  const seed = 'chipotle-bowl'
  const key = `chipotle-bowl:save:v1:${seed}`
  const slots = Array(8).fill(null)
  slots[0] = { item: 45, count: 1 }
  const save = { version: 1, seed, terrainVersion: 4, edits: [[0, 18, -3, 3]], drops: [], chests: [], worldTimeSeconds: 400,
    inventory: { slots, inventory: Array(24).fill(null), crafting: Array(9).fill(null), cursor: null, cursorSource: null, selected: 0 },
    player: { x: 0.5, y: 18, z: 0.5, yaw: 0, pitch: -0.2 } }
  await page.addInitScript(({ key, payload }) => {
    if (sessionStorage.getItem('bed-pair-supported')) {
      const data = JSON.parse(localStorage.getItem(key))
      data.edits.push([0, 18, -4, 3])
      localStorage.setItem(key, JSON.stringify(data))
      sessionStorage.removeItem('bed-pair-supported')
      return
    }
    if (sessionStorage.getItem('bed-pair-fixture')) return
    localStorage.setItem(key, payload)
    sessionStorage.setItem('bed-pair-fixture', '1')
  }, { key, payload: JSON.stringify(save) })
  await page.goto(url, { waitUntil: 'networkidle' })
  await page.locator('#play').click()
  await page.waitForFunction(() => document.pointerLockElement instanceof HTMLCanvasElement)
  await page.waitForFunction(() => document.querySelector('#coordinates')?.textContent?.includes('Target Piedra'))
  await page.locator('canvas').dispatchEvent('mousedown', { button: 2 })
  if (!(await page.locator('#coordinates').innerText()).includes('solid ground beneath both')) {
    throw new Error('Unsupported placement did not explain the support requirement')
  }
  await page.waitForTimeout(350)
  const rejected = await page.evaluate(key => JSON.parse(localStorage.getItem(key)), key)
  if (rejected.inventory.slots[0]?.item !== 45 || rejected.edits?.some(edit => edit[3] === 26 || edit[3] === 30)) {
    throw new Error('Unsupported bed placement changed the saved inventory or world')
  }
  await page.evaluate(() => sessionStorage.setItem('bed-pair-supported', '1'))
  await page.reload({ waitUntil: 'networkidle' })
  await page.locator('#play').click()
  await page.waitForFunction(() => document.pointerLockElement instanceof HTMLCanvasElement)
  await page.waitForFunction(() => document.querySelector('#coordinates')?.textContent?.includes('Target Piedra'))
  await page.locator('canvas').dispatchEvent('mousedown', { button: 2 })
  await page.waitForFunction(key => {
    const state = JSON.parse(localStorage.getItem(key))
    return state.edits?.some(edit => edit[3] === 26) && state.edits?.some(edit => edit[3] === 30)
  }, key, { timeout: 5000 })
  const placed = await page.evaluate(key => JSON.parse(localStorage.getItem(key)), key)
  if (placed.inventory.slots[0] !== null) throw new Error('Bed placement did not consume exactly one item')
  const screenshot = join(tmpdir(), 'chipotle-paired-bed.png')
  await page.screenshot({ path: screenshot })
  await page.reload({ waitUntil: 'networkidle' })
  await page.locator('#play').click()
  await page.waitForFunction(() => document.pointerLockElement instanceof HTMLCanvasElement)
  await page.waitForFunction(() => document.querySelector('#coordinates')?.textContent?.includes('Target Cama'))
  const restored = await page.evaluate(key => JSON.parse(localStorage.getItem(key)), key)
  if (!restored.edits?.some(edit => edit[3] === 26) || !restored.edits?.some(edit => edit[3] === 30)) {
    throw new Error('Paired bed did not survive reload')
  }
  await page.locator('canvas').dispatchEvent('mousedown', { button: 0 })
  await page.waitForFunction(key => {
    const state = JSON.parse(localStorage.getItem(key))
    return state.edits?.some(edit => edit[0] === 0 && edit[1] === 19 && edit[2] === -3 && edit[3] === 0) &&
      state.edits?.some(edit => edit[0] === 0 && edit[1] === 19 && edit[2] === -4 && edit[3] === 0)
  }, key, { timeout: 10000 })
  await page.locator('canvas').dispatchEvent('mouseup', { button: 0 })
  const mined = await page.evaluate(key => JSON.parse(localStorage.getItem(key)), key)
  if (mined.drops?.filter(drop => drop.block === 26).length !== 1) throw new Error('Mining a two-cell bed did not create exactly one bed drop')
  if (errors.length) throw new Error(`Browser errors: ${errors.join(' | ')}`)
  console.log(JSON.stringify({ unsupportedRejected: true, twoCellsPlaced: true, oneItemSpent: true, bothCellsReloaded: true,
    twoCellsMined: true, oneItemDropped: true, screenshot, errors }))
} finally {
  await browser.close()
}
