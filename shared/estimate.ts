import { simulate, deliver, type State } from './cricket.ts'
export function estimate(state: State) {
  if (!state.first || state.innings !== 2 || state.ended) return null
  let wins = 0,
    ties = 0
  const trials = 256
  for (let trial = 0; trial < trials; trial++) {
    let s = { ...state }
    for (let step = 0; !s.ended && step < 240; step++) {
      const i = trial * 241 + step
      s = deliver(s, simulate(i, 0x629f57, s), i, 0).score
    }
    if (!s.ended) return null
    if (s.runs > state.first.runs) wins++
    else if (s.runs === state.first.runs) ties++
  }
  const chase = Math.round((100 * wins) / trials)
  const tied = Math.min(100 - chase, Math.round((100 * ties) / trials))
  return { chase, tied, defend: 100 - chase - tied }
}
