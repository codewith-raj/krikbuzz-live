import { isolated } from './fixture.ts'
import { spawn } from 'node:child_process'
import { createWriteStream, mkdirSync } from 'node:fs'
import { chromium } from '@playwright/test'
mkdirSync('.local', { recursive: true })
const done = await isolated()
const { start } = await import('../server/app.ts')
const { worker } = await import('../server/jobs.ts')
const mode = process.argv[2],
  port = mode === 'clock' ? 3289 : mode === 'soak' ? 3294 : 3288,
  base = 'http://localhost:' + port
const stop = await start(port)
const cpu = process.cpuUsage(),
  startAt = Date.now()
const off = worker(async () => {
  await new Promise((r) => setTimeout(r, 1800))
  throw Error('provider down')
})
async function run(args: string[], file: string | number) {
  const child = spawn(process.execPath, args)
  const out = createWriteStream('.local/' + (mode === 'soak' ? 'recheck' : mode) + file + '.log')
  child.stdout.pipe(out)
  child.stderr.pipe(out, { end: false })
  await new Promise((r) =>
    child.on('exit', (code) => {
      console.log(file, code)
      if (code) process.exitCode = 1
      r(code)
    }),
  )
}
try {
  if (mode === 'clock') await run(['tests/clock.mjs', base], 'probe')
  else if (mode === 'soak')
    await Promise.all(
      [50, 100].map((n) =>
        run(['tests/soak.mjs', base, '.local/recheck25-' + n + '.json', String(n), '--quarter'], n),
      ),
    )
  else {
    const browser = await chromium.launch({ channel: 'chrome' })
    try {
      const p = await browser.newPage()
      for (const width of [390, 1440]) {
        await p.setViewportSize({ width, height: 900 })
        await p.goto(base + '/?matchId=demo')
        await p.waitForSelector('.preview')
        await p.waitForTimeout(850)
        await p.screenshot({ path: '.local/' + mode + width + '.png' })
      }
    } finally {
      await browser.close()
    }
    await Promise.all(
      [50, 100].map((n) =>
        run(
          [
            '--import',
            'tsx',
            'tests/load.ts',
            '--base-url',
            base,
            '--clients',
            String(n),
            '--balls',
            '30',
          ],
          n,
        ),
      ),
    )
  }
} finally {
  console.log({
    elapsed: Date.now() - startAt,
    cpu: process.cpuUsage(cpu),
    maxRSS: process.resourceUsage().maxRSS,
  })
  off()
  await stop()
  await done()
}
