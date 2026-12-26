import type { Ball, Snapshot } from './cricket.ts'

type Line = Pick<Ball, 'seq' | 'commentary' | 'commentarySource'>
function priority(line: Line) {
  return line.commentarySource === 'AI'
    ? 3
    : line.commentarySource === 'Template'
      ? 2
      : line.commentary
        ? 1
        : 0
}
function upgrade(ball: Ball, line?: Line) {
  if (!line?.commentary || priority(ball) >= priority(line)) return ball
  return { ...ball, commentary: line.commentary, commentarySource: line.commentarySource }
}
export function annotationBuffer(room: string) {
  const early = new Map<number, Line>()
  return {
    merge(snapshot: Snapshot, lines: Line[]) {
      const updates = new Map<number, Line>()
      for (const line of lines) {
        if (!line.commentary || ('matchId' in line && line.matchId !== room)) continue
        const target = line.seq > snapshot.seq ? early : updates
        const old = target.get(line.seq)
        if (!old || priority(old) < priority(line)) target.set(line.seq, line)
        if (early.size > 128) early.delete(early.keys().next().value!)
      }
      const balls = snapshot.balls.map((b) => upgrade(b, updates.get(b.seq)))
      return balls.some((b, i) => b !== snapshot.balls[i]) ? { ...snapshot, balls } : snapshot
    },
    consume(b: Ball) {
      if (b.matchId !== room) throw Error('Wrong match')
      const line = early.get(b.seq)
      early.delete(b.seq)
      return upgrade(b, line)
    },
  }
}
