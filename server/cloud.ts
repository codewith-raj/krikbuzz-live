import { createApp } from './app.ts'
import { requestInference } from './inference.ts'
import { realtime } from './realtime.ts'
import { withProviders } from './providers.ts'
const model = withProviders(requestInference)
export const { server } = await createApp(false, model)
export const stopRealtime = realtime(server, undefined, true, undefined, model)
