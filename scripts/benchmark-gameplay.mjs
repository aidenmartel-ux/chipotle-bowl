import { chromium } from 'playwright-core'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const url = process.env.CHIPOTLE_QA_URL ?? 'http://127.0.0.1:4173'
const executablePath = process.env.CHIPOTLE_CHROME_PATH ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
const viewport = { width: 1280, height: 720 }
const browser = await chromium.launch({ executablePath, headless: true,
  args: ['--enable-webgl', '--ignore-gpu-blocklist', '--enable-precise-memory-info'] })
const errors = []

function fixture(seed, overrides = {}) {
  return {
    version: 1, seed, edits: [], drops: [], chests: [], worldTimeSeconds: 400,
    inventory: { slots: Array(8).fill(null), inventory: Array(24).fill(null), crafting: Array(9).fill(null),
      cursor: null, cursorSource: null, selected: 0 },
    player: { x: 0.5, y: 18, z: 0.5, yaw: 0, pitch: 0 }, ...overrides,
  }
}

async function openWorld(seed, save = fixture(seed)) {
  const context = await browser.newContext({ viewport })
  const page = await context.newPage()
  page.on('pageerror', error => errors.push(error.message))
  page.on('console', message => { if (message.type() === 'error') errors.push(message.text()) })
  await page.addInitScript(payload => {
    const key = `chipotle-bowl:save:v1:${payload.seed}`
    if (localStorage.getItem(key) === null) localStorage.setItem(key, JSON.stringify(payload))
  }, save)
  await page.goto(url, { waitUntil: 'networkidle' })
  await page.locator('#seed').fill(seed)
  await page.locator('#seed-form button').click()
  await page.locator('#play').click()
  await page.waitForFunction(() => document.pointerLockElement instanceof HTMLCanvasElement)
  await page.waitForTimeout(350)
  return { context, page }
}

function percentile(sorted, fraction) {
  return sorted[Math.min(sorted.length - 1, Math.ceil(sorted.length * fraction) - 1)]
}

function position(status) {
  const match = status.match(/X (-?\d+\.\d+) · Y (-?\d+\.\d+) · Z (-?\d+\.\d+)/)
  if (!match) throw new Error(`Missing coordinates: ${status}`)
  return { x: Number(match[1]), y: Number(match[2]), z: Number(match[3]) }
}

async function sample(page, name, action) {
  const before = position(await page.locator('#coordinates').innerText())
  const beforeState = await page.evaluate(() => ({
    heapBytes: performance.memory?.usedJSHeapSize ?? null,
    chunks: Number(document.querySelector('#coordinates')?.textContent?.match(/(\d+) chunks/)?.[1]),
  }))
  await page.evaluate(() => {
    const tracker = { active: true, frames: [], writes: [] }
    window.__gameplayBenchmark = tracker
    const frame = time => {
      if (!tracker.active) return
      tracker.frames.push(time)
      requestAnimationFrame(frame)
    }
    requestAnimationFrame(frame)
  })
  await action()
  const raw = await page.evaluate(() => {
    const tracker = window.__gameplayBenchmark
    tracker.active = false
    return { frames: tracker.frames, writes: tracker.writes,
      heapBytes: performance.memory?.usedJSHeapSize ?? null,
      chunks: Number(document.querySelector('#coordinates')?.textContent?.match(/(\d+) chunks/)?.[1]) }
  })
  const frames = raw.frames
  if (frames.length < 30) throw new Error(`${name}: too few animation frames (${frames.length})`)
  const durations = frames.slice(1).map((time, index) => time - frames[index])
  const sorted = [...durations].sort((a, b) => a - b)
  const after = position(await page.locator('#coordinates').innerText())
  return { name, seconds: Number(((frames.at(-1) - frames[0]) / 1000).toFixed(2)), frames: durations.length,
    averageFps: Number((durations.length * 1000 / (frames.at(-1) - frames[0])).toFixed(1)),
    onePercentLowFps: Number((1000 / percentile(sorted, 0.99)).toFixed(1)),
    medianMs: Number(percentile(sorted, 0.5).toFixed(1)), p95Ms: Number(percentile(sorted, 0.95).toFixed(1)),
    p99Ms: Number(percentile(sorted, 0.99).toFixed(1)), maxMs: Number(sorted.at(-1).toFixed(1)),
    over50Ms: durations.filter(ms => ms >= 50).length, before, after,
    chunksBefore: beforeState.chunks, chunksAfter: raw.chunks,
    heapBeforeMiB: beforeState.heapBytes === null ? null : Number((beforeState.heapBytes / 1048576).toFixed(1)),
    heapAfterMiB: raw.heapBytes === null ? null : Number((raw.heapBytes / 1048576).toFixed(1)) }
}

async function hold(page, keys, ms) {
  for (const key of keys) await page.keyboard.down(key)
  try { await page.waitForTimeout(ms) }
  finally { for (const key of keys.slice().reverse()) await page.keyboard.up(key) }
}

async function sprintWithJumps(page, hops, direction = 'KeyW') {
  await page.keyboard.down(direction)
  await page.keyboard.down('ShiftLeft')
  try {
    for (let index = 0; index < hops; index++) {
      await page.keyboard.down('Space')
      await page.waitForTimeout(180)
      await page.keyboard.up('Space')
      await page.waitForTimeout(250)
    }
  } finally {
    await page.keyboard.up('ShiftLeft')
    await page.keyboard.up(direction)
  }
}

try {
  const run = await openWorld('perf-route-10', fixture('perf-route-10', {
    player: { x: 1.5, y: 17, z: 0.5, yaw: 0, pitch: 0 },
  }))
  const browserInfo = await run.page.evaluate(() => {
    const gl = document.querySelector('canvas')?.getContext('webgl2')
    const debug = gl?.getExtension('WEBGL_debug_renderer_info')
    return { userAgent: navigator.userAgent, webglRenderer: debug ? gl.getParameter(debug.UNMASKED_RENDERER_WEBGL) : null }
  })
  const scenarios = []
  scenarios.push(await sample(run.page, 'idle-meadow', () => run.page.waitForTimeout(4000)))
  scenarios.push(await sample(run.page, 'walk-terrain', () => hold(run.page, ['KeyW'], 1200)))
  scenarios.push(await sample(run.page, 'sprint-new-chunks', () => sprintWithJumps(run.page, 28)))
  const travelStatus = await run.page.locator('#coordinates').innerText()
  await run.context.close()

  // Oscillate across X=0 on a flat lane, shifting the visible mesh window both ways.
  const repeat = await openWorld('perf-travel', fixture('perf-travel', {
    player: { x: 0.5, y: 19, z: -3.5, yaw: 0, pitch: 0 },
  }))
  for (let index = 0; index < 2; index++) {
    await hold(repeat.page, ['KeyA', 'ShiftLeft'], 700)
    await hold(repeat.page, ['KeyD', 'ShiftLeft'], 700)
  }
  const memorySession = await repeat.context.newCDPSession(repeat.page)
  const retainedMemory = async () => {
    await memorySession.send('HeapProfiler.collectGarbage')
    return repeat.page.evaluate(() => ({
      heapMiB: Number(((performance.memory?.usedJSHeapSize ?? 0) / 1048576).toFixed(1)),
      chunks: Number(document.querySelector('#coordinates')?.textContent?.match(/(\d+) chunks/)?.[1]),
      canvases: document.querySelectorAll('canvas').length,
    }))
  }
  const retainedBefore = await retainedMemory()
  const crossings = []
  const crossingSnapshots = []
  scenarios.push(await sample(repeat.page, 'repeated-chunk-crossings', async () => {
    for (let index = 0; index < 12; index++) {
      await hold(repeat.page, ['KeyA', 'ShiftLeft'], 700)
      crossings.push(position(await repeat.page.locator('#coordinates').innerText()).x)
      await hold(repeat.page, ['KeyD', 'ShiftLeft'], 700)
      crossings.push(position(await repeat.page.locator('#coordinates').innerText()).x)
      crossingSnapshots.push(await repeat.page.evaluate(() => ({
        heapMiB: Number(((performance.memory?.usedJSHeapSize ?? 0) / 1048576).toFixed(1)),
        chunks: Number(document.querySelector('#coordinates')?.textContent?.match(/(\d+) chunks/)?.[1]),
      })))
    }
  }))
  const retainedAfter = await retainedMemory()
  await memorySession.detach()
  await repeat.context.close()

  const groveSave = fixture('chipotle-bowl', { player: { x: 25.5, y: 40, z: 25.5, yaw: 0, pitch: 0 } })
  const grove = await openWorld('chipotle-bowl', groveSave)
  await grove.page.waitForTimeout(2500)
  scenarios.push(await sample(grove.page, 'umbral-grove-movement', async () => {
    await sprintWithJumps(grove.page, 10)
    await sprintWithJumps(grove.page, 10, 'KeyD')
  }))
  const groveScreenshot = join(tmpdir(), 'chipotle-milestone-c-grove.png')
  await grove.page.screenshot({ path: groveScreenshot })
  const groveStatus = await grove.page.locator('#coordinates').innerText()
  await grove.context.close()

  // A checkerboard lattice exposes many faces inside the normal 16-mesh view.
  const denseEdits = Array.from({ length: 1600 }, (_, index) => {
    const x = index % 40 - 20
    const z = Math.floor(index / 40) - 20
    return [x, (x + z) % 2 === 0 ? 20 : 22, z, 7]
  })
  const dense = await openWorld('perf-dense', fixture('perf-dense', { edits: denseEdits }))
  scenarios.push(await sample(dense.page, 'dense-1600-placed-blocks', () => dense.page.waitForTimeout(4000)))
  const denseScreenshot = join(tmpdir(), 'chipotle-milestone-c-dense.png')
  await dense.page.screenshot({ path: denseScreenshot })
  const denseSavedEdits = await dense.page.evaluate(() => JSON.parse(localStorage.getItem('chipotle-bowl:save:v1:perf-dense')).edits.length)
  await dense.context.close()

  const editSave = fixture('perf-edits', {
    edits: [[0, 19, -3, 2], [0, 19, -4, 3]], player: { x: 0.5, y: 18, z: 0.5, yaw: 0, pitch: -0.1 },
    inventory: { slots: [{ item: 2, count: 64 }, ...Array(7).fill(null)], inventory: Array(24).fill(null),
      crafting: Array(9).fill(null), cursor: null, cursorSource: null, selected: 0 },
  })
  const edit = await openWorld('perf-edits', editSave)
  const editsBefore = await edit.page.evaluate(() => JSON.parse(localStorage.getItem('chipotle-bowl:save:v1:perf-edits')).edits.length)
  scenarios.push(await sample(edit.page, 'mining-placement', async () => {
    for (let index = 0; index < 8; index++) {
      await edit.page.locator('canvas').dispatchEvent('mousedown', { button: 0 })
      await edit.page.waitForTimeout(650)
      await edit.page.locator('canvas').dispatchEvent('mouseup', { button: 0 })
      await edit.page.locator('canvas').dispatchEvent('mousedown', { button: 2 })
      await edit.page.waitForTimeout(100)
    }
  }))
  await edit.page.waitForTimeout(500)
  const editState = await edit.page.evaluate(() => JSON.parse(localStorage.getItem('chipotle-bowl:save:v1:perf-edits')))
  await edit.context.close()

  const drops = Array.from({ length: 36 }, (_, index) => ({ block: 2,
    position: { x: 0.5, y: 18.1, z: -2.5 - Math.floor(index / 4) }, velocityY: 0, age: 1 }))
  const drop = await openWorld('perf-drops', fixture('perf-drops', { drops }))
  scenarios.push(await sample(drop.page, 'collect-36-drops', () => hold(drop.page, ['KeyW'], 3500)))
  await drop.page.waitForTimeout(400)
  const dropState = await drop.page.evaluate(() => JSON.parse(localStorage.getItem('chipotle-bowl:save:v1:perf-drops')))
  await drop.context.close()

  const dusk = await openWorld('perf-dusk', fixture('perf-dusk', { worldTimeSeconds: 899 }))
  const timeBefore = await dusk.page.locator('#coordinates').innerText()
  scenarios.push(await sample(dusk.page, 'dusk-transition', () => hold(dusk.page, ['KeyW'], 5000)))
  const timeAfter = await dusk.page.locator('#coordinates').innerText()
  await dusk.context.close()

  const saveEdits = Array.from({ length: 5000 }, (_, index) => [index % 100 - 50, 8, Math.floor(index / 100) - 25, 2])
  const saving = await openWorld('perf-saving', fixture('perf-saving', { edits: saveEdits }))
  await saving.page.evaluate(() => {
    const original = Storage.prototype.setItem
    Storage.prototype.setItem = function (key, value) {
      if (key === 'chipotle-bowl:save:v1:perf-saving' && window.__gameplayBenchmark) {
        const start = performance.now()
        try { return original.call(this, key, value) }
        finally { window.__gameplayBenchmark.writes.push(performance.now() - start) }
      }
      return original.call(this, key, value)
    }
  })
  scenarios.push(await sample(saving.page, 'movement-and-saving', async () => {
    await saving.page.keyboard.down('KeyW')
    try {
      await saving.page.waitForTimeout(1000)
      await saving.page.keyboard.press('Digit2')
      await saving.page.waitForTimeout(4500)
    } finally { await saving.page.keyboard.up('KeyW') }
  }))
  const savingState = await saving.page.evaluate(() => ({
    selected: JSON.parse(localStorage.getItem('chipotle-bowl:save:v1:perf-saving')).inventory.selected,
    edits: JSON.parse(localStorage.getItem('chipotle-bowl:save:v1:perf-saving')).edits.length,
    writesMs: window.__gameplayBenchmark.writes,
  }))
  await saving.context.close()

  if (scenarios.find(row => row.name === 'sprint-new-chunks').after.z > -32) throw new Error(`Sprint did not cross two chunk edges: ${travelStatus}`)
  const crossingCount = crossings.slice(1).filter((x, index) => x * crossings[index] < 0).length
  if (crossingCount < 10) throw new Error(`Repeated crossing route crossed X=0 only ${crossingCount} times: ${crossings}`)
  if (denseSavedEdits !== 1600) throw new Error(`Dense fixture lost edits: ${denseSavedEdits}`)
  if (editState.drops.length === 0 || editState.inventory.slots[0]?.count >= 64) {
    throw new Error(`Mining/placement did not complete: ${JSON.stringify({ edits: editState.edits, drops: editState.drops.length, stack: editState.inventory.slots[0] })}`)
  }
  if (dropState.drops.length >= 36) throw new Error('Walking did not collect any drops')
  if (savingState.selected !== 1 || savingState.edits !== 5000 || savingState.writesMs.length === 0) throw new Error(`Active save failed: ${JSON.stringify(savingState)}`)
  if (errors.length) throw new Error(`Browser errors: ${errors.join(' | ')}`)
  console.log(JSON.stringify({ chromeVersion: browser.version(), viewport, headless: true, ...browserInfo,
    scenarios, travelStatus, crossingCount, crossingSnapshots, retainedBefore, retainedAfter, groveStatus, groveScreenshot,
    denseSavedEdits, denseScreenshot, editWorkload: { initialEdits: editsBefore, finalEdits: editState.edits.length,
      dropsCreated: editState.drops.length, dirtStackRemaining: editState.inventory.slots[0]?.count ?? 0 },
    drops: { initial: 36, remaining: dropState.drops.length }, dusk: { before: timeBefore, after: timeAfter },
    saving: savingState, browserErrors: errors.length }, null, 2))
} finally {
  await browser.close()
}
