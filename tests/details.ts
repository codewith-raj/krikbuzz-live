import { chromium, expect } from '@playwright/test'
import { randomUUID } from 'node:crypto'
import { groupFixtures, regions } from '../shared/rsc.ts'
import { isolated, mock } from './fixture.ts'

const clean = await isolated()
const { start } = await import('../server/app.ts')
const { advance } = await import('../server/game.ts')
const { syncClock } = await import('../server/scheduler.ts')
await syncClock()
const stop = await start(3296, false, false, mock)
const browser = await chromium.launch({
  channel: process.env.CHROME_CHANNEL || (process.platform === 'win32' ? 'chrome' : undefined),
})
try {
  const page = await browser.newPage({
    viewport: { width: 320, height: 780 },
    reducedMotion: 'reduce',
    deviceScaleFactor: 2,
  })
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.name))
  const root = 'http://localhost:3296'
  const fan = await page.request.post(root + '/api/auth/signup', {
    data: { name: 'Local fan', email: randomUUID() + '@example.test', password: randomUUID() },
  })
  expect(fan.ok()).toBeTruthy()
  await page.addInitScript(
    (session) => {
      sessionStorage.setItem('fan', JSON.stringify(session))
      PushManager.prototype.subscribe = async () => {
        throw new DOMException('Test permission denial', 'NotAllowedError')
      }
      PushManager.prototype.getSubscription = async () => null
      const end = Worker.prototype.terminate
      Worker.prototype.terminate = function () {
        document.body.dataset.stops = String(1 + Number(document.body.dataset.stops ?? 0))
        end.call(this)
      }
    },
    await fan.json(),
  )
  await page.route('**/demo/push', (route) => route.fulfill({ json: { key: 'local-test-only' } }))
  for (let i = 0; i < 30; i++) await advance('demo', true, 2)
  await advance('demo', true, 1)
  await page.goto(root + '/?matchId=demo')
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => true))
  const connection = page.locator('.preview')
  await expect(connection).toHaveText('Live')
  await connection.focus()
  await page.keyboard.press('Enter')
  await page.getByText('Enable alerts').click()
  await expect(page.locator('dialog')).toContainText('Notifications blocked')
  await page.keyboard.press('Escape')
  await expect(connection).toBeFocused()
  console.log('Denied push subscription, Escape and focus return passed')
  await page.getByText('Full scorecard', { exact: true }).click()
  await page.locator('.momentum summary').click()
  await expect(page.locator('.forecast')).toContainText('%')
  for (let i = 0; i < 8; i++) await advance('demo', true, 1)
  await expect(page.locator('.over-list button').last()).toContainText('9/0')
  await expect(page.locator('.forecast')).toContainText('%')
  const values = await page.locator('.forecast strong').innerText()
  expect([...values.matchAll(/(\d+)%/g)].reduce((sum, v) => sum + Number(v[1]), 0)).toBe(100)
  await page.keyboard.press('Escape')
  const stopped = await page.evaluate(() => Number(document.body.dataset.stops))
  expect(stopped).toBeGreaterThan(1)
  console.log('Eight rapid deliveries, worker cleanup and current 100% total passed', stopped)
  for (let i = 9; i < 30; i++) await advance('demo', true, 0)
  await advance('demo', true, 0)
  await expect(page.locator('.ai-total')).toContainText('Match 2')
  const longest = regions.reduce((a, b) => (a.name.length > b.name.length ? a : b))
  const game = groupFixtures.findIndex((pair) => pair.includes(regions.indexOf(longest))) + 1
  const archive = await browser.newPage({
    viewport: { width: 320, height: 780 },
    deviceScaleFactor: 2,
    serviceWorkers: 'block',
  })
  archive.on('pageerror', (e) => errors.push(e.name))
  await archive.route(/\/demo\/balls\?since=59&through=60$/, async (route) => {
    const response = await route.fetch()
    const data = await response.json()
    const saved = data.balls[0]
    saved.cycle = 107
    saved.score.cycle = 107
    saved.score.rsc = game
    saved.score.exhibition = false
    saved.score.result = 'Match tied'
    saved.score.runs = saved.score.first.runs
    await route.fulfill({ json: data })
  })
  await archive.goto(root + '/?matchId=demo')
  await expect(archive.locator('.preview')).toHaveText('Live')
  await archive.getByText('Previous result').click()
  const card = archive.locator('.result-preview canvas')
  await expect(card).toHaveAttribute('aria-label', new RegExp(longest.name))
  await expect(card).toHaveAttribute('aria-label', new RegExp('RSC · Match ' + game + ' ·'))
  await expect(archive.locator('.result-preview')).not.toContainText('Fixture 107')
  await expect(archive.getByText('Download PNG')).toBeEnabled()
  expect(
    await card.evaluate((element) => element.getBoundingClientRect().right <= innerWidth),
  ).toBeTruthy()
  const downloaded = archive.waitForEvent('download')
  await archive.getByText('Download PNG').click()
  const file = await downloaded
  expect(await file.failure()).toBeNull()
  expect(await card.evaluate((el) => (el as HTMLCanvasElement).toDataURL().length)).toBeGreaterThan(
    10000,
  )
  expect(errors).toEqual([])
  console.log(
    'Long-name RSC fixture double, 320px viewport, 2x scale and PNG download passed',
    longest.name,
  )
} finally {
  await browser.close()
  await stop()
  await clean()
}
