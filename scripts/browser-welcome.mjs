import { chromium } from 'playwright-core'

const url = process.env.CHIPOTLE_QA_URL ?? 'http://127.0.0.1:4174'
const browser = await chromium.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: true,
  args: ['--enable-webgl', '--ignore-gpu-blocklist'] })
const errors = []

try {
  const context = await browser.newContext({ viewport: { width: 1280, height: 720 } })
  const page = await context.newPage()
  page.on('pageerror', error => errors.push(error.message))
  page.on('console', message => { if (message.type() === 'error') errors.push(message.text()) })
  await page.goto(url, { waitUntil: 'networkidle' })
  await page.locator('#welcome-message').waitFor({ state: 'visible' })
  if (await page.evaluate(() => document.pointerLockElement !== null)) throw new Error('Welcome captured the pointer before entry')
  if (await page.locator('#welcome-message').count() !== 1) throw new Error('Duplicate welcome overlays')
  const message = await page.locator('#welcome-message').innerText()
  for (const line of ['¡Bienvenido a Chipotle Bowl!', 'Es básicamente Minecraft, pero todos los objetos están en español.',
    '¡Disfruta del juego!', 'TRANSLATION', 'Welcome to Chipotle Bowl!',
    "It's basically Minecraft, but all the items are in Spanish. Enjoy the game!"]) {
    if (!message.includes(line)) throw new Error(`Missing welcome text: ${line}`)
  }
  await page.locator('#welcome-enter').click()
  await page.waitForFunction(() => document.pointerLockElement instanceof HTMLCanvasElement)
  if (await page.locator('#welcome-message').isVisible()) throw new Error('Button did not dismiss welcome')
  const start = await page.locator('#coordinates').innerText()
  await page.keyboard.down('KeyW')
  await page.waitForTimeout(450)
  await page.keyboard.up('KeyW')
  const moved = await page.locator('#coordinates').innerText()
  if (start === moved) throw new Error('Welcome button failed to start movement')
  await page.evaluate(() => document.exitPointerLock())
  await page.locator('#menu').waitFor({ state: 'visible' })
  await page.locator('#play').click()
  await page.waitForFunction(() => document.pointerLockElement instanceof HTMLCanvasElement)
  if (await page.locator('#welcome-message').isVisible()) throw new Error('Welcome repeated on resume')
  await page.keyboard.press('Digit2')
  await page.waitForFunction(() => JSON.parse(localStorage.getItem('chipotle-bowl:save:v1:chipotle-bowl') ?? '{}').inventory?.selected === 1)
  await page.reload({ waitUntil: 'networkidle' })
  await page.locator('#welcome-message').waitFor({ state: 'visible' })
  await page.keyboard.press('Escape')
  if (await page.locator('#welcome-message').isVisible() || await page.evaluate(() => document.pointerLockElement !== null)) {
    throw new Error('Escape did not dismiss welcome safely')
  }
  await page.locator('#play').click()
  await page.waitForFunction(() => document.pointerLockElement instanceof HTMLCanvasElement)
  if (await page.locator('#welcome-message').isVisible()) throw new Error('Dismissed welcome returned on saved-world entry')
  await page.reload({ waitUntil: 'networkidle' })
  await page.locator('#welcome-message').waitFor({ state: 'visible' })
  await page.waitForFunction(() => !document.querySelector('#welcome-message')?.classList.contains('visible'), undefined, { timeout: 11_000 })
  if (await page.evaluate(() => document.pointerLockElement !== null)) throw new Error('Welcome timeout captured the pointer')
  await page.locator('#play').click()
  await page.waitForFunction(() => document.pointerLockElement instanceof HTMLCanvasElement)
  await context.close()

  const small = await browser.newContext({ viewport: { width: 375, height: 600 } })
  const smallPage = await small.newPage()
  smallPage.on('pageerror', error => errors.push(error.message))
  await smallPage.goto(url, { waitUntil: 'networkidle' })
  await smallPage.locator('#welcome-message').waitFor({ state: 'visible' })
  const bounds = await smallPage.locator('#welcome-message').evaluate(element => {
    const rect = element.getBoundingClientRect()
    return { top: rect.top, bottom: rect.bottom, left: rect.left, right: rect.right,
      scrollHeight: element.scrollHeight, clientHeight: element.clientHeight, width: innerWidth, height: innerHeight,
      pointerEvents: getComputedStyle(element).pointerEvents, buttonVisible: (() => {
        const button = element.querySelector('button').getBoundingClientRect()
        return button.top >= rect.top && button.bottom <= rect.bottom
      })() }
  })
  if (bounds.top < 0 || bounds.bottom > bounds.height || bounds.left < 0 || bounds.right > bounds.width ||
    bounds.scrollHeight > bounds.clientHeight || bounds.pointerEvents !== 'none' || !bounds.buttonVisible) {
    throw new Error(`Welcome did not fit or intercepts input: ${JSON.stringify(bounds)}`)
  }
  await small.close()
  if (errors.length) throw new Error(`Browser errors: ${errors.join(' | ')}`)
  console.log(JSON.stringify({ fresh: true, buttonEntered: true, moved: true, escapeDismissed: true,
    timedOut: true, resumeSkipped: true, savedWorldShown: true, smallViewport: bounds, errors }))
} finally {
  await browser.close()
}
