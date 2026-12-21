import type { Card, CardId, Profile } from './game.js'

export const STREETS = ['PREFLOP', 'FLOP', 'TURN', 'RIVER'] as const
export type Street = typeof STREETS[number]
export const STREET_LABEL = {
  PREFLOP: 'Префлоп', FLOP: 'Флоп', TURN: 'Тёрн', RIVER: 'Ривер',
  SHOWDOWN: 'Итоги раздачи', PAUSED: 'Пауза', FINISHED: 'Итоги турнира',
}
export type PokerPhase = keyof typeof STREET_LABEL
export type PokerMove = { kind: 'fold' | 'check' | 'call' } | { kind: 'raise'; to: number }
export interface PokerLegal {
  call: number
  minRaiseTo: number | null
  maxRaiseTo: number
}

export interface PokerSeat extends Profile {
  id: string
  bot?: true
  stack: number
  bet: number
  folded: boolean
  technical: boolean
  place: number | null
  action: string
}

export interface PokerPlayerView extends PokerSeat {
  online: boolean
  cards: number
  revealed: Card[]
  winningCards?: CardId[]
  madeCards?: CardId[]
  combination?: string
}
export interface Award {
  amount: number
  winners: string[]
  label: string
}
export interface PokerResult {
  mode: 'holdem'
  reason: 'winner' | 'aborted'
  hands: number
  durationMs: number
  players: (Profile & { id: string; stack: number; place: number | null; points: number })[]
}
export interface PublicHand {
  round: number
  pots: { amount: number; label: string; winners: { id: string; name: string; five: Card[]; made: CardId[] }[] }[]
}
export interface PokerView {
  history?: PublicHand[]
  id: string
  version: number
  phase: PokerPhase
  round: number
  players: PokerPlayerView[]
  hand: Card[]
  combination?: string
  combinationCards?: CardId[]
  board: Card[]
  pot: number
  currentBet: number
  bigBlind: number
  dealerId: string
  smallId: string
  bigId: string
  actorId: string | null
  deadline: number | null
  pause: { deadline: number; waitingFor: string[] } | null
  legal: PokerLegal | null
  awards: Award[]
  result: PokerResult | null
}
