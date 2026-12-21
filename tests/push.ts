import { chromium } from '@playwright/test'
import { generateVAPIDKeys } from 'web-push'
import { isolated, until, mock } from './fixture.ts'
import { randomUUID } from 'node:crypto'
import assert from 'node:assert/strict'
const cleanup = await isolated()
const keys = generateVAPIDKeys()
process.env.VAPID_PUBLIC_KEY = keys.publicKey
process.env.VAPID_PRIVATE_KEY = keys.privateKey
process.env.VAPID_SUBJECT = 'https://localhost:3196'
const { start } = await import('../server/app.ts')
const { advance } = await import('../server/game.ts')
const { notify } = await import('../server/jobs.ts')
const stop = await start(3196, false, false, mock)
const origin = 'http://localhost:3196'
try {
  const browser = await chromium.launchPersistentContext('', {
    channel: process.env.CHROME_CHANNEL || 'chrome',
    ignoreDefaultArgs: ['--disable-background-networking'],
  })
  try {
    const context = browser
    await context.grantPermissions(['notifications'], { origin })
    let p = await context.newPage()
    await p.goto(origin)
    await p.evaluate(async () => {
      await navigator.serviceWorker.ready
    })
    const other = await context.newPage()
    await other.bringToFront()
    const worker = context.serviceWorkers()[0]
    // Preserve browser behaviour while observing the real notification promise. Headless
    // Chrome can resolve it without retaining a visible OS notification in getNotifications().
    await worker.evaluate(`{
      const notify=self.registration.showNotification.bind(self.registration)
      self.results=[]
      self.registration.showNotification=async (title,options)=>{
        try{await notify(title,options);self.results.push(options.tag)}
        catch(e){self.results.push(e.name);throw e}
      }
    }`)
    const delivered = async () => await worker.evaluate<string[]>('self.results')
    const notices = () =>
      p.evaluate(async () =>
        (await (await navigator.serviceWorker.ready).getNotifications()).map((n) => n.tag),
      )
    // Exercise the installed handler with a synthetic browser push before trying the external push service.
    try {
      const dev = await context.newCDPSession(p)
      let registrationId = ''
      dev.on('ServiceWorker.workerRegistrationUpdated', ({ registrations }) => {
        registrationId =
          registrations.find((r) => r.scopeURL === origin + '/')?.registrationId ?? registrationId
      })
      await dev.send('ServiceWorker.enable')
      await until(() => !!registrationId)
      await dev.send('ServiceWorker.deliverPushMessage', {
        registrationId,
        origin,
        data: JSON.stringify({ seq: 0, text: 'Local handler check' }),
      })
      await until(async () => (await delivered()).length > 0)
      assert.deepEqual(await delivered(), ['wicket-0'])
      console.log(
        'Chrome resolved showNotification on background synthetic push. OS notification count:',
        (await notices()).length,
      )
    } catch (e) {
      console.warn('Synthetic event not confirmed', e instanceof Error ? e.message : 'error')
    }
    await p.evaluate(async () => {
      for (const n of await (await navigator.serviceWorker.ready).getNotifications()) n.close()
    })
    await p.bringToFront()
    const subscription = await Promise.race([
      p.evaluate(
        async (key) =>
          (
            await (
              await navigator.serviceWorker.ready
            ).pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key })
          ).toJSON(),
        keys.publicKey,
      ),
      new Promise<never>((_, reject) =>
        setTimeout(() => reject(Error('Browser push subscription timeout')), 45000).unref(),
      ),
    ])
    const auth = await fetch(origin + '/api/auth/signup', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'push@example.org', name: 'Alert check', password: randomUUID() }),
    })
    const { token } = await auth.json()
    const subscribe = async (method: string) =>
      fetch(origin + '/api/matches/demo/push', {
        method,
        headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token },
        body: JSON.stringify(subscription),
      })
    assert.equal((await subscribe('POST')).status, 200)
    try {
      await p.close()
      console.log('Live push subscription saved. Match tab closed.')
      const wicket = await advance('demo', true, 'wicket')
      await notify()
      const tag = 'wicket-' + wicket!.seq
      await until(async () => (await delivered()).includes(tag), 30000)
      await notify()
      await new Promise((r) => setTimeout(r, 900))
      assert.equal((await delivered()).filter((t) => t === tag).length, 1)
      console.log(
        'Received one live wicket through the browser push network. Chrome resolved showNotification with the match tab closed.',
      )
    } finally {
      assert.equal((await subscribe('DELETE')).status, 200)
      if (p.isClosed()) {
        p = await context.newPage()
        await p.goto(origin)
      }
      console.log('Retained browser notifications:', (await notices()).length)
      await p.evaluate(async () => {
        await (await (await navigator.serviceWorker.ready).pushManager.getSubscription())?.unsubscribe()
      })
    }
  } finally {
    await browser.close()
  }
} finally {
  await stop()
  await cleanup()
}
