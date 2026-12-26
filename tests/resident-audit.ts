import { fork, spawn, type ChildProcess } from 'node:child_process'
import { once } from 'node:events'
import { setTimeout as wait } from 'node:timers/promises'
import assert from 'node:assert/strict'
import { isolated, until } from './fixture.ts'
const mode = process.argv[2]
assert.ok(['quiet', 'handover', 'load'].includes(mode))
const cleanup = await isolated()
const { db, state } = await import('../server/db.ts')
const { server, stopRealtime } = await import('../server/cloud.ts')
let sockets = 0
server.on('upgrade', () => {
  sockets++
})
server.listen(0, '127.0.0.1')
await once(server, 'listening')
const addr = server.address()
assert.ok(addr && typeof addr === 'object')
const base = 'http://127.0.0.1:' + addr.port
const owners = new Set<ChildProcess>()
const workers = new Set<ChildProcess>()
function resident() {
  const child = fork('server/daemon.ts', [], {
    silent: true,
    execArgv: ['--import', 'tsx'],
    env: {
      ...process.env,
      DOTENV_CONFIG_PATH: '.env.no-inherit',
      GEMINI_API_KEY: '',
      GROQ_API_KEY: '',
      VAPID_PRIVATE_KEY: '',
      INFERENCE_EXTERNAL: '1',
      INFERENCE_PORT: mode === 'load' ? (process.env.INFERENCE_PORT ?? '18091') : '1',
    },
  })
  child.stdout!.pipe(process.stdout, { end: false })
  child.stderr!.pipe(process.stderr, { end: false })
  child.stdout!.on('data', (chunk) => {
    if (String(chunk).includes('Resident committed')) owners.add(child)
  })
  workers.add(child)
  child.once('exit', () => workers.delete(child))
  return child
}
async function drain(child: ChildProcess) {
  const exited = once(child, 'exit')
  child.send('drain')
  assert.equal((await exited)[0], 0)
}
async function run(...args: string[]) {
  const p = spawn(process.execPath, args, { stdio: 'inherit' })
  assert.equal((await once(p, 'exit'))[0], 0)
}
const seq = async () => (await state('demo')).seq
const diagnostic = async () => (await fetch(base + '/api/freshness')).json()
try {
  const first = resident()
  await until(async () => (await seq()) > 0, 15000)
  await until(async () => (await diagnostic()).process === 'fresh')
  if (mode === 'quiet') {
    await run('tests/clock.mjs', base)
    const { rows } = await db.query(
      "select producer,count(*)::int n from balls where match_id='demo' group by producer",
    )
    console.log(JSON.stringify({ sockets, rows, diagnostics: await diagnostic() }))
    assert.equal(sockets, 0)
    assert.ok(rows.length === 1 && rows[0].producer === 'resident' && rows[0].n >= 101)
  } else if (mode === 'handover') {
    await until(async () => (await seq()) >= 2)
    const crashed = once(first, 'exit')
    first.kill('SIGKILL')
    await crashed
    const start = await seq()
    await wait(9400)
    assert.deepEqual(await (await fetch(base + '/api/health')).json(), { status: 'ok' })
    for (let i = 0; i < 3; i++) await (await fetch(base + '/api/matches')).json()
    const stale = await diagnostic()
    assert.equal(stale.score, 'stale')
    assert.equal(stale.worker, 'stale')
    assert.equal(await seq(), start)
    console.log(JSON.stringify({ stall: stale }))
    const second = resident()
    await until(async () => (await seq()) > start)
    const replacement = resident()
    await until(async () => (await seq()) >= start + 4, 10000)
    await until(() => owners.has(replacement), 45000)
    const handoff = await seq()
    console.log('Replacement ownership verified before drain', handoff)
    await drain(second)
    await until(async () => (await seq()) >= handoff + 3, 10000)
    const balls = (
      await db.query(
        "select seq,producer,(body->>'timestamp')::bigint as t from balls where match_id='demo' order by seq",
      )
    ).rows
    const gaps = balls.slice(1).map((b, i) => b.t - balls[i].t)
    console.log(JSON.stringify({ gaps, handoff, diagnostics: await diagnostic() }))
    assert.ok(balls.every((b, i) => b.seq === i + 1 && b.producer === 'resident'))
    assert.ok(gaps.every((ms, i) => (i === start - 1 ? ms > 9000 : ms >= 2250 && ms < 3000)))
  } else {
    const { load } = await import('./audit-load.ts')
    await load(base, addr.port, run)
  }
} finally {
  await Promise.all([...workers].map(drain))
  stopRealtime()
  server.close()
  await cleanup()
}
