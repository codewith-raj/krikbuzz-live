import { test, expect } from '@playwright/test'
import { isolated, mock } from './fixture.ts'
test('Broadcast switches both ways, persists on restart and fits mobile and desktop', async ({
  page,
}, info) => {
  test.setTimeout(150000)
  const cleanup = await isolated()
  const { start } = await import('../server/app.ts')
  const { syncClock } = await import('../server/scheduler.ts')
  const { state } = await import('../server/db.ts')
  const time = Date.now
  const startAt = Date.parse('2026-12-22T00:00:00+05:30')
  let delta = startAt + 30 * 60000 - 6000 - time()
  Date.now = () => time() + delta
  let stop: undefined | (() => Promise<void>)
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  try {
    await syncClock()
    stop = await start(3197, false, true, mock)
    await page.goto('http://localhost:3197/')
    await expect(page.locator('.on-air')).toContainText('BPL • LIVE')
    await expect(page.locator('a[href="/?matchId=demo"]')).toBeVisible()
    await expect(page.locator('.pick-types button')).toHaveCount(6)
    const clock = page.locator('.pick-clock time')
    await expect(clock).toHaveText(/^00:0[0-6]$/)
    const stamp = await clock.innerText()
    await expect(clock).not.toHaveText(stamp, { timeout: 2500 })
    await expect(page.locator('.on-air')).toContainText('Rising Star Cup • LIVE', { timeout: 14000 })
    await expect(page.locator('.on-air time')).toHaveText(/^03:29:\d\d$/)
    await expect(page.locator('.cup-points tbody tr')).toHaveCount(6)
    await expect(page.locator('.pick-types button')).toHaveCount(6)
    await expect(clock).toHaveText(/^\d\d:\d\d$/)
    delta = startAt + 3 * 3600000 + 55 * 60000 - time()
    await syncClock()
    await page.reload()
    await expect(page.locator('.on-air')).toContainText('Rising Star Cup • LIVE')
    await expect(page.locator('.match-meta')).toContainText('M5')
    await expect(page.locator('#news')).toContainText('BPL news')
    await expect(page.locator('#news')).toContainText('Leading run scorer')
    await expect(page.locator('.cup-heading .cup-logo')).toBeVisible()
    await expect(page.locator('.match-sides img[src^="/rsc/"]')).toHaveCount(2)
    for (const width of [320, 360, 375, 390, 414, 768, 1024, 1280, 1440, 1920]) {
      await page.setViewportSize({ width, height: 890 })
      await page.evaluate(() => document.fonts.ready)
      await page.evaluate(() => window.scrollTo(0, 0))
      await page.screenshot({ path: info.outputPath('cup-' + width + '.png') })
      await page.getByRole('button', { name: 'Predict an over' }).click()
      await expect(page.locator('#pick')).toBeInViewport({ ratio: 1 })
      await expect(page.locator('.live-total .score')).toBeInViewport({ ratio: 1 })
      expect(
        await page.evaluate(
          () =>
            document.querySelector('.pick-history')!.getBoundingClientRect().bottom <=
            document.querySelector('#news')!.getBoundingClientRect().top,
        ),
      ).toBeTruthy()
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBeTruthy()
      await page.locator('.cup-side .group-pick button').last().click()
      await page.locator('.cup-side tbody button').first().click()
      await expect(page.locator('.club-info li')).toHaveCount(11)
      await expect(page.locator('.club-info li').filter({ hasText: 'Uncapped' })).toHaveCount(5)
      await page.keyboard.press('Escape')
      await page.locator('.on-air button').click()
      await page.getByRole('button', { name: 'Fixtures', exact: true }).click()
      await expect(page.locator('dialog .cup-fixture')).toHaveCount(8)
      await page.getByRole('button', { name: 'Seasons', exact: true }).click()
      await expect(page.locator('dialog .season-list')).toBeVisible()
      await page.locator('.tour-choose button').first().click()
      await expect(page.locator('dialog tbody tr')).toHaveCount(8)
      expect(
        await page.locator('dialog').evaluate((el) => el.scrollWidth <= el.clientWidth),
      ).toBeTruthy()
      await page.keyboard.press('Escape')
      await page.getByRole('button', { name: 'Full scorecard' }).click()
      await expect(page.locator('dialog')).toContainText('RSC')
      await page.keyboard.press('Escape')
    }
    await page.setViewportSize({ width: 1280, height: 900 })
    await stop()
    delta = startAt + 4 * 3600000 - 5500 - time()
    await syncClock()
    const prior = await state('rsc')
    stop = await start(3197, false, true, mock)
    await page.reload()
    await expect(page.locator('.on-air')).toContainText('Rising Star Cup • LIVE')
    await expect(page.locator('.on-air')).toContainText('BPL • LIVE', { timeout: 14000 })
    expect((await state('rsc')).state.cycle).toBe(prior.state.cycle)
    await expect(page.locator('.match-meta')).toContainText('Match 2')
    await expect(page.locator('#news')).toContainText('RSC news')
    await expect(page.locator('#news')).toContainText('Leading run scorer')
    expect(errors).toEqual([])
  } finally {
    Date.now = time
    await page.close()
    await stop?.()
    await cleanup()
  }
})
