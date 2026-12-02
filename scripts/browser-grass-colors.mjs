import { chromium } from 'playwright-core'
import { join } from 'node:path'
import { tmpdir } from 'node:os'

const url = process.env.CHIPOTLE_QA_URL ?? 'http://127.0.0.1:4179'
const browser = await chromium.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: true,
  args: ['--enable-webgl', '--ignore-gpu-blocklist'] })
const results = []

try {
  for (const [label, time] of [['day', 400], ['night', 1100]]) {
    const context = await browser.newContext({ viewport: { width: 1280, height: 720 } })
    const page = await context.newPage()
    const errors = []
    page.on('pageerror', error => errors.push(error.message))
    page.on('console', message => { if (message.type() === 'error') errors.push(message.text()) })
    const seed = `grass-${label}-qa`
    const save = { version: 1, seed, terrainVersion: 5, edits: [], drops: [], worldTimeSeconds: time,
      inventory: { slots: Array(8).fill(null), inventory: Array(24).fill(null), crafting: Array(9).fill(null), cursor: null, cursorSource: null, selected: 0 },
      player: { x: 0.5, y: 18, z: 0.5, yaw: 0, pitch: -0.65 } }
    await page.addInitScript(({ key, payload }) => localStorage.setItem(key, payload),
      { key: `chipotle-bowl:save:v1:${seed}`, payload: JSON.stringify(save) })
    await page.goto(url, { waitUntil: 'networkidle' })
    const colors = await page.evaluate(async () => {
      const moduleUrl = performance.getEntriesByType('resource').map(entry => entry.name)
        .find(name => name.includes('/src/render/TextureAtlas.ts'))
      if (!moduleUrl) throw new Error('Texture atlas module was not loaded')
      const { createTextureAtlas } = await import(moduleUrl)
      const atlas = createTextureAtlas()
      const pixels = atlas.image.getContext('2d').getImageData(0, 0, atlas.image.width, 16).data
      const average = tile => {
        let sum = 0
        for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
          const index = (y * atlas.image.width + tile * 16 + x) * 4
          sum += 0.2126 * pixels[index] + 0.7152 * pixels[index + 1] + 0.0722 * pixels[index + 2]
        }
        return Math.round(sum / 256)
      }
      const result = { meadow: average(0), grove: average(35), dirt: average(2) }
      atlas.dispose()
      return result
    })
    if (colors.meadow <= colors.grove + 12 || colors.meadow <= colors.dirt + 8)
      throw new Error(`Grass palette was not visibly brighter than grove/dirt: ${JSON.stringify(colors)}`)
    await page.locator('#seed').fill(seed)
    await page.locator('#seed-form button').click()
    await page.locator('#play').click()
    await page.waitForFunction(() => document.pointerLockElement instanceof HTMLCanvasElement)
    await page.waitForTimeout(250)
    const screenshot = join(tmpdir(), `chipotle-grass-${label}.png`)
    await page.locator('canvas').screenshot({ path: screenshot })
    const status = await page.locator('#coordinates').innerText()
    if (errors.length) throw new Error(`Chrome errors during ${label}: ${errors.join(' | ')}`)
    results.push({ label, screenshot, colors, status: status.match(/\b\d\d:\d\d\b/)?.[0] ?? null, errors })
    await context.close()
  }
  console.log(JSON.stringify(results))
} finally { await browser.close() }
