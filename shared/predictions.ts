import { bucket, buckets, type Ball, type Target } from './cricket.ts'

export const questionIds = ['runs', 'boundaries', 'wickets', 'sixes', 'dots', 'first'] as const
export type Question = (typeof questionIds)[number]
export type Prediction = Target & { question: Question; bucket: string }
const counts = ['0', '1', '2+']
export const markets = {
  runs: { label: 'Runs', prompt: 'How many runs, including extras?', options: buckets },
  boundaries: { label: 'Boundaries', prompt: 'How many fours and sixes combined?', options: counts },
  wickets: { label: 'Wickets', prompt: 'How many wickets will fall?', options: counts },
  sixes: { label: 'Sixes', prompt: 'How many sixes will they hit?', options: counts },
  dots: {
    label: 'Dot balls',
    prompt: 'How many scoreless balls, including wickets?',
    options: ['0-1', '2-3', '4+'],
  },
  first: {
    label: 'First ball',
    prompt: 'Runs off the first delivery, including extras?',
    options: ['0', '1-3', '4+'],
  },
}
export const displayPick = (value: string) => value.replace('-', '–')

// Use the recorded delivery order, including wides and no-balls and short chases.
export function results(
  balls: Pick<Ball, 'wicket' | 'totalRuns' | 'batRuns'>[],
): Record<Question, string> {
  if (!balls.length) throw Error('Missing over deliveries')
  const count = (n: number) => counts[Math.min(n, 2)]
  const dots = balls.filter((b) => b.totalRuns === 0).length
  const first = balls[0].totalRuns
  return {
    runs: bucket(balls.reduce((total, b) => total + b.totalRuns, 0)),
    boundaries: count(balls.filter((b) => b.batRuns === 4 || b.batRuns === 6).length),
    wickets: count(balls.filter((b) => b.wicket).length),
    sixes: count(balls.filter((b) => b.batRuns === 6).length),
    dots: markets.dots.options[dots < 2 ? 0 : dots < 4 ? 1 : 2],
    first: markets.first.options[first === 0 ? 0 : first < 4 ? 1 : 2],
  }
}
