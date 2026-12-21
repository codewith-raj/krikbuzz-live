import { createApp } from './app.ts'
import { requestInference } from './inference.ts'
import { realtime } from './realtime.ts'
export const { server } = await createApp(false, requestInference)
realtime(server, undefined, true)
