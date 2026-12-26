import { estimate } from '../shared/estimate.ts'
self.onmessage = ({ data }) => self.postMessage(estimate(data))
