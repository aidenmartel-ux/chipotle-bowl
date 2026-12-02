import { chromium } from 'playwright-core'

const url = process.env.CHIPOTLE_QA_URL ?? 'http://127.0.0.1:4173'
const browser = await chromium.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: true,
  args: ['--enable-webgl', '--ignore-gpu-blocklist'] })
const errors = []
const seed = 'chipotle-bowl'
const key = `chipotle-bowl:save:v1:${seed}`

try {
  const results = []
  for (const { count, pairedBed, shouldMine, pickaxe } of [
    { count: 1999, pairedBed: false, shouldMine: true, pickaxe: true },
    { count: 2000, pairedBed: false, shouldMine: false, pickaxe: true },
    { count: 1999, pairedBed: true, shouldMine: false, pickaxe: true },
    { count: 2000, pairedBed: false, shouldMine: true, pickaxe: false },
  ]) {
    const context = await browser.newContext({ viewport: { width: 1280, height: 720 } })
    try {
      const page = await context.newPage()
      page.on('pageerror', error => errors.push(error.message))
      page.on('console', message => { if (message.type() === 'error') errors.push(message.text()) })
      const slots = [pickaxe ? { item: 10, count: 1, durability: 60 } : null, ...Array(7).fill(null)]
      const edits = pairedBed ? [[0, 18, -3, 3], [0, 18, -4, 3], [0, 19, -3, 26], [0, 19, -4, 30]] : [[0, 18, -3, 3]]
      const save = { version: 1, seed, terrainVersion: 4, edits, chests: [], worldTimeSeconds: 400,
        drops: Array.from({ length: count }, (_, index) => ({ block: 2,
          position: { x: 100.5 + index % 10, y: 20, z: 100.5 + Math.floor(index / 10) % 10 }, velocityY: 0, age: 1 })),
        inventory: { slots, inventory: Array(24).fill(null), crafting: Array(9).fill(null), cursor: null, cursorSource: null, selected: 0 },
        player: { x: 0.5, y: 18, z: 0.5, yaw: 0, pitch: pairedBed ? -0.45 : -0.2 } }
      await page.addInitScript(({ key, payload }) => localStorage.setItem(key, payload), { key, payload: JSON.stringify(save) })
      await page.goto(url, { waitUntil: 'networkidle' })
      await page.locator('#play').click()
      await page.waitForFunction(() => document.pointerLockElement instanceof HTMLCanvasElement)
      await page.waitForFunction(() => document.querySelector('#coordinates')?.textContent?.includes('Target Piedra'))
      await page.evaluate(() => {
        window.qaStatuses = []
        const element = document.querySelector('#coordinates')
        new MutationObserver(() => window.qaStatuses.push(element.textContent)).observe(element, { childList: true, characterData: true, subtree: true })
      })
      await page.locator('canvas').dispatchEvent('mousedown', { button: 0 })
      await page.waitForTimeout(2300)
      await page.locator('canvas').dispatchEvent('mouseup', { button: 0 })
      const result = await page.evaluate(key => ({ save: JSON.parse(localStorage.getItem(key)), statuses: window.qaStatuses,
        current: document.querySelector('#coordinates')?.textContent }), key)
      const mined = result.save.edits.some(edit => edit[0] === 0 && edit[1] === 18 && edit[2] === -3 && edit[3] === 0)
      if (shouldMine && (!mined || result.save.drops.length !== 2000)) {
        throw new Error(`The last available drop slot was not usable: ${JSON.stringify({ mined, drops: result.save.drops.length, current: result.current })}`)
      }
      if (!shouldMine && (mined || !result.current.includes('Target Piedra') ||
        !result.statuses.some(status => status.includes('Too many dropped blocks')))) {
        throw new Error(`Mining was not stopped at the save limit: ${JSON.stringify({ mined, drops: result.save.drops.length, current: result.current, statuses: result.statuses.slice(-8) })}`)
      }
      if (pairedBed && result.save.edits.filter(edit => edit[1] === 19 && edit[3] !== 0).length !== 2) {
        throw new Error('Rejected support mining removed part of the paired bed')
      }
      results.push({ initialDrops: count, pairedBed, pickaxe, mined, savedDrops: result.save.drops.length, warning: result.statuses.some(status => status.includes('Too many dropped blocks')) })
    } finally {
      await context.close()
    }
  }
  if (errors.length) throw new Error(`Browser errors: ${errors.join(' | ')}`)
  console.log(JSON.stringify({ results, errors }))
} finally {
  await browser.close()
}
