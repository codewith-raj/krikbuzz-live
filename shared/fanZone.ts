import type { Room } from './schedule.ts'
import type { PlayerStats } from './bpl.ts'
export type FanStats = { points: number; tokens: number; settled: number; pending: number }
export const avatars = [
  'tiger',
  'cheer',
  'crocodile',
  'sunglasses',
  'leopard',
  'parrot',
  'batter',
  'retriever',
  'captain',
  'dolphin',
  'cat',
  'fox',
  'glasses',
  'elephant',
  'umpire',
  'eagle',
] as const
export type AvatarId = (typeof avatars)[number]
export type FanProfile = {
  name: string
  avatar: AvatarId | null
  bplTeam: string | null
  rscTeam: string | null
  totals: FanStats
  rewards: Record<Room | 'all', { official: number; xp: number }>
  byRoom: Record<Room, FanStats>
  recent: {
    room: Room
    game: number
    cycle: number
    innings: number
    over: number
    runs: number | null
    bucket: string
    question: import('./predictions.ts').Question
    actual: string
    points: number
    tokens: number
    at: number
  }[]
}
export type Feat = { name: string; team: string; game: number; value: number; label?: string }
export type GameFacts = {
  game: number
  result: string
  sides: string[]
  first: number
  second: number
  high: Feat
  longest?: Feat
  tricks: Feat[]
  sixes: number
  fours: number
}
export type Bulletin = {
  room: Room
  completed: number
  final: number
  archived: boolean
  latest?: GameFacts
  scorer?: PlayerStats
  taker?: PlayerStats
  high?: Feat
  tricks: Feat[]
  longest?: Feat
  sixes: number
  fours: number
}
