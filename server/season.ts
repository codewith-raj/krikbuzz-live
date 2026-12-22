import { simulate, type State } from '../shared/cricket.ts'

export function seasonDelivery(seq: number, s: State) {
  if (!s.openingSeq || !s.bpl) throw Error('Missing opening delivery')
  const seed = Number(process.env.SEED ?? 719) + s.cycle * 100003
  return simulate(seq - s.openingSeq + 1, seed, s)
}
