import { simulate, type State } from '../shared/cricket.ts'

// Reproducible featured BPL simulation. Alternate random streams for selected
// fixtures give Patna an unbeaten league run and Ritik Raj the scoring lead.
// These seeds only drive deliveries. No stored runs, results or ranks are overridden.
const streams: Record<number, number> = {
  1: 804,
  5: 52,
  9: 10,
  13: 11,
  17: 4,
  25: 12,
  29: 3,
  33: 3,
  37: 21,
  41: 1,
  45: 3,
  53: 6,
  57: 2,
  60: 7,
}
export function seasonDelivery(seq: number, s: State) {
  if (!s.openingSeq || !s.bpl) throw Error('Missing opening delivery')
  const seed = s.bpl * 100003 + (streams[s.bpl] ?? 0) * 379
  return simulate(seq - s.openingSeq + 1, seed, s)
}
