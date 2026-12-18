import { create } from 'zustand'
import type { GameCue, RoomView } from '../../../shared/game.js'
import type { SessionBootstrap } from '../../../shared/protocol.js'

interface CueBatch {
  id: number
  cues: GameCue[]
}

interface LiveStore {
  unavailable: boolean
  connected: boolean
  everConnected: boolean
  playerId: string | null
  session: SessionBootstrap | null
  room: RoomView | null
  batch: CueBatch | null
  clockOffset: number
  latency: number | null
  message: string | null
  messageId: number
  apply: (room: RoomView | null, cues?: GameCue[], full?: boolean) => void
  report: (message: string) => void
}

export const useLive = create<LiveStore>((set) => ({
  unavailable: false, connected: false, everConnected: false, playerId: null, session: null, room: null, batch: null, clockOffset: 0,
  latency: null, message: null, messageId: 0,
  report: message => set(state => ({ message, messageId: state.messageId + 1 })),
  apply: (room, cues, full) => set(state => {
    if (!full && room && state.room?.code === room.code && state.room.revision > room.revision) return state
    return {
      room,
      clockOffset: room ? room.serverTime - Date.now() : 0,
      batch: cues?.length ? { id: room?.revision ?? 0, cues } : cues === undefined ? null : state.batch,
    }
  }),
}))
