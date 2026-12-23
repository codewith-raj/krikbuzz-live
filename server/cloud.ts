import { createApp } from './app.ts'
import { requestInference } from './inference.ts'
import { realtime } from './realtime.ts'
import { withProviders } from './providers.ts'
export const { server } = await createApp(false, withProviders(requestInference))
realtime(server, undefined, true)
