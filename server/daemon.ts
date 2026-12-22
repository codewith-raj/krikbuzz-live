import { runDemo } from './game.ts'
import { spawn } from 'node:child_process'
import { db, loop } from './db.ts'
import { pulse } from './scheduler.ts'
import { infer, serveInference } from './inference.ts'
import { worker } from './jobs.ts'
import { setTimeout as wait } from 'node:timers/promises'
const llama = spawn(
  '/app/llama-server',
  [
    '-m',
    '/model.gguf',
    '--host',
    '127.0.0.1',
    '--port',
    '8080',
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
let stopping = false
llama.on('exit', () => {
  if (!stopping) {
    console.error('Restarting failed inference worker')
    process.exit(1)
  }
})
const stops = [
  runDemo(),
  loop(async () => {
    await pulse()
    await wait(500)
  }, 75),
  loop(async () => {
    await db.query("DELETE FROM inference WHERE created < now()-interval '30 seconds'")
    await db.query("DELETE FROM outbox WHERE at<now()-interval '90 seconds'")
  }, 30000),
]
console.log('Match clock online')
while (
  !(await fetch('http://127.0.0.1:8080/health')
    .then((r) => r.ok)
    .catch(() => false))
)
  await wait(500)
console.log('Inference online')
stops.push(serveInference('ask'), serveInference('moderation'), worker(infer))
process.on('SIGTERM', () => {
  stopping = true
  for (const stop of stops) stop()
  llama.kill()
  void db.end()
})
