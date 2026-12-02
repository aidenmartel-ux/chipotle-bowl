import { chromium } from 'playwright-core'

const url = process.env.CHIPOTLE_QA_URL ?? 'http://127.0.0.1:4173'
const executablePath = process.env.CHIPOTLE_CHROME_PATH ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
const browser = await chromium.launch({ executablePath, headless: true, args: ['--enable-webgl', '--ignore-gpu-blocklist'] })

try {
  const page = await browser.newPage()
  await page.goto(url, { waitUntil: 'networkidle' })
  const results = await page.evaluate(async () => {
    const { World } = await import('/src/world/World.ts')
    const { GroundCover } = await import('/src/render/GroundCover.ts')
    const { meshChunk } = await import('/src/render/ChunkMesher.ts')
    const samples = []
    for (let run = 0; run < 8; run++) {
      for (const version of [1, 2]) {
        const world = new World(`cover-profile-${run}`, version)
        const start = performance.now()
        world.generateRegion(-2, 1, -2, 1)
        const generated = performance.now()
        for (let z = -2; z <= 1; z++) for (let x = -2; x <= 1; x++) meshChunk(world, world.getChunk(x, z)).dispose()
        const meshed = performance.now()
        const scene = { add() {}, remove() {} }
        const cover = new GroundCover(scene, world)
        let plants = 0
        const { groundPlantsInChunk } = await import('/src/world/GroundCover.ts')
        for (let z = -2; z <= 1; z++) for (let x = -2; x <= 1; x++) {
          plants += groundPlantsInChunk(world, x, z).length
          cover.updateChunk(x, z)
        }
        const covered = performance.now()
        cover.dispose()
        samples.push({ version, generationMs: generated - start, meshingMs: meshed - generated,
          coverMs: covered - meshed, plants })
      }
    }
    return samples
  })
  const summary = [1, 2].map(version => {
    const rows = results.filter(row => row.version === version).slice(2)
    const median = key => [...rows.map(row => row[key])].sort((a, b) => a - b)[Math.floor(rows.length / 2)]
    const worst = key => Math.max(...rows.map(row => row[key]))
    return { version, samples: rows.length,
      medianGenerationMs: Number(median('generationMs').toFixed(1)), worstGenerationMs: Number(worst('generationMs').toFixed(1)),
      medianMeshingMs: Number(median('meshingMs').toFixed(1)), worstMeshingMs: Number(worst('meshingMs').toFixed(1)),
      medianCoverMs: Number(median('coverMs').toFixed(1)), worstCoverMs: Number(worst('coverMs').toFixed(1)),
      plants: rows.map(row => row.plants) }
  })
  console.log(JSON.stringify({ chromeVersion: browser.version(), summary }, null, 2))
} finally {
  await browser.close()
}
