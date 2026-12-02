import { chromium } from 'playwright-core'

const url = process.env.CHIPOTLE_QA_URL ?? 'http://127.0.0.1:4173'
const executablePath = process.env.CHIPOTLE_CHROME_PATH ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
const browser = await chromium.launch({ executablePath, headless: true, args: ['--enable-webgl', '--ignore-gpu-blocklist'] })
const errors = []

function watch(page) {
  page.on('pageerror', error => errors.push(error.message))
  page.on('console', message => { if (message.type() === 'error') errors.push(message.text()) })
}

try {
  const context = await browser.newContext({ viewport: { width: 1280, height: 720 } })
  const page = await context.newPage()
  watch(page)
  await page.goto(url, { waitUntil: 'networkidle' })
  const results = await page.evaluate(async () => {
    // The Vite development server transpiles the same SaveStore used by the game.
    const { SaveStore, parseSave } = await import('/src/persistence/SaveStore.ts')
    const sizes = [0, 100, 1000, 5000]
    const samples = 30
    const storage = localStorage
    const sampleKey = 'chipotle-bowl:save:v1:benchmark-isolated'
    const summary = values => {
      const sorted = [...values].sort((a, b) => a - b)
      return { medianMs: sorted[Math.floor(sorted.length / 2)], worstMs: sorted.at(-1) }
    }
    const makeFixture = count => {
      const edits = Array.from({ length: count }, (_, index) => {
        const x = index % 100 - 50
        const z = Math.floor(index / 100) - 25
        return [x, 8, z, index < 4 ? 14 : index % 7 === 0 ? 0 : 2]
      })
      const chestCount = Math.min(count, 4)
      const chests = Array.from({ length: chestCount }, (_, index) => ({
        x: index - 50, y: 8, z: -25,
        slots: Array.from({ length: 16 }, (_, slot) => slot % 4 === 0 ? { item: 7, count: 32 } : null),
      }))
      const inventory = {
        slots: [{ item: 17, count: 1, durability: 42 }, { item: 7, count: 48 }, { item: 8, count: 16 }, ...Array(5).fill(null)],
        inventory: Array.from({ length: 24 }, (_, index) => index % 3 === 0 ? { item: 2, count: 64 } : null),
        crafting: Array(9).fill(null), cursor: null, cursorSource: null, selected: 0,
      }
      return { version: 1, seed: 'benchmark-isolated', edits, inventory,
        player: { x: 0.5, y: 18, z: 0.5, yaw: 0, pitch: 0 }, worldTimeSeconds: 900,
        drops: [{ block: 2, position: { x: 2.5, y: 18, z: 2.5 }, velocityY: 0, age: 30 }], chests }
    }
    const fixtures = new Map(sizes.map(size => [size, makeFixture(size)]))
    const data = new Map(sizes.map(size => [size, { serialize: [], write: [], total: [], bytes: 0 }]))
    const store = new SaveStore(storage)
    try {
      // Warm each path before recording. Rotate order so later samples do not favor one size.
      for (let round = -3; round < samples; round++) {
        for (const size of (round % 2 ? [...sizes].reverse() : sizes)) {
          const fixture = fixtures.get(size)
          let start = performance.now()
          const raw = JSON.stringify(fixture)
          const serializedMs = performance.now() - start
          if (round === 0) {
            if (!parseSave(raw, fixture.seed)) throw new Error(`Invalid benchmark fixture at ${size} edits`)
            data.get(size).bytes = new TextEncoder().encode(raw).byteLength
          }
          start = performance.now()
          storage.setItem(sampleKey, raw)
          const writeMs = performance.now() - start
          start = performance.now()
          if (!store.save(fixture)) throw new Error(`SaveStore rejected ${size}-edit fixture`)
          const totalMs = performance.now() - start
          if (round >= 0) {
            data.get(size).serialize.push(serializedMs)
            data.get(size).write.push(writeMs)
            data.get(size).total.push(totalMs)
          }
        }
      }
      const benchmark = sizes.map(edits => {
        const row = data.get(edits)
        return { edits, bytes: row.bytes, samples, serialization: summary(row.serialize), storageWrite: summary(row.write), saveStoreTotal: summary(row.total) }
      })
      // LocalStorage quota is origin and browser specific; probe only this disposable context.
      let quotaLowerBoundMiB = 0
      let quotaFailure = null
      const quotaKey = 'chipotle-bowl:benchmark-quota'
      try {
        for (let mib = 1; mib <= 16; mib++) {
          try { storage.setItem(quotaKey, 'x'.repeat(mib * 1024 * 1024)); quotaLowerBoundMiB = mib }
          catch (error) { quotaFailure = error?.name ?? String(error); break }
        }
      } finally {
        storage.removeItem(quotaKey)
      }
      return { benchmark, quotaLowerBoundMiB, quotaFailure }
    } finally {
      storage.removeItem(sampleKey)
      storage.removeItem(store.key('benchmark-isolated'))
    }
  })
  await context.close()

  // Run the actual game with a large but valid disposable save. Compare frame gaps
  // before and around a hotbar-triggered save; headless Chrome timing is noisy.
  const playContext = await browser.newContext({ viewport: { width: 1280, height: 720 } })
  const playPage = await playContext.newPage()
  watch(playPage)
  await playPage.addInitScript(() => {
    const edits = Array.from({ length: 5000 }, (_, index) => [index % 100 - 50, 8, Math.floor(index / 100) - 25, 2])
    const save = { version: 1, seed: 'benchmark-play', edits,
      inventory: { slots: Array(8).fill(null), inventory: Array(24).fill(null), crafting: Array(9).fill(null), cursor: null, cursorSource: null, selected: 0 },
      player: { x: 0.5, y: 18, z: 0.5, yaw: 0, pitch: 0 }, worldTimeSeconds: 900, drops: [], chests: [] }
    const key = 'chipotle-bowl:save:v1:benchmark-play'
    if (localStorage.getItem(key) === null) localStorage.setItem(key, JSON.stringify(save))
  })
  await playPage.goto(url, { waitUntil: 'networkidle' })
  await playPage.locator('#seed').fill('benchmark-play')
  await playPage.locator('#seed-form button').click()
  await playPage.locator('#play').click()
  await playPage.waitForFunction(() => document.pointerLockElement instanceof HTMLCanvasElement)
  await playPage.evaluate(() => {
    window.__saveFrames = { frames: [], writes: [] }
    const original = Storage.prototype.setItem
    Storage.prototype.setItem = function (key, value) {
      const start = performance.now()
      try { return original.call(this, key, value) }
      finally {
        if (key === 'chipotle-bowl:save:v1:benchmark-play') window.__saveFrames.writes.push({ start, end: performance.now() })
      }
    }
    const frame = time => { window.__saveFrames.frames.push(time); requestAnimationFrame(frame) }
    requestAnimationFrame(frame)
  })
  await playPage.waitForTimeout(2200)
  const triggerTime = await playPage.evaluate(() => performance.now())
  await playPage.keyboard.press('Digit2')
  await playPage.waitForFunction(() => window.__saveFrames?.writes.length > 0, undefined, { timeout: 5000 })
  await playPage.waitForTimeout(700)
  const frameTiming = await playPage.evaluate(trigger => {
    const { frames, writes } = window.__saveFrames
    const gaps = frames.slice(1).map((time, index) => ({ time, ms: time - frames[index] }))
    const baseline = gaps.filter(gap => gap.time < trigger - 200).map(gap => gap.ms)
    const aroundSave = gaps.filter(gap => gap.time >= trigger - 200 && gap.time <= writes[0].end + 500).map(gap => gap.ms)
    return { baselineFrames: baseline.length, baselineMaxMs: Math.max(...baseline), saveWindowFrames: aroundSave.length,
      saveWindowMaxMs: Math.max(...aroundSave), writeMs: writes[0].end - writes[0].start,
      persistedSelection: JSON.parse(localStorage.getItem('chipotle-bowl:save:v1:benchmark-play')).inventory.selected }
  }, triggerTime)
  if (frameTiming.persistedSelection !== 1) throw new Error('Gameplay save did not persist the selected hotbar slot')
  await playPage.reload({ waitUntil: 'networkidle' })
  await playPage.locator('#seed').fill('benchmark-play')
  await playPage.locator('#seed-form button').click()
  const restored = await playPage.evaluate(() => ({
    edits: JSON.parse(localStorage.getItem('chipotle-bowl:save:v1:benchmark-play')).edits.length,
    selected: document.querySelector('.palette-slot.selected')?.getAttribute('data-slot'),
  }))
  if (restored.edits !== 5000 || restored.selected !== '1') throw new Error(`Gameplay reload failed: ${JSON.stringify(restored)}`)
  await playContext.close()
  if (errors.length) throw new Error(`Browser errors: ${errors.join(' | ')}`)
  console.log(JSON.stringify({ ...results, frameTiming, restored, browserErrors: errors }, null, 2))
} finally {
  await browser.close()
}
