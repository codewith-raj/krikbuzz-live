import type { GameResult, Playoff, PlayerStats, standings } from './bpl.ts'
export type Room = 'demo' | 'rsc'
export type Schedule = {
  active: Room
  matchId: 'bpl' | 'rsc'
  nextBpl: number
  changeAt: number
  now: number
  interval: number
  bplMs: number
  rscMs: number
  rscRemaining: number
}
export type Archive = {
  start_cycle: number
  finished_at: number
  champion: number
  awards: { scorer?: PlayerStats; taker?: PlayerStats }
}
export type Tournament = {
  tables: ReturnType<typeof standings>[]
  results: GameResult[]
  playoffs: Playoff[]
  archives: Archive[]
  players: PlayerStats[]
  startCycle: number
}
export type Tournaments = Record<Room, Tournament>
