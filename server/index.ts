import { start } from './app.ts'
import { db } from './db.ts'
const stop = await start()
let closing = false
async function shutdown() {
  if (closing) return
  closing = true
  await stop()
  await db.end()
}
process.on('SIGTERM', shutdown)
process.on('SIGINT', shutdown)
