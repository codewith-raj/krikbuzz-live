// Read-only Chrome checks. No messages, account creation or production mutations.
import { chromium, expect } from '@playwright/test'
const origin = process.argv[2]
if (!origin?.startsWith('https://')) throw Error('Supply an HTTPS origin')
const browser = await chromium.launch({ channel: process.env.CHROME_CHANNEL ?? 'chrome' })
try {
  for (const path of ['/?matchId=demo', '/']) {
    const p = await browser.newPage({ reducedMotion: 'reduce', serviceWorkers: 'block' })
    p.setDefaultTimeout(12000)
    const errors: string[] = []
    p.on('pageerror', (e) => errors.push(e.name))
    p.on('console', (msg) => {
      if (
        msg.type() === 'error' &&
        !/Failed to load resource: the server responded with a status of 503/.test(msg.text())
      )
        errors.push(msg.text().slice(0, 130))
    })
    if (path !== '/') {
      await p.route('**/api/matches', (route) =>
        route.fulfill({ status: 503, json: { error: 'Test outage' } }),
      )
      await p.goto(origin + path)
      await expect(p.locator('.skeleton')).toBeVisible()
      await expect(p.locator('.loading')).toContainText('Reconnecting')
      await p.unroute('**/api/matches')
      await p.getByRole('button', { name: 'Retry connection' }).click()
    } else await p.goto(origin + path)
    await expect(p.locator('.preview')).toHaveText('Live')
    const client = await p.context().newCDPSession(p)
    const tree = await client.send('Accessibility.getFullAXTree')
    expect(
      tree.nodes.some((x) =>
        x.properties?.some((k) => k.name === 'live' && k.value.value === 'polite'),
      ),
    ).toBeTruthy()
    await expect(p.locator('.sr[aria-live="polite"]').first()).not.toBeEmpty()
    await p.evaluate(() => document.fonts.ready)
    const fits = async () =>
      expect(
        await p.evaluate(
          () =>
            document.documentElement.scrollWidth <= innerWidth &&
            [...document.querySelectorAll('dialog[open]')].every(
              (d) => d.scrollWidth <= d.clientWidth + 1,
            ),
        ),
      ).toBeTruthy()
    for (const width of [320, 360, 375, 390, 414, 768, 1024, 1280, 1440, 1920]) {
      await p.setViewportSize({ width, height: 875 })
      await fits()
      const open = async (sel: string) => {
        const button = p.locator(sel).first()
        await button.focus()
        await p.keyboard.press('Enter')
        const dialog = p.locator('dialog[open]')
        await expect(dialog).toBeVisible()
        await expect.poll(() => dialog.evaluate((x) => x.contains(document.activeElement))).toBeTruthy()
        await fits()
      }
      const close = async () => {
        await p.keyboard.press('Escape')
        await expect(p.locator('dialog[open]')).toHaveCount(0)
      }
      await open('.account')
      await p.getByRole('button', { name: 'Create an account' }).click()
      await expect(p.locator('input[placeholder="Your name in fan chat"]')).toBeVisible()
      await fits()
      await close()
      const mobile = await p.locator('.bottombar').isVisible()
      await open(mobile ? '.bottombar button:nth-child(2)' : '.nav button:nth-child(2)')
      await expect(p.locator('dialog table').first()).toBeVisible()
      await close()
      await open(mobile ? '.bottombar button:nth-child(4)' : '.nav button:nth-child(5)')
      await expect(p.getByLabel('Fan message')).toBeVisible()
      await close()
      await open('footer button:text-is("Fan rankings")')
      await expect(p.locator('dialog')).toContainText('Exact +10')
      await close()
      await expect(p.locator('#pick')).toBeVisible()
      await expect(p.locator('#news')).toBeVisible()
      await expect(p.getByLabel('Question', { exact: true })).toBeVisible()
      await fits()
      const motion = await p.evaluate(
        () =>
          document
            .getAnimations()
            .filter((a) => a.playState === 'running' && Number(a.effect?.getTiming().duration) > 100)
            .length,
      )
      console.log(path, width, 'keyboard focus and fit, running animations over 100ms', motion)
    }
    expect(errors).toEqual([])
    await p.close()
  }
} finally {
  await browser.close()
}
