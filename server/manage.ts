import { readdir, readFile } from 'node:fs/promises'
import { db, transaction, state, cycleBalls } from './db.ts'
import { fresh, rebuild } from '../shared/cricket.ts'
import { isDeepStrictEqual } from 'node:util'
import bcrypt from 'bcryptjs'
import { z } from 'zod'
export async function migrate() {
  await transaction(async (c) => {
    await c.query('SELECT pg_advisory_xact_lock(37021)')
    await c.query('CREATE TABLE IF NOT EXISTS migrations(file text PRIMARY KEY)')
    for (const file of (await readdir('migrations')).filter((x) => x.endsWith('.sql')).sort()) {
      if ((await c.query('SELECT FROM migrations WHERE file=$1', [file])).rowCount) continue
      await c.query(await readFile('migrations/' + file, 'utf8'))
      await c.query('INSERT INTO migrations VALUES($1)', [file])
    }
    await c.query("INSERT INTO matches(id,state) VALUES('demo',$1) ON CONFLICT DO NOTHING", [fresh()])
    await c.query("INSERT INTO cycles VALUES('demo',1,NULL) ON CONFLICT DO NOTHING")
  })
}
export async function seed() {
  const email = z.email().parse(process.env.ADMIN_EMAIL?.trim().toLowerCase())
  const password = z
    .string()
    .min(12)
    .refine((p) => Buffer.byteLength(p) <= 72)
    .parse(process.env.ADMIN_PASSWORD)
  await db.query(
    "INSERT INTO users(email,name,hash,role) VALUES($1,'Match admin',$2,'admin') ON CONFLICT(email) DO UPDATE SET hash=excluded.hash,google_sub=NULL,role='admin'",
    [email, await bcrypt.hash(password, 12)],
  )
}
export async function verify() {
  for (const { id } of (await db.query("SELECT id FROM matches WHERE id IN ('demo','bpl','rsc')"))
    .rows) {
    const row = await state(id)
    const balls = await cycleBalls(id, row.state.cycle, row.seq)
    const expected = balls.length
      ? rebuild(balls)
      : id === 'rsc'
        ? { ...fresh(row.state.cycle, null, null, 2, true), rsc: row.state.rsc }
        : {
            ...fresh(row.state.cycle, null, row.state.bpl, 2, !!row.state.format),
            ...(row.state.exhibition ? { exhibition: true } : {}),
          }
    if (!isDeepStrictEqual(expected, row.state)) throw Error('Projection mismatch in ' + id)
    console.log('Rebuilt and verified seq', row.seq, id)
  }
}
