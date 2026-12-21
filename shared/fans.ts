export const emojis = ['🔥', '👏', '❤️', '😂', '😮', '🏏'] as const
export type Emoji = (typeof emojis)[number]
export type Reaction = {
  target: string
  revision: number
  counts: Partial<Record<Emoji, number>>
}
export type FanActivity = {
  team: string | null
  reactions: (Reaction & { mine: Emoji | null })[]
}
export type ChatAction =
  | { action: 'chat'; text: string }
  | { action: 'badge'; team: string | null }
  | { action: 'react'; target: string; emoji: Emoji | null }
