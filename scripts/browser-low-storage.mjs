import { chromium } from 'playwright-core'

const url = process.env.CHIPOTLE_QA_URL ?? 'http://127.0.0.1:4173'
const executablePath = process.env.CHIPOTLE_CHROME_PATH ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
const browser = await chromium.launch({ executablePath, headless: true, args: ['--enable-webgl', '--ignore-gpu-blocklist'] })
const errors = []

function validSave(seed) {
  return { version: 1, seed, edits: [[0, 19, -3, 2], [0, 19, -4, 3]], drops: [], chests: [], worldTimeSeconds: 400,
    inventory: { slots: [{ item: 2, count: 64 }, ...Array(7).fill(null)], inventory: Array(24).fill(null),
      crafting: Array(9).fill(null), cursor: null, cursorSource: null, selected: 0 },
    player: { x: 0.5, y: 18, z: 0.5, yaw: 0, pitch: -0.1 } }
}

async function open(seed, raw) {
  const context = await browser.newContext({ viewport: { width: 1280, height: 720 } })
  const page = await context.newPage()
  page.on('pageerror', error => errors.push(error.message))
  page.on('console', message => { if (message.type() === 'error') errors.push(message.text()) })
  const key = `chipotle-bowl:save:v1:${seed}`
  await page.addInitScript(({ key, raw }) => {
    if (localStorage.getItem(key) === null) localStorage.setItem(key, raw)
  }, { key, raw })
  await page.goto(url, { waitUntil: 'networkidle' })
  await page.locator('#seed').fill(seed)
  await page.locator('#seed-form button').click()
  return { context, page, key }
}

async function fillNearQuota(page) {
  return page.evaluate(() => {
    const key = 'chipotle-bowl:near-quota-fixture'
    let low = 0
    let high = 8 * 1024 * 1024
    let failedWith = null
    while (high - low > 1) {
      const middle = Math.floor((high + low) / 2)
      try { localStorage.setItem(key, 'x'.repeat(middle)); low = middle }
      catch (error) { failedWith = error?.name ?? String(error); high = middle }
    }
    if (failedWith !== 'QuotaExceededError' || low < 1024 * 1024) throw new Error(`Quota fixture did not fill storage: ${low}, ${failedWith}`)
    return { fillerCharacters: low, firstRejectedCharacters: high, error: failedWith }
  })
}

try {
  const seed = 'near-quota-valid'
  const original = JSON.stringify(validSave(seed))
  const valid = await open(seed, original)
  const quota = await fillNearQuota(valid.page)
  await valid.page.locator('#play').click()
  await valid.page.waitForFunction(() => document.pointerLockElement instanceof HTMLCanvasElement)
  await valid.page.locator('canvas').dispatchEvent('mousedown', { button: 0 })
  await valid.page.waitForTimeout(700)
  await valid.page.locator('canvas').dispatchEvent('mouseup', { button: 0 })
  await valid.page.waitForFunction(() => document.querySelector('#coordinates')?.textContent?.includes('Save failed; current progress was not written.'), undefined, { timeout: 5000 })
  const failedRaw = await valid.page.evaluate(key => localStorage.getItem(key), valid.key)
  if (failedRaw !== original) throw new Error('Quota failure replaced an earlier valid save')
  const beforeJump = Number((await valid.page.locator('#coordinates').innerText()).match(/Y (-?\d+\.\d+)/)?.[1])
  await valid.page.keyboard.down('Space')
  await valid.page.waitForFunction(y => Number(document.querySelector('#coordinates')?.textContent?.match(/Y (-?\d+\.\d+)/)?.[1]) > y + 0.05, beforeJump)
  await valid.page.keyboard.up('Space')
  await valid.page.evaluate(() => {
    localStorage.removeItem('chipotle-bowl:near-quota-fixture')
    window.dispatchEvent(new Event('pagehide'))
  })
  const recovered = await valid.page.evaluate(key => JSON.parse(localStorage.getItem(key)), valid.key)
  if (!recovered.edits.some(edit => edit[0] === 0 && edit[1] === 19 && edit[2] === -3 && edit[3] === 0) || recovered.drops.length === 0) {
    throw new Error('Progress did not save after freeing storage')
  }
  await valid.page.reload({ waitUntil: 'networkidle' })
  const reloaded = await valid.page.evaluate(key => JSON.parse(localStorage.getItem(key)), valid.key)
  if (JSON.stringify(reloaded.edits) !== JSON.stringify(recovered.edits) || reloaded.drops.length !== recovered.drops.length) {
    throw new Error('Recovered edit or drop changed on reload')
  }
  await valid.context.close()

  const brokenSeed = 'near-quota-invalid'
  const malformed = '{bad original save'
  const broken = await open(brokenSeed, malformed)
  const backupQuota = await fillNearQuota(broken.page)
  await broken.page.locator('#play').click()
  await broken.page.waitForFunction(() => document.pointerLockElement instanceof HTMLCanvasElement)
  await broken.page.keyboard.press('Digit2')
  await broken.page.waitForFunction(() => document.querySelector('#coordinates')?.textContent?.includes('Save failed; current progress was not written.'), undefined, { timeout: 5000 })
  const backupFailure = await broken.page.evaluate(key => ({ raw: localStorage.getItem(key), backupKeys: Object.keys(localStorage).filter(value => value.startsWith(`${key}:invalid-backup:`)) }), broken.key)
  if (backupFailure.raw !== malformed || backupFailure.backupKeys.length !== 0) throw new Error('Near-quota backup failure changed the malformed original')
  await broken.page.evaluate(() => {
    localStorage.removeItem('chipotle-bowl:near-quota-fixture')
    window.dispatchEvent(new Event('pagehide'))
  })
  const backupRecovery = await broken.page.evaluate(key => {
    const backupKey = Object.keys(localStorage).find(value => value.startsWith(`${key}:invalid-backup:`))
    return { backup: backupKey ? localStorage.getItem(backupKey) : null, save: JSON.parse(localStorage.getItem(key)) }
  }, broken.key)
  if (backupRecovery.backup !== malformed || backupRecovery.save.inventory.selected !== 1) throw new Error('Malformed original was not backed up before recovery')
  await broken.context.close()
  if (errors.length) throw new Error(`Browser errors: ${errors.join(' | ')}`)
  console.log(JSON.stringify({ quota, priorValidSavePreserved: failedRaw === original,
    gameplayContinuedAfterFailure: true, recoveredEdits: recovered.edits.length, recoveredDrops: recovered.drops.length,
    backupQuota, malformedOriginalPreserved: backupFailure.raw === malformed,
    backupCreatedAfterSpaceFreed: backupRecovery.backup === malformed, browserErrors: errors.length }, null, 2))
} finally {
  await browser.close()
}
