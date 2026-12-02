import { chromium } from 'playwright-core'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const url = process.env.CHIPOTLE_QA_URL ?? 'http://127.0.0.1:4173'
const executablePath = process.env.CHIPOTLE_CHROME_PATH ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
const browser = await chromium.launch({ executablePath, headless: true, args: ['--enable-webgl', '--ignore-gpu-blocklist'] })
const errors = []
const saveKey = 'chipotle-bowl:save:v1:chipotle-bowl'

function savedWorld(time) {
  return {
    version: 1, seed: 'chipotle-bowl', edits: [[0, 18, -3, 13]], drops: [],
    inventory: {
      slots: Array(8).fill(null), inventory: Array(24).fill(null), crafting: Array(9).fill(null),
      cursor: null, cursorSource: null, selected: 0,
    },
    player: { x: 0.5, y: 18, z: 0.5, yaw: 0, pitch: -0.08 },
    ...(time === undefined ? {} : { worldTimeSeconds: time }),
  }
}

async function openWorld(time, screenshot) {
  const context = await browser.newContext({ viewport: { width: 1280, height: 720 } })
  const page = await context.newPage()
  page.on('pageerror', error => errors.push(error.message))
  page.on('console', message => { if (message.type() === 'error') errors.push(message.text()) })
  await page.addInitScript(payload => {
    const key = 'chipotle-bowl:save:v1:chipotle-bowl'
    if (localStorage.getItem(key) === null) localStorage.setItem(key, JSON.stringify(payload))
  }, savedWorld(time))
  await page.goto(url, { waitUntil: 'networkidle' })
  await page.locator('#play').click()
  await page.waitForFunction(() => document.pointerLockElement instanceof HTMLCanvasElement)
  await page.waitForTimeout(500)
  if (screenshot) await page.screenshot({ path: screenshot })
  return { context, page }
}

async function flushTime(page) {
  return page.evaluate(key => {
    window.dispatchEvent(new Event('pagehide'))
    return JSON.parse(localStorage.getItem(key) ?? '{}').worldTimeSeconds
  }, saveKey)
}

try {
  const dayScreenshot = join(tmpdir(), 'chipotle-day.png')
  const nightScreenshot = join(tmpdir(), 'chipotle-night.png')
  const day = await openWorld(400, dayScreenshot)
  if (!await day.page.locator('#coordinates').innerText().then(status => status.includes('Day 1 · 08:'))) {
    throw new Error('Day fixture did not start at 08:00')
  }
  await day.context.close()

  const night = await openWorld(1100, nightScreenshot)
  const startStatus = await night.page.locator('#coordinates').innerText()
  if (!startStatus.includes('Day 1 · 22:')) throw new Error(`Night fixture did not start at 22:00: ${startStatus}`)
  await night.page.waitForTimeout(1400)
  const activeTime = await flushTime(night.page)
  if (activeTime <= 1101) throw new Error(`Clock did not advance during play: ${activeTime}`)

  await night.page.evaluate(() => document.exitPointerLock())
  await night.page.waitForFunction(() => document.pointerLockElement === null)
  await night.page.waitForTimeout(1400)
  const pausedTime = await flushTime(night.page)
  if (Math.abs(pausedTime - activeTime) > 0.05) throw new Error(`Clock advanced while paused: ${JSON.stringify({ activeTime, pausedTime })}`)

  await night.page.locator('#play').click()
  await night.page.waitForFunction(() => document.pointerLockElement instanceof HTMLCanvasElement)
  await night.page.waitForTimeout(1400)
  const resumedTime = await flushTime(night.page)
  if (resumedTime <= pausedTime + 1) throw new Error(`Clock did not resume: ${JSON.stringify({ pausedTime, resumedTime })}`)
  await night.page.reload({ waitUntil: 'networkidle' })
  const restoredTime = await night.page.evaluate(key => JSON.parse(localStorage.getItem(key) ?? '{}').worldTimeSeconds, saveKey)
  if (Math.abs(restoredTime - resumedTime) > 0.2) throw new Error(`Clock did not survive reload: ${JSON.stringify({ resumedTime, restoredTime })}`)
  await night.context.close()

  const legacy = await openWorld(undefined, null)
  const legacyStatus = await legacy.page.locator('#coordinates').innerText()
  if (!legacyStatus.includes('Day 1 · 08:')) throw new Error(`Old save did not use a safe default time: ${legacyStatus}`)
  await legacy.context.close()
  if (errors.length) throw new Error(`Browser errors: ${JSON.stringify(errors)}`)
  console.log(JSON.stringify({ dayScreenshot, nightScreenshot, activeTime, pausedTime, resumedTime, restoredTime, oldSaveTime: 'Day 1 · 08:00', browserErrors: errors.length }, null, 2))
} finally {
  await browser.close()
}
