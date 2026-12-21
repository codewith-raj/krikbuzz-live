import { migrate, seed, verify } from './manage.ts'
import { db } from './db.ts'
const run = { migrate, seed, verify }[process.argv[2]]
if (!run) throw Error('Use migrate, seed or verify')
try {
  await run()
  console.log('Done')
} finally {
  await db.end()
}
