import { foodTiming, type FoodKind, type FoodSchedule } from './food.js'

export const SUITS = ['spades', 'clubs', 'diamonds', 'hearts'] as const
export const ROOM_CODE_PATTERN = /^[2-9A-HJ-NP-Z]{6}$/
export type Suit = (typeof SUITS)[number]
export type Rank = 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 | 12 | 13 | 14
export type DeckSize = 36 | 52
export type CardId = `${Suit}-${Rank}`

export interface Card {
  id: CardId
  suit: Suit
  rank: Rank
}

export interface CardPair {
  attack: Card
  defense?: Card
}

export const AVATARS = ['crown', 'flame', 'moon', 'sun', 'diamond', 'star', 'bolt', 'mountain'] as const
export const AVATAR_SIZE = 128
export const PHOTO_PATTERN = /^photo-[a-f0-9]{64}$/
export type AvatarIcon = (typeof AVATARS)[number]
export type Photo = `photo-${string}`
export type Avatar = AvatarIcon | Photo

export const MODELS = ['M01', 'M02', 'M03', 'M04', 'M05', 'M06', 'M07'] as const
export type ModelId = typeof MODELS[number]
export const MODEL_NAMES: Record<ModelId, string> = {
  M01: 'Вова Адидас', M02: 'Вован', M03: 'Кащей',
  M04: 'Беляков', M05: 'Свидетель', M06: 'Скуфьин', M07: 'Мио',
}

export function assignModels(players: Pick<Profile, 'model'>[]): ModelId[] {
  // Only automatic choices should prefer a different portrait.
  const available = MODELS.filter(id => !players.some(p => p.model === id))
  return players.map((p, i) => p.model ?? available.shift() ?? MODELS[i])
}

export function automaticBotName(members: Pick<RoomMember, 'id' | 'name'>[], botId: string, model: ModelId) {
  const base = MODEL_NAMES[model]
  let name = base
  for (let n = 2; members.some(m => m.id !== botId && m.name.toLowerCase() === name.toLowerCase()); n++) {
    name = base + ' ' + n
  }
  return name
}

export interface Profile {
  model?: ModelId
  name: string
  avatar: Avatar
}

export const TURN_OPTIONS = [0, 7, 10, 15, 20, 25, 30] as const
export const QUIZ_TURN_OPTIONS = [5, 10, 15, 20, 30, 45, 60, 120] as const
export type TurnTime = (typeof TURN_OPTIONS | typeof QUIZ_TURN_OPTIONS)[number]

export function turnOptions(mode: GameMode = 'durak'): readonly TurnTime[] {
  if (mode === 'durak') return TURN_OPTIONS
  if (mode === 'frontier') return QUIZ_TURN_OPTIONS
  return [0, 15, 30, 60, 120]
}

export const FAIR_STYLES = ['risk', 'calc', 'timid', 'optimal'] as const
export const DURAK_STYLES = [...FAIR_STYLES, 'cheater'] as const
export type DurakStyle = typeof DURAK_STYLES[number]
export const DURAK_LABEL = {
  random: 'Случайный', risk: 'Рисковый', calc: 'Просчитывающий',
  timid: 'Осторожный', optimal: 'Оптимальный', cheater: 'Читер',
}
export const POKER_STYLES = ['gto', 'bluff', 'timid', 'risk'] as const
export const BOT_STYLES = [...POKER_STYLES, 'calc', 'optimal', 'cheater'] as const
export const BOT_LEVELS = ['easy', 'normal', 'hard'] as const
export const STYLE_LABEL = { random: 'Случайный', gto: 'GTO', bluff: 'Блефующий', timid: 'Неуверенный', risk: 'Рисковый' }
export const LEVEL_LABEL = { easy: 'Лёгкая', normal: 'Средняя', hard: 'Высокая' }
export interface BotConfig {
  level: typeof BOT_LEVELS[number]
  style: typeof BOT_STYLES[number] | 'random'
}
export type BotPolicy = Omit<BotConfig, 'style'> & { style: typeof BOT_STYLES[number] }
export const DEFAULT_BOT: BotConfig = { level: 'normal', style: 'random' }
export type GameMode = 'durak' | 'holdem' | 'frontier' | 'checkers' | 'blackjack'

export const EMOTIONS = ['😍','😃','😂','🙈','😡','🤯','🫥','😳','😎'] as const
export const PROJECTILES = ['💩','🤮','🤡','🦞','🥀'] as const
export type Reaction = (typeof EMOTIONS)[number] | (typeof PROJECTILES)[number]
export type Variant = 'throwIn' | 'transfer'

export const BOT_DELAYS = [650, 1500, 2500, 4000, 6000] as const
export const DEFAULT_BOT_DELAY = 2500
export const PROOF_MS = 5200

export const QUIZ_TOPICS = ['Литература', 'Математика', 'История', 'Кино', 'Музыка', 'Игры', 'География', 'Химия', 'Спорт', 'Астрономия', 'Россия', 'Советское кино', 'Наука', 'Природа', 'Русский язык', 'Разное'] as const
export type QuizTopic = typeof QUIZ_TOPICS[number]

export const YARD_LOCATIONS = ['summer', 'winter', 'train'] as const
export type YardLocation = (typeof YARD_LOCATIONS)[number]
export const YARD_NAMES = { summer: 'Двор под липой', winter: 'Зимний двор', train: 'Купе' } as const

export interface RoomSettings {
  topics?: QuizTopic[]
  botDelay?: typeof BOT_DELAYS[number]
  cheatPenalty?: boolean
  throwers?: 'all' | 'neighbors'
  variant?: Variant
  cheats?: boolean
  mode?: GameMode
  stack?: 1000 | 2000 | 5000
  name: string
  maxPlayers: number
  deckSize: DeckSize
  turnSeconds: TurnTime
  spectators: boolean
  chat: boolean
  sound: boolean
}

export const DEFAULT_ROOM: RoomSettings = {
  name: 'Карточный клуб', mode: 'durak', variant: 'throwIn', throwers: 'all', cheats: false, stack: 2000,
  maxPlayers: 6, botDelay: DEFAULT_BOT_DELAY, cheatPenalty: false,
  deckSize: 36,
  turnSeconds: 0,
  spectators: false,
  chat: true,
  sound: true,
}

export const SUIT_NAME: Record<Suit, string> = {
  spades: 'пики',
  clubs: 'трефы',
  diamonds: 'бубны',
  hearts: 'червы',
}

export const RANK_TEXT: Record<Rank, string> = {
  2: '2', 3: '3', 4: '4', 5: '5', 6: '6', 7: '7', 8: '8', 9: '9', 10: '10',
  11: 'J', 12: 'Q', 13: 'K', 14: 'A',
}

export const RU_RANK_TEXT: Record<Rank, string> = { ...RANK_TEXT, 11: 'В', 12: 'Д', 13: 'К', 14: 'Т' }

export type Phase =
  | 'LOBBY' | 'DEALING' | 'ATTACK' | 'DEFENSE' | 'TAKING'
  | 'ROUND_RESOLUTION' | 'DRAWING' | 'PAUSED' | 'FINISHED'
export type LivePhase = 'DEALING' | 'ATTACK' | 'DEFENSE' | 'TAKING' | 'ROUND_RESOLUTION'
// Gestures run on the room clock, regardless of each viewer's card speed.
export const VODKA_SHOTS = 20
// Only the physical motions speed up. Keep integer millisecond timestamps
// across the network, including when a helper has to pass the bottle.
export const VODKA_SPEED = 1.3
export const vodkaMs = (ms: number) => Math.round(ms / VODKA_SPEED)
const POUR_BASE_MS = 3000
export const VODKA_POUR_MS = vodkaMs(POUR_BASE_MS)
// Only the outward and return legs slow down across the bench.
const PASS_OUT = 0.24
const PASS_BACK = 0.20
const PASS_STRETCH = 4
const ASSISTED = 1 + (PASS_OUT + PASS_BACK) * (PASS_STRETCH - 1)
const ASSISTED_POUR_MS = vodkaMs(POUR_BASE_MS * ASSISTED)
export function getPourDuration(helperId?: string) {
  return helperId ? ASSISTED_POUR_MS : VODKA_POUR_MS
}
export function pourProgress(elapsedMs: number, helperId?: string) {
  const fraction = Math.max(0, Math.min(1, elapsedMs / getPourDuration(helperId)))
  if (!helperId) return fraction
  const time = fraction * ASSISTED
  if (time < PASS_STRETCH * PASS_OUT) return time / PASS_STRETCH
  if (time > ASSISTED - PASS_STRETCH * PASS_BACK) return 1 - (ASSISTED - time) / PASS_STRETCH
  return time - PASS_OUT * (PASS_STRETCH - 1)
}
export const VODKA_SWALLOW_MS = vodkaMs(1700)
export const VODKA_SHAKE_MS = 60000
export const TOAST_RAISE_MS = vodkaMs(800)
export const TOAST_WAIT_MS = 10000
export const TOAST_CLINK_MS = vodkaMs(1000)
export const TOAST_LOWER_MS = vodkaMs(600)
// Enough for the full throw, including its return, at the slowest card speed.
export const TOAST_CARD_MS = 1300
// Drinks and food carry an absolute schedule, including any queue or handoff.
// These defaults describe the solo gestures without a refill or a transfer.
export const GESTURE_MS = {
  smoke: 4600, like: 4800, beer: 5400, middle: 3600,
  vodka: vodkaMs(3000), toast: TOAST_RAISE_MS + TOAST_WAIT_MS + TOAST_LOWER_MS,
  herring: foodTiming({ kind: 'herring', index: 0, route: ['self'] }).endAt,
  sausage: foodTiming({ kind: 'sausage', index: 0, route: ['self'] }).endAt,
} as const
export const PUFFS_PER_CIGARETTE = 6
export const TEA_SIPS = 4
export const TEA_SWALLOW = 0.53
export const TEA_IMPACT = 0.856
export const TEA_WAIT_MS = 10000
export const TEA_ENTER_MS = 5200
export const TEA_SWAP_MS = 5600
export const TEA_LEAVE_MS = 5200
export interface TeaService {
  started: number
  players: string[]
}
export interface TrainState {
  gameId: string
  /** Shots available to pour, excluding those already promised. */
  bottle: number
  /** Unreserved portions. Omitted while both dishes are still full. */
  food?: Record<FoodKind, number>
  /** While the host is waiting for the bottle there is no reply window yet. */
  toastHost?: string
  toastFrom?: number
  toastUntil?: number
  service?: TeaService
}
export interface VodkaSchedule {
  /** Reserving a refill precedes its start, which depends on the window seat. */
  refill?: true
  helperId?: string
  /** Absolute server times. Queued actions have no start times yet. */
  pourAt?: number
  raiseAt?: number
  /** Lower for a handoff or a throw. No resume means a solo toast ends on the table. */
  lowerAt?: number
  cardAt?: number
  resumeAt?: number
  clinkAt?: number
  /** A solo toast returns the shot without a drink. */
  drinkAt?: number
  /** Number.MAX_SAFE_INTEGER until all needed hands are available. */
  endAt: number
}
export type YardAction = keyof typeof GESTURE_MS
export interface GestureInput { gameId: string; kind: YardAction; yaw: number; pitch: number }
export interface SeatGesture extends GestureInput {
  sender: string
  started: number
  puffs: number
  /** Includes the sip in progress. Only the server allocates sips. */
  teaSips?: number
  /** State at the end of the gesture. Glasses start full. */
  shotFull?: boolean
  shakeUntil?: number
  vodka?: VodkaSchedule
  food?: FoodSchedule
  /** Finished cigarettes before the current one, counted by the server. */
  butts?: number
  cancelled?: true
}
export const CARD_PLAY_MS = 245
export const MIN_ANIMATION_SPEED = 0.65
export type CueKind = 'transfer' | 'challenge' | 'shuffle' | 'deal' | 'attack' | 'throw' | 'defend' | 'taking' | 'take'
  | 'chips' | 'collect' | 'award' | 'street' | 'discard' | 'draw' | 'role' | 'finish'
export interface GameCue {
  kind: CueKind
  cardId?: CardId
  /** Server time at which the throwing hand releases its glass or bottle. */
  cardAt?: number
  openTrump?: true
  playerId?: string
  count?: number
  amount?: number
}

export type GameMove =
  | { kind: 'attack' | 'throw'; cards: CardId[] }
  | { kind: 'defend'; card: CardId; target: CardId }
  | { kind: 'transfer' | 'challenge'; card: CardId }
  | { kind: 'take' | 'pass' }

export interface LegalMoves {
  transfer?: CardId[]
  bluff?: boolean
  challenge?: boolean
  attack: CardId[]
  throw: CardId[]
  defend: Partial<Record<CardId, CardId[]>>
  take: boolean
  pass: boolean
}

export interface PlayerStats {
  takenCards: number
  successfulDefenses: number
}

export interface PlayerResult extends Profile, PlayerStats {
  id: string
  bot?: true
  status: 'out' | 'fool' | 'technical' | 'unfinished'
  place: number | null
  exitRound: number | null
  points: number
}

export interface GameResult {
  reason: 'fool' | 'draw' | 'technical' | 'aborted'
  foolId: string | null
  /** Public sixes from the final attack, in table order. */
  epaulettes?: { playerId: string; firstSlot: number; cards: Card[]; taken?: boolean }
  durationMs: number
  rounds: number
  players: PlayerResult[]
}

export interface RoomMember extends Profile {
  /** Fixed clockwise place in the courtyard. Unset for automatic seating. */
  chair?: number
  config?: BotConfig
  customBotName?: true
  id: string
  bot?: true
  seat: 'player' | 'spectator'
  online: boolean
  ready: boolean
  points: number
}

// Six physical places, independently of the room's limit on participants.
// Until the first choice, project the compact arrangement onto these places.
export const YARD_PLACES = 6
const autoPlaces = [[], [0], [0, 3], [0, 2, 3], [0, 2, 3, 5], [0, 1, 2, 3, 5], [0, 1, 2, 3, 4, 5]]
export function yardChairs(players: Pick<RoomMember, 'chair'>[]): number[] {
  return players.map((player, i) => player.chair ?? autoPlaces[players.length][i])
}

// Keep the stored clockwise order when switching between four and six places.
// Choose the rotation that preserves as many original benches as possible.
export function yardSlots(players: Pick<RoomMember, 'chair'>[], train = false): number[] {
  if (train) return [...autoPlaces[4]]
  if (players.length !== 4) return [...autoPlaces[YARD_PLACES]]
  const chairs = yardChairs(players).sort((a, b) => a - b)
  const bench = [0, 0, 1, 2, 2, 3]
  const matches = (start: number) => chairs.filter((chair, i) => bench[chair] === (i + 4 - start) % 4).length
  let first = 0
  for (let i = 1; i < 4; i++) if (matches(i) > matches(first)) first = i
  return [...chairs.slice(first), ...chairs.slice(0, first)]
}

// Four players sit on four sides, including in the compartment. Other
// layouts keep all six physical places, even when a seat is unoccupied.
export function yardOpposite<T extends Pick<RoomMember, 'id' | 'chair'>>(players: T[], id: string): T | undefined {
  const index = players.findIndex(player => player.id === id)
  if (index < 0) return
  const chairs = yardChairs(players)
  const slots = yardSlots(players)
  const side = slots.indexOf(chairs[index])
  const across = slots[(side + slots.length / 2) % slots.length]
  return players[chairs.indexOf(across)]
}

export interface SeatSwap {
  id: string
  senderId: string
  targetId: string
  from: number
  to: number
  expiresAt: number
}

export function cheaters(members: RoomMember[]): string[] {
  return members.filter(m => m.bot && m.config?.style === 'cheater').map(m => m.id).sort()
}

export interface GamePlayerView extends Profile {
  chair?: number
  id: string
  bot?: true
  cards: number
  online: boolean
  out: boolean
  technical: boolean
  neighborBlocked?: boolean
  passed: boolean
}

export interface GameView {
  proof?: { card: Card; until: number }
  voting?: boolean
  collecting?: true
  id: string
  roomCode: string
  version: number
  phase: Phase
  round: number
  attackerId: string
  defenderId: string
  players: GamePlayerView[]
  hand: Card[]
  table: CardPair[]
  deckCount: number
  discardCount: number
  trump: Suit
  trumpCard: Card | null
  attackLimit: number
  deadline: number | null
  pause: { deadline: number; waitingFor: string[] } | null
  legal: LegalMoves
  result: GameResult | null
}

export interface RoomView {
  location?: YardLocation
  seatSwap?: SeatSwap | null
  audit?: DealAudit | null
  code: string
  passwordRequired: boolean
  settings: RoomSettings
  hostId: string
  revision: number
  members: RoomMember[]
  game: GameView | null
  club?: import('./club.js').ClubView | null
  frontier?: import('./frontier.js').FrontierView | null
  poker?: import('./poker.js').PokerView | null
  rematch: string[]
  chat: ChatMessage[]
  serverTime: number
}

export interface ChatMessage {
  id: string
  senderId?: string
  sender?: string
  text: string
  time: number
}

export interface SignedOrder {
  random: {
    method: string; n: number; min: number; max: number; replacement: boolean; data: number[]
    userData: { commitment: string }; serialNumber: number; pregeneratedRandomization?: unknown
  }
  signature: string
}
export interface DealAudit {
  root: string
  slots: string[]
  order: string[]
  signed: SignedOrder | null
  offline: boolean
  openings: { index: number; salt: string; card: CardId }[]
}

export function canCover(attack: Card, defense: Card, trump: Suit): boolean {
  if (attack.suit === defense.suit) return defense.rank > attack.rank
  return defense.suit === trump
}

