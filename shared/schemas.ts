import { z } from 'zod'
import { YARD_LOCATIONS, YARD_PLACES, MODELS, QUIZ_TOPICS, BOT_DELAYS, EMOTIONS, PROJECTILES, BOT_STYLES, BOT_LEVELS, AVATARS, PHOTO_PATTERN, ROOM_CODE_PATTERN, TURN_OPTIONS, QUIZ_TURN_OPTIONS } from './game.js'
import type { ClientCommands, Command } from './protocol.js'

const containsControl = /[\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/u
const safeLabel = (min: number, max: number) =>
  z.string().trim().min(min).max(max).refine(value => !containsControl.test(value))

export const profileSchema = z.strictObject({
  model: z.enum(MODELS).optional(),
  name: safeLabel(2, 24),
  avatar: z.union([z.enum(AVATARS), z.string().regex(PHOTO_PATTERN).transform(s => s as `photo-${string}`)]),
})

export const poseSchema = z.strictObject({
  seq: z.number().int().min(0).max(Number.MAX_SAFE_INTEGER),
  yaw: z.number().min(-105).max(105),
  pitch: z.number().min(-65).max(40),
  roll: z.number().min(-14).max(14),
})

export const gestureSchema = z.strictObject({
  gameId: z.string().min(1).max(100),
  kind: z.enum(['smoke', 'like', 'beer', 'middle', 'vodka', 'toast', 'herring', 'sausage']),
  yaw: poseSchema.shape.yaw,
  pitch: poseSchema.shape.pitch,
})

const bot = z.strictObject({ level: z.enum(BOT_LEVELS), style: z.enum(['random', ...BOT_STYLES]) })
export const settingsSchema = z.strictObject({
  throwers: z.enum(['all','neighbors']).optional(),
  variant: z.enum(['throwIn', 'transfer']).optional(),
  cheats: z.boolean().optional(),
  cheatPenalty: z.boolean().optional(),
  botDelay: z.literal(BOT_DELAYS).optional(),
  topics: z.array(z.enum(QUIZ_TOPICS)).min(1).max(QUIZ_TOPICS.length)
    .refine(items => new Set(items).size === items.length).optional(),
  mode: z.enum(['durak', 'holdem','frontier','checkers','blackjack']).optional(),
  stack: z.union([z.literal(1000), z.literal(2000), z.literal(5000)]).optional(),
  name: safeLabel(2, 40),
  maxPlayers: z.number().int().min(2).max(6),
  deckSize: z.union([z.literal(36), z.literal(52)]),
  turnSeconds: z.literal([...TURN_OPTIONS, ...QUIZ_TURN_OPTIONS]),
  spectators: z.boolean(),
  chat: z.boolean(),
  sound: z.boolean(),
}).refine(value => value.mode !== 'holdem' || value.deckSize === 52)
  .refine(({ mode = 'durak', turnSeconds }) => turnSeconds === 0 || (mode === 'durak'
    ? TURN_OPTIONS.some(seconds => seconds === turnSeconds)
    : QUIZ_TURN_OPTIONS.some(seconds => seconds === turnSeconds)))
  .refine(value => value.mode !== 'checkers' || value.maxPlayers === 2)
  .refine(value => value.mode !== 'blackjack' || value.deckSize === 52)
  .refine(value => value.mode !== 'frontier' || value.maxPlayers === 3)

export const passwordSchema = z.string().min(4).max(96).refine(value =>
  value.trim().length >= 4 && !containsControl.test(value),
)

const code = z.string().trim().toUpperCase().regex(ROOM_CODE_PATTERN)
const playerId = z.uuid()
const chair = z.number().int().min(0).lt(YARD_PLACES)
const card = z.custom<ClientCommands['game:defend']['card']>((value) =>
  typeof value === 'string' && /^(spades|clubs|diamonds|hearts)-([2-9]|1[0-4])$/.test(value),
)
const action = {
  id: z.uuid(),
  gameId: z.uuid(),
  version: z.number().int().min(1).max(Number.MAX_SAFE_INTEGER),
}
const empty = z.strictObject({})
const ready = z.strictObject({ ready: z.boolean(), acceptCheaters: z.array(z.string().uuid()).max(5).optional() })
const cards = z.array(card).min(1).max(6).refine(list => new Set(list).size === list.length)

export const schemas = {
  'room:create': z.strictObject({ location: z.enum(YARD_LOCATIONS).optional(), settings: settingsSchema, password: passwordSchema.optional(), profile: profileSchema }),
  'room:join': z.strictObject({ code, password: passwordSchema.optional(), profile: profileSchema, spectate: z.boolean() }),
  'room:leave': empty,
  'room:sync': empty,
  'room:location': z.strictObject({ location: z.enum(YARD_LOCATIONS) }),
  'room:settings': z.strictObject({ settings: settingsSchema, password: passwordSchema.nullable().optional() }),
  'room:lobby': empty,
  'room:addBot': z.strictObject({ config: bot.optional() }),
  'room:bot': z.strictObject({ playerId, config: bot, name: safeLabel(2, 24).optional(), model: profileSchema.shape.model }),
  'club:move': z.strictObject({...action,move:z.union([
    z.strictObject({kind:z.literal('step'),from:z.number().int().min(0).max(63),to:z.number().int().min(0).max(63)}),
    z.strictObject({kind:z.literal('bet'),amount:z.number().int().positive().max(1000000)}),
    z.strictObject({kind:z.enum(['hit','stand','split','double','resign'])})
  ])}),
  'frontier:move': z.strictObject({ ...action, value: z.number().int().min(0).max(999999999) }),
  'poker:move': z.strictObject({ ...action, move: z.union([
    z.strictObject({ kind: z.enum(['fold', 'check', 'call']) }),
    z.strictObject({ kind: z.literal('raise'), to: z.number().int().positive().max(30000) }),
  ]) }),
  'poker:end': z.strictObject(action),
  'player:profile': profileSchema,
  'player:seat': z.strictObject({ chair, swapBotId: playerId.optional() }),
  'player:seatRequest': z.strictObject({ targetId: playerId, from: chair, to: chair }),
  'player:seatReply': z.strictObject({ requestId: z.uuid(), accept: z.boolean() }),
  'room:moveSeat': z.strictObject({ playerId, from: chair, to: chair, occupantId: playerId.nullable() }),
  'player:ready': ready,
  'player:kick': z.strictObject({ playerId }),
  'player:transfer': z.strictObject({ playerId }),
  'game:start': empty,
  'game:leave': z.strictObject(action),
  'game:reaction': z.strictObject({ gameId: z.uuid(), target: playerId, emoji: z.enum([...EMOTIONS, ...PROJECTILES]) }),
  'game:transfer': z.strictObject({ ...action, card }),
  'game:challenge': z.strictObject({ ...action, card }),
  'game:attack': z.strictObject({ ...action, cards }),
  'game:defend': z.strictObject({ ...action, card, target: card }),
  'game:throw': z.strictObject({ ...action, cards }),
  'game:endSolo': z.strictObject(action),
  'game:take': z.strictObject(action),
  'game:pass': z.strictObject(action),
  'game:rematch': ready,
  'game:pauseControl': z.strictObject({
    command: z.enum(['wait', 'kick', 'finish']), playerId: playerId.optional(),
  }).refine(value => value.command !== 'kick' || value.playerId !== undefined),
  'chat:message': z.strictObject({ text: safeLabel(1, 320) }),
  'connection:ping': empty,
} satisfies { [K in Command]: z.ZodType<ClientCommands[K]> }
