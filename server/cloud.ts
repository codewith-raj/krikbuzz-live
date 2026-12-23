import { createApp } from './app.ts'
import { requestInference } from './inference.ts'
import { realtime } from './realtime.ts'
import { withProviders } from './providers.ts'
import { loop } from './db.ts'
import { recoverCommentary } from './jobs.ts'
export const { server } = await createApp(false, withProviders(requestInference))
realtime(server, undefined, true)
const stopRecovery = loop(recoverCommentary, 5000)
server.once('close', stopRecovery)
