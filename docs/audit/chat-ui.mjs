// Run from repository root with node --import tsx docs/audit/chat-ui.mjs after npm run build.
import { chromium, expect } from '@playwright/test'
import { isolated, mock } from '../../tests/fixture.ts'
const cleanup = await isolated()
const { start } = await import('../../server/app.ts')
const stop = await start(3297, false, false, mock)
const browser = await chromium.launch({ channel: process.env.CHROME_CHANNEL ?? 'chrome' })
try {
  const page = await browser.newPage()
  const guest = await browser.newPage()
  for (const p of [page, guest]) {
    await p.goto('http://127.0.0.1:3297')
    await expect(p.locator('.preview')).toHaveText('Live')
    await p.getByRole('button', { name: 'Fan chat', exact: true }).click()
  }
  await page.locator('.fan-badge').click()
  await page.locator('.fan-clubs button').first().click()
  await page.getByText('Create an account').click()
  await page.getByLabel('Display name').fill('QA')
  await page.getByLabel('Email').fill('chat@example.invalid')
  await page.getByLabel('Password').fill(crypto.randomUUID())
  await page.getByRole('button', { name: 'Create account' }).click()
  await expect(page.locator('.fan-badge')).toContainText('fan')
  const send = async (text, code) => {
    await page.getByLabel('Fan message').fill(text)
    const response = page.waitForResponse(
      (r) => r.url().endsWith('/chat') && r.request().method() === 'POST',
    )
    await page.getByRole('button', { name: 'Send', exact: true }).click()
    expect((await response).status()).toEqual(code)
  }
  await send('idiot', 422)
  await expect(page.locator('dialog')).toContainText('Please keep the chat respectful')
  for (const p of [guest, page]) await expect(p.locator('.chatmsg')).toHaveCount(0)
  const literal = '<b>Cricket & tea</b>'
  await send(literal, 200)
  await expect(guest.locator('.chatmsg')).toContainText(literal)
  await expect(guest.locator('.chatmsg b').filter({ hasText: 'Cricket & tea' })).toHaveCount(0)
  for (const text of ['Great catch', 'Well bowled', 'Four']) await send(text, 200)
  await send('One more', 429)
  await expect(page.locator('dialog')).toContainText('Slow down')
  for (const p of [guest, page]) await expect(p.locator('.chatmsg')).toHaveCount(4)
  console.log(
    'Local Chrome, two tabs, moderated fixture. 422 removed optimistic message, literal markup remained text, sixth POST returned 429, both views contained only four approved messages.',
  )
} finally {
  await browser.close()
  await stop()
  await cleanup()
}
