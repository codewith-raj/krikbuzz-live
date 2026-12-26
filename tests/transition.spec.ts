import { test, expect } from '@playwright/test'
import { isolated, mock } from './fixture.ts'
test('Room and fixture changes archive answers and close stale panels', async ({ page }) => {
  const clean = await isolated()
  const { start } = await import('../server/app.ts')
  const { advance } = await import('../server/game.ts')
  const { syncClock } = await import('../server/scheduler.ts')
  await syncClock()
  const stop = await start(3291, false, false, mock)
  try {
    for (const x of [4, 2, 1, 0, 'wicket', 1] as const) await advance('demo', true, x)
    await page.goto('http://localhost:3291/?matchId=demo')
    await expect(page.locator('.preview')).toHaveText('Live')
    const ask = page.locator('#ask')
    await ask.getByText('Last over runs?').click()
    await expect(ask.locator('.answer p')).toContainText('8')
    await ask.getByText('Show 6 balls').click()
    await expect(page.locator('dialog')).toBeVisible()
    for (let n = 0; n < 24; n++) await advance('demo', true, 0)
    await advance('demo', true, 4)
    await page.keyboard.press('Escape')
    await page.getByText('Full scorecard', { exact: true }).click()
    await page.locator('.momentum summary').click()
    await expect(page.locator('.forecast')).toContainText('%')
    await expect(page.locator('.momentum circle')).toHaveCount(1)
    await expect(page.locator('.momentum polyline').first()).toHaveAttribute('points', /312,/)
    await page.locator('.over-list button').first().click()
    await expect(page.locator('dialog')).toContainText('Over details')
    for (let n = 0; n < 2; n++) await advance('demo', true, 4)
    await advance('demo', true, 'wide')
    await expect(page.locator('.ai-total')).toContainText('Match 2')
    await expect(ask.locator('.answer')).toHaveCount(0)
    await expect(page.locator('dialog')).not.toBeVisible()
    await expect(page.getByRole('timer')).toBeVisible()
    await ask.getByText('History', { exact: true }).click()
    await ask.locator('.ai-history li button').first().click()
    await expect(ask.locator('.answer')).toContainText('Match 1')
    const release = Promise.withResolvers<void>()
    const captured = Promise.withResolvers<void>()
    await page.route(
      '**/demo/ask',
      async (route) => {
        const response = await route.fetch()
        captured.resolve()
        await release.promise
        await route.fulfill({ response })
      },
      { times: 1 },
    )
    await ask.getByLabel('Question', { exact: true }).fill('Who bowled the last ball?')
    await ask.locator('.action').click()
    await captured.promise
    await page.locator('.preview').click()
    await page.getByText('Test reconnect').click()
    await expect(page.locator('.preview')).toContainText('Test offline')
    await page.getByText('Reconnect now').click()
    await expect(page.locator('.preview')).toHaveText('Live')
    await page.getByText('Previous result').click()
    await expect(page.locator('.result-preview canvas')).toHaveAttribute('width', '1440')
    await expect(page.locator('.result-preview canvas')).toHaveAttribute('aria-label', /Demo · Match 1/)
    await page.keyboard.press('Escape')
    await page.locator('.preview').click()
    await page.getByText('Test reconnect').click()
    await page.getByText('Previous result').click()
    for (let i = 0; i < 60; i++) await advance('demo', true, i === 30 ? 1 : 0)
    await advance('demo', true, 1)
    await page.evaluate(() => {
      const button = Array.from(document.querySelectorAll('button')).find(
        (b) => b.textContent === 'Reconnect now',
      )
      button?.click()
    })
    await expect(page.locator('.ai-total')).toContainText('Match 3')
    const response = page.waitForResponse('**/demo/ask')
    release.resolve()
    await (await response).finished()
    await expect(page.locator('.result-preview')).toContainText('Demo · Match 1')
    const download = page.waitForEvent('download')
    await page.getByText('Download PNG').click()
    expect((await download).suggestedFilename()).toBe('krikbuzz-demo-1.png')
    await page.keyboard.press('Escape')
    await expect(ask.locator('.answer')).toHaveCount(0)
    await expect(page.locator('.recap')).not.toContainText('Match 2')
    await page.evaluate(() => {
      const original = window.Image
      window.Image = class extends original {
        set src(_url: string) {
          this.dispatchEvent(new Event('error'))
        }
      }
    })
    await page.getByText('Previous result').click()
    await expect(page.locator('.result-preview')).toContainText('Match tied')
    await expect(page.getByText('Download PNG')).toBeEnabled()
    await page.keyboard.press('Escape')
    await page.locator('.preview').click()
    await page.locator('.diagnostics summary').click()
    await expect(page.locator('.diagnostics')).toContainText('Contiguous sequence')
    await page.keyboard.press('Escape')
    await page.evaluate(() => navigator.serviceWorker.ready.then(() => true))
    const [worker] = page.context().serviceWorkers()
    const notification = await worker.evaluate(() => {
      const scope = globalThis as unknown as EventTarget & { registration: ServiceWorkerRegistration }
      let message
      Object.defineProperty(scope.registration, 'showNotification', {
        configurable: true,
        value: async (title: string, options: NotificationOptions) => {
          message = { title, tag: options.tag, body: options.body }
        },
      })
      const event = new Event('push')
      Object.assign(event, {
        data: { json: () => ({ seq: 12, text: 'Controlled wicket' }) },
        waitUntil: () => {},
      })
      scope.dispatchEvent(event)
      return message
    })
    expect(notification).toEqual({
      title: 'Wicket · Krikbuzz Live',
      tag: 'wicket-12',
      body: 'Controlled wicket',
    })
    await page.reload()
    await expect(page.locator('.preview')).toHaveText('Live')
    await page.locator('.preview').click()
    await page.locator('.diagnostics summary').click()
    await expect(
      page.locator('.diagnostics dt').filter({ hasText: 'Reconnect attempts' }).locator('+ dd'),
    ).toHaveText('0')
    await page.keyboard.press('Escape')
    await page.addInitScript(() => {
      Object.defineProperty(window, 'SpeechRecognition', { value: undefined })
      Object.defineProperty(window, 'webkitSpeechRecognition', { value: undefined })
      Object.defineProperty(window, 'PushManager', { value: undefined })
    })
    await page.goto('http://localhost:3291/?matchId=demo&disable=all')
    await expect(page.locator('#ask')).toContainText('Voice unavailable')
    await page.getByText('Full scorecard', { exact: true }).click()
    await expect(page.locator('.momentum')).toHaveCount(0)
    await page.keyboard.press('Escape')
    await advance('demo', true, 2)
    await expect(page.locator('.instant')).toContainText('2 runs')
    await page.locator('.preview').click()
    await expect(page.locator('.diagnostics')).toHaveCount(0)
    await expect(page.locator('dialog')).toContainText('Notifications unavailable')
    await page.keyboard.press('Escape')
    for (const width of [320, 360, 390, 414, 768, 1024, 1440]) {
      await page.setViewportSize({ width, height: 850 })
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
        String(width),
      ).toBe(true)
    }
  } finally {
    await page.close()
    await stop()
    await clean()
  }
})
