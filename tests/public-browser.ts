import { chromium, expect } from '@playwright/test'
import { existsSync, mkdirSync } from 'node:fs'
const origin = process.argv[2]
if (!origin?.startsWith('https://')) throw Error('Pass deployed origin')
const output = process.env.PROOF_DIR ?? 'test-results/public'
mkdirSync(output, { recursive: true })
const browser = await chromium.launch({
  channel:
    process.env.CHROME_CHANNEL ||
    (existsSync('C:/Program Files/Google/Chrome/Application/chrome.exe') ? 'chrome' : undefined),
})
try {
  const first = await browser.newContext({ viewport: { width: 390, height: 870 } })
  const p = await first.newPage(),
    q = await browser.newPage()
  for (const page of [p, q]) {
    page.setDefaultTimeout(14000)
    await page.goto(new URL('/?matchId=demo', origin).href)
    await expect(page.locator('.preview')).toHaveText('Live', { timeout: 14000 })
    await page.evaluate(() => document.fonts.ready)
  }
  for (const width of [360, 390, 768, 1440]) {
    await p.setViewportSize({ width, height: 890 })
    expect(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBeTruthy()
    await p.screenshot({ path: output + '/' + width + '.png' })
    await p.getByRole('button', { name: 'Scorecard', exact: true }).focus()
    await p.keyboard.press('Enter')
    await expect(p.locator('dialog')).toBeVisible()
    await p.keyboard.press('Escape')
  }
  console.log('Four widths, keyboard and scorecard passed')
  await p.setViewportSize({ width: 390, height: 870 })
  await p.locator('.preview').click()
  await p.getByText('Test reconnect').click()
  await expect(p.locator('.preview')).toHaveText('Test offline')
  const current = await q.locator('.live-total').innerText()
  await expect(q.locator('.live-total')).not.toHaveText(current, { timeout: 6000 })
  await expect(p.locator('.preview')).toHaveText('Live', { timeout: 15000 })
  await expect(p.locator('.recap')).toBeVisible()
  console.log('Reconnected after ten seconds', await p.locator('.changes').innerText())
  await p.screenshot({ path: output + '/recap.png' })
  await p.locator('.recap .action').click()
  await expect(p.locator('.playrow button').first()).toBeVisible()
  await p.getByText('Back to live').click()
  await p.getByRole('button', { name: 'Ask', exact: true }).last().click()
  await p.locator('.question').click()
  await expect(p.locator('.answer')).toBeVisible({ timeout: 14000 })
  console.log(
    'Ask',
    await p.locator('.answer').innerText(),
    await p.locator('.ask small').first().innerText(),
  )
  await p.getByText(/Show \d+ ball/).click()
  await expect(p.locator('dialog .board')).toBeVisible()
  await p.screenshot({ path: output + '/evidence.png' })
  await p.getByText('Back to live').click()
  await p.evaluate(async () => {
    await navigator.serviceWorker.ready
  })
  await first.setOffline(true)
  await p.reload()
  await expect(p.locator('.pause')).toContainText('Offline')
  await expect(p.locator('.picks button').first()).toBeDisabled()
  await p.getByRole('button', { name: 'Scorecard', exact: true }).click()
  await expect(p.locator('dialog table').first()).toBeVisible()
  await p.keyboard.press('Escape')
  await p.waitForTimeout(4800)
  await first.setOffline(false)
  await expect(p.locator('.recap')).toBeVisible({ timeout: 10000 })
  console.log(
    'Offline reload, disabled picks and real catch-up passed',
    await p.locator('.changes').innerText(),
  )
} finally {
  await browser.close()
}
