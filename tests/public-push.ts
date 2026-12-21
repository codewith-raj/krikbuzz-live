import { chromium } from '@playwright/test'
import { randomUUID } from 'node:crypto'
import pg from 'pg'
import assert from 'node:assert/strict'
import { setTimeout as sleep } from 'node:timers/promises'
import type { Ball } from '../shared/cricket.ts'
const origin = process.argv[2]
if (!origin?.startsWith('https://') || !process.env.POSTGRES_URL || !process.argv.includes('--writes'))
  throw Error('Pass deployment origin, POSTGRES_URL and --writes')
const client = new pg.Client({
  connectionString: process.env.POSTGRES_URL.replace('sslmode=require', 'sslmode=verify-full'),
})
await client.connect()
const email = randomUUID() + '@example.invalid'
const context = await chromium.launchPersistentContext('', {
  channel: 'chrome',
  ignoreDefaultArgs: ['--disable-background-networking'],
})
try {
  await context.grantPermissions(['notifications'], { origin })
  const p = await context.newPage()
  await p.goto(origin)
  await p.evaluate(async () => {
    await navigator.serviceWorker.ready
  })
  const root = origin + '/api/matches/demo'
  const { key } = await (await fetch(root + '/push')).json()
  assert.ok(key)
  const sub = await Promise.race([
    p.evaluate(
      async (key) =>
        (
          await (
            await navigator.serviceWorker.ready
          ).pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key })
        ).toJSON(),
      key,
    ),
    new Promise<never>((_, reject) =>
      setTimeout(() => reject(Error('Subscription timeout')), 60000).unref(),
    ),
  ])
  const auth = await fetch(origin + '/api/auth/signup', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password: randomUUID(), name: 'Push check' }),
  })
  assert.equal(auth.status, 200)
  const { token } = await auth.json()
  const send = (method: string) =>
    fetch(root + '/push', {
      method,
      headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
      body: JSON.stringify(sub),
    })
  const script = `if(!self.deliveries){self.deliveries=[];const original=self.registration.showNotification.bind(self.registration);self.registration.showNotification=async(title,options)=>{await original(title,options);self.deliveries.push(options.tag)}}`
  await context.serviceWorkers()[0].evaluate(script)
  context.on('serviceworker', (worker) => void worker.evaluate(script).catch(() => {}))
  await context.newPage()
  await p.close()
  assert.equal((await send('POST')).status, 200)
  const start = (await (await fetch(origin + '/api/matches')).json()).matches[0].seq
  console.log('Tab closed, registered subscription. Waiting for natural wicket after', start)
  try {
    const deadline = Date.now() + 160000
    let verified = false
    while (Date.now() < deadline) {
      await sleep(2800)
      const { balls }: { balls: Ball[] } = await (await fetch(root + '/balls?since=' + start)).json()
      const wicket = balls.find((b) => b.wicket)
      if (!wicket) continue
      const tag = 'wicket-' + wicket.seq
      const delivered = (await context.serviceWorkers()[0]?.evaluate<string[]>('self.deliveries')) ?? []
      if (!delivered.includes(tag)) continue
      assert.equal(delivered.filter((t) => t === tag).length, 1)
      console.log(
        'Push delivered through the public service, one successful background notification call for seq',
        wicket.seq,
      )
      verified = true
      break
    }
    assert.ok(verified, 'No browser delivery observed')
  } finally {
    assert.equal((await send('DELETE')).status, 200)
    const tab = await context.newPage()
    await tab.goto(origin)
    await tab.evaluate(async () => {
      await (await (await navigator.serviceWorker.ready).pushManager.getSubscription())?.unsubscribe()
    })
    console.log('Unsubscribed from server and browser')
  }
} finally {
  await context.close()
  await client.query(
    'DELETE FROM subscriptions WHERE user_id IN (SELECT id FROM users WHERE email=$1)',
    [email],
  )
  await client.query('DELETE FROM users WHERE email=$1', [email])
  await client.end()
}
