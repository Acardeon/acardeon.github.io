import type { PokerMove } from './poker.js'
import type { YardLocation, GestureInput, SeatGesture, Reaction, BotConfig, CardId, ChatMessage, GameCue, Profile, RoomSettings, RoomView } from './game.js'

export interface ActionMeta {
  id: string
  gameId: string
  version: number
}

export interface ClientCommands {
  'room:create': { location?: YardLocation; settings: RoomSettings; password?: string; profile: Profile }
  'room:join': { code: string; password?: string; profile: Profile; spectate: boolean }
  'room:leave': Record<string, never>
  'room:sync': Record<string, never>
  'room:location': { location: YardLocation }
  'room:settings': { settings: RoomSettings; password?: string | null }
  'room:lobby': Record<string, never>
  'room:addBot': { config?: BotConfig }
  'room:bot': { playerId: string; config: BotConfig; name?: string; model?: Profile['model'] }
  'club:move': ActionMeta & {move:import('./club.js').ClubMove}
  'frontier:move': ActionMeta & { value: number }
  'poker:move': ActionMeta & { move: PokerMove }
  'poker:end': ActionMeta
  'player:profile': Profile
  'player:seat': { chair: number; swapBotId?: string }
  'player:seatRequest': { targetId: string; from: number; to: number }
  'player:seatReply': { requestId: string; accept: boolean }
  'room:moveSeat': { playerId: string; from: number; to: number; occupantId: string | null }
  'player:ready': { ready: boolean; acceptCheaters?: string[] }
  'player:kick': { playerId: string }
  'player:transfer': { playerId: string }
  'game:start': Record<string, never>
  'game:leave': ActionMeta
  'game:reaction': { gameId: string; target: string; emoji: Reaction }
  'game:challenge': ActionMeta & { card: CardId }
  'game:transfer': ActionMeta & { card: CardId }
  'game:attack': ActionMeta & { cards: CardId[] }
  'game:defend': ActionMeta & { card: CardId; target: CardId }
  'game:throw': ActionMeta & { cards: CardId[] }
  'game:endSolo': ActionMeta
  'game:take': ActionMeta
  'game:pass': ActionMeta
  'game:rematch': { ready: boolean; acceptCheaters?: string[] }
  'game:pauseControl': { command: 'wait' | 'kick' | 'finish'; playerId?: string }
  'chat:message': { text: string }
  'connection:ping': Record<string, never>
}

export interface SessionBootstrap {
  mode: 'guest' | 'telegram' | 'redirect'
  playerId: string | null
  publicOrigin: string | null
  displayName?: string
  frontendUrl?: string
  token?: string
}

export type Command = keyof ClientCommands
export type Reply = { ok: true; version?: number; duplicate?: boolean }
  | { ok: false; code: string; message: string }
export interface HeadPose { seq: number; yaw: number; pitch: number; roll: number }
export interface SeatPose extends HeadPose { sender: string; gameId: string }
export type ClientEvents = {
  'yard:gesture': (gesture: GestureInput) => void
  'yard:pose': (pose: HeadPose) => void
} & {
  [K in Command]: (payload: ClientCommands[K], acknowledge: (reply: Reply) => void) => void
}

export interface ServerEvents {
  'yard:train': (state: import('./game.js').TrainState) => void
  'yard:gesture': (gesture: SeatGesture) => void
  'yard:pose': (pose: SeatPose) => void
  'room:patch': (patch: import('./updates.js').RoomPatch) => void
  'session:ready': (data: { playerId: string }) => void
  'room:update': (state: RoomView | null) => void
  'room:closed': (data: { reason: string }) => void
  'player:reconnect': (data: { playerId: string }) => void
  'player:disconnect': (data: { playerId: string }) => void
  'game:reaction': (data: ClientCommands['game:reaction'] & { sender: string }) => void
  'game:state': (data: { state: RoomView; cues: GameCue[] }) => void
  'game:roundEnd': (data: { gameId: string; round: number }) => void
  'game:finish': (data: { gameId: string }) => void
  'chat:message': (message: ChatMessage) => void
  error: (data: { code: string; message: string }) => void
}

export interface AdminOverview {
  version: string
  uptimeSeconds: number
  rooms: number
  connections: number
  games: number
  completed: number
  memoryBytes: number
  maxRooms: number
  list: { code: string; name: string; players: number; online: number; phase: string; updatedAt: number }[]
  errors: { time: number; message: string }[]
}
