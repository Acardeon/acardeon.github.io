import type { FrontierView } from './frontier.js'
import type { PokerView } from './poker.js'
import type { ChatMessage, GameCue, GameView, RoomView } from './game.js'

export interface RoomPatch {
  code: string
  from: number
  revision: number
  serverTime: number
  fields: Partial<RoomView>
  gameChanges?: Partial<GameView>
  frontierChanges?: Partial<FrontierView>
  pokerChanges?: Partial<PokerView>
  messages?: ChatMessage[]
  chatSize?: number
  cues: GameCue[]
}

// Replace arrays as a unit. A new deal or a removed optional property
// needs a complete view so a stale field cannot survive JSON serialization.
function changed<T extends GameView | PokerView | FrontierView>(prior: T, next: T): Partial<T> | undefined {
  if (prior.id !== next.id) return
  const diff: Partial<T> = {}
  for (const key of Object.keys(prior) as (keyof T)[]) {
    if (prior[key] !== undefined && next[key] === undefined) return
  }
  for (const key of Object.keys(next) as (keyof T)[]) {
    if (JSON.stringify(prior[key]) !== JSON.stringify(next[key])) diff[key] = next[key]
  }
  return diff
}

// Use only the recipient's filtered snapshots. Never diff the authoritative room.
export function roomPatch(previous: RoomView, next: RoomView, cues: GameCue[]): RoomPatch {
  const { code, revision, serverTime, chat, game, poker, frontier, ...state } = next
  const fields: Partial<RoomView> = {}
  for (const key of Object.keys(state) as (keyof typeof state)[]) {
    if (JSON.stringify(previous[key]) !== JSON.stringify(state[key])) {
      Object.assign(fields, { [key]: state[key] ?? null })
    }
  }
  const patch: RoomPatch = { code, from: previous.revision, revision, serverTime, fields, cues }
  if (game && previous.game) {
    const diff = changed(previous.game, game)
    if (!diff) fields.game = game
    else if (Object.keys(diff).length) patch.gameChanges = diff
  } else if (previous.game !== game) fields.game = game
  if (poker && previous.poker) {
    const diff = changed(previous.poker, poker)
    if (!diff) fields.poker = poker
    else if (Object.keys(diff).length) patch.pokerChanges = diff
  } else if (previous.poker !== poker) fields.poker = poker ?? null
  if (frontier && previous.frontier) {
    const diff = changed(previous.frontier, frontier)
    if (!diff) fields.frontier = frontier
    else if (Object.keys(diff).length) patch.frontierChanges = diff
  } else if (previous.frontier !== frontier) fields.frontier = frontier ?? null
  const last = previous.chat.at(-1)?.id
  if (last !== chat.at(-1)?.id || previous.chat.length !== chat.length) {
    const index = last ? chat.findIndex(m => m.id === last) : -1
    if (index < 0) fields.chat = chat
    else {
      patch.messages = chat.slice(index + 1)
      patch.chatSize = chat.length
    }
  }
  return patch
}

export function mergeRoom(previous: RoomView | null, patch: RoomPatch): RoomView | null {
  if (!previous || previous.code !== patch.code || previous.revision !== patch.from || patch.revision !== patch.from + 1) return null
  const { fields, revision, serverTime, messages, chatSize } = patch
  const chat = messages && chatSize ? [...previous.chat, ...messages].slice(-chatSize) : fields.chat ?? previous.chat
  const next = { ...previous, ...fields, chat, revision, serverTime }
  if (patch.gameChanges) {
    if (!previous.game) return null
    next.game = { ...previous.game, ...patch.gameChanges }
  }
  if (patch.frontierChanges) {
    if (!previous.frontier) return null
    next.frontier = { ...previous.frontier, ...patch.frontierChanges }
  }
  if (patch.pokerChanges) {
    if (!previous.poker) return null
    next.poker = { ...previous.poker, ...patch.pokerChanges }
  }
  return next
}
