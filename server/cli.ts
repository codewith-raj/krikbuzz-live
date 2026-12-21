import { migrate, seed, verify } from './manage.ts'
import { db } from './db.ts'
import { restartBpl } from './game.ts'
async function restart() {
  const result = await restartBpl(Number(process.argv[3]))
  console.log('Started BPL', result)
}
const run = { migrate, seed, verify, 'restart-bpl': restart }[process.argv[2]]
if (!run) throw Error('Use migrate, seed, verify or restart-bpl <expectedStartCycle>')
try {
  await run()
  console.log('Done')
} finally {
  await db.end()
}
