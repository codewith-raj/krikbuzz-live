import { runDemo } from './game.ts'
import { spawn } from 'node:child_process'
import { db, loop } from './db.ts'
import { pulse } from './scheduler.ts'
import { infer, serveInference } from './inference.ts'
import { worker } from './jobs.ts'
import { withProviders, providerHealth } from './providers.ts'
import { setTimeout as wait } from 'node:timers/promises'
let stopping = false
function launch() {
  const child = spawn(
    '/app/llama-server',
    [
      '-m',
      '/model.gguf',
      '--host',
      '127.0.0.1',
      '--port',
      process.env.INFERENCE_PORT ?? '8080',
      '-t',
      '1',
      '-tb',
      '1',
      '-c',
      '4096',
      '-np',
      '2',
      '--no-webui',
      '--log-disable',
    ],
    { stdio: 'inherit', cwd: '/app' },
  )
  child.once('error', () => console.error('Inference process unavailable'))
  child.once('close', () => {
    if (stopping) return
    console.error('Restarting inference without interrupting the match clock')
    setTimeout(() => {
      if (!stopping) llama = launch()
    }, 1500)
  })
  return child
}
const external = process.env.INFERENCE_EXTERNAL === '1'
const stopDemo = runDemo()
let llama = external ? undefined : launch()
const stops = [
  worker(withProviders(infer, fetch, undefined, true)),
  loop(
    () =>
      db.query(
        'INSERT INTO resident_process DEFAULT VALUES ON CONFLICT(singleton) DO UPDATE SET beat=clock_timestamp()',
      ),
    3000,
  ),
  loop(async () => {
    console.info('Provider counters', JSON.stringify(providerHealth()))
  }, 300000),
  loop(async () => {
    await pulse()
    await wait(500)
  }, 75),
  loop(async () => {
    await db.query("DELETE FROM inference WHERE created < now()-interval '30 seconds'")
    await db.query("DELETE FROM outbox WHERE at<now()-interval '90 seconds'")
  }, 30000),
]
// The production container has a 30-second termination grace period. Keep
// the existing demo timer alive during startup of its replacement. Competing
// ticks still have to win the same FOR UPDATE lock and persisted due check.
function shutdown() {
  if (stopping) return
  stopping = true
  for (const stop of stops) stop()
  llama?.kill()
  console.log('Draining demo clock for handover')
  setTimeout(
    () => {
      stopDemo()
      if (process.connected) process.disconnect()
      void db.end()
    },
    external ? 1000 : 25000,
  )
}
process.once('SIGTERM', shutdown)
process.once('SIGINT', shutdown)
if (process.send)
  process.on('message', (msg) => {
    if (msg === 'drain') shutdown()
  })
console.log('Match clock starting')
while (!stopping) {
  const ready = await fetch('http://127.0.0.1:' + (process.env.INFERENCE_PORT ?? '8080') + '/health', {
    signal: AbortSignal.timeout(1500),
  })
    .then((r) => r.ok)
    .catch(() => false)
  if (stopping) break
  if (ready) {
    console.log('Inference online')
    stops.push(serveInference('ask'), serveInference('moderation'))
    break
  }
  await wait(500)
}
