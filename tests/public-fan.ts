import { chromium, expect } from '@playwright/test'
import { randomUUID } from 'node:crypto'
import pg from 'pg'
const origin = process.argv[2]
if (!origin?.startsWith('https://') || !process.env.POSTGRES_URL || !process.argv.includes('--writes'))
  throw Error('Pass deployment origin, POSTGRES_URL and --writes')
const db = new pg.Client({
  connectionString: process.env.POSTGRES_URL.replace('sslmode=require', 'sslmode=verify-full'),
})
await db.connect()
const email = randomUUID() + '@example.invalid',
  password = randomUUID()
const browser = await chromium.launch({ channel: 'chrome' })
try {
  const page = await browser.newPage()
  page.setDefaultTimeout(10000)
  await page.addInitScript({
    content: `{
 let calls = 0;
 Object.defineProperty(window, "SpeechRecognition", {value:class{
 start(){
 if(++calls===1)this.onresult({results:[[{transcript:"Who leads"}]]});
 else this.onerror({error:"not-allowed"});
 this.onend();
 }
 abort(){}
 }});
 }`,
  })
  await page.route('**/api/matches', async (route) => {
    await new Promise((r) => setTimeout(r, 550))
    await route.continue()
  })
  await page.goto(origin)
  await expect(page.locator('.skeleton')).toBeVisible()
  await expect(page.locator('.preview')).toHaveText('Live', { timeout: 12000 })
  await page.getByRole('button', { name: 'Voice Ask' }).click()
  await expect(page.getByLabel('Question')).toHaveValue('Who leads')
  await page.getByLabel('Question').fill('Who leads this innings?')
  await page.locator('.ask .action').click()
  await expect(page.locator('.answer')).toContainText(/Top scorer|Joint leaders|No batter/, {
    timeout: 12000,
  })
  await page.getByRole('button', { name: 'Voice Ask' }).click()
  await expect(page.getByRole('alert')).toContainText('Microphone denied')
  console.log('Slow snapshot, editable voice double, live Ask and denied-permission fallback passed')
  await page.reload()
  await expect(page.locator('.preview')).toHaveText('Live')
  const heading = await page.locator('.predict h3').innerText()
  await expect(page.locator('.predict h3')).not.toHaveText(heading, { timeout: 25000 })
  await page.locator('.picks button').first().click()
  await page.getByText('Confirm pick').click()
  await page.getByText('Create an account').click()
  await page.getByLabel('Display name').fill('Browser check')
  await page.getByLabel('Email').fill(email)
  await page.getByLabel('Password').fill(password)
  await page.getByRole('button', { name: 'Create account' }).click()
  await expect(page.locator('.tag')).toHaveText('PICKED')
  await expect(page.locator('.result')).toContainText('locked', { timeout: 23000 })
  await expect(page.locator('.result')).toContainText('settled', { timeout: 26000 })
  console.log(
    'Signup, preserved selection, locked and settled pick',
    await page.locator('.result').innerText(),
  )
  await page.locator('.account').click()
  await page.getByText('Sign out').click()
  await page.getByRole('button', { name: 'Fan chat' }).click()
  await page.getByLabel('Fan message').fill('What a finish! 🏏')
  await page.getByText('Send', { exact: true }).click()
  await page.getByLabel('Email').fill(email)
  await page.getByLabel('Password').fill(password)
  await page.locator('.login .action').click()
  await expect(page.locator('.fan-scroll')).toContainText('What a finish! 🏏')
  console.log('Sign out, sign in and chat delivery passed')
} finally {
  await browser.close()
  await db.query('DELETE FROM messages WHERE user_id IN (SELECT id FROM users WHERE email=$1)', [email])
  await db.query('DELETE FROM predictions WHERE user_id IN (SELECT id FROM users WHERE email=$1)', [
    email,
  ])
  await db.query('DELETE FROM users WHERE email=$1', [email])
  await db.end()
}
