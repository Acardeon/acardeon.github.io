import { clamp, rad } from './mesh.js'
import { neutral, type Angles } from './men.js'
import type { SeatPose } from '../../../../shared/protocol.js'
import { TEA_ENTER_MS, type GameCue, type GameView } from '../../../../shared/game.js'
import { Vector3 } from 'three'

interface Seat {
  x: number
  z: number
  yaw: number
  height: number
}
type Turn = Pick<GameView, 'id' | 'phase' | 'table' | 'attackerId' | 'defenderId'> & {
  players: Pick<GameView['players'][number], 'id' | 'out' | 'passed' | 'cards'>[]
}

type Point = Pick<Vector3, 'x' | 'y' | 'z'>
type Flight = { position: Point; sender: string; progress: number }
type Attention = 'player' | 'hand' | 'card' | 'attendant' | 'idle'
type BotPose = SeatPose & { attention: Attention }
type View = {
  faces?: readonly Point[]
  actor?: string
  flight?: Flight
  attendant?: { face: Point; elapsed: number; serving: string }
}

// Capture the sender before the server moves the turn on to the defender.
// One position is shared by all observers, including bots already out.
// The brief hold at the landing point lets the head catch up with the eyes.
export function watchPlay() {
  let batchId = -1
  let actor: string | undefined
  let until = 0,
    linger = 0
  const landed = { sender: '', progress: 1, position: new Vector3() }
  function clear() {
    actor = undefined
    until = linger = 0
  }
  function update(batch: { id: number; cues: GameCue[] } | null, now: number, active: boolean) {
    const fresh = batch && batch.id !== batchId
    if (batch) batchId = batch.id
    if (!active) return clear()
    if (!fresh) return
    const cue = batch.cues.find(
      (c) => c.playerId && ['attack', 'throw', 'transfer', 'defend', 'challenge', 'taking', 'take'].includes(c.kind)
    )
    if (!cue) return
    actor = cue.playerId
    until = now + (cue.kind === 'taking' || cue.kind === 'take' || cue.kind === 'challenge' ? 770 : 170)
    linger = 0
  }
  function frame(now: number, flight?: Flight): View {
    if (flight) {
      // During the initial wind-up the face identifies the actual thrower,
      // who may be different from the player that opened the round.
      if (flight.progress < 0.19) return { actor: flight.sender }
      if (flight.progress >= 1) {
        landed.sender = flight.sender
        landed.position.copy(flight.position)
        linger = now + 285
      }
      return { flight }
    }
    if (now < linger) return { flight: landed }
    return { actor: now < until ? actor : undefined }
  }
  return { update, frame, clear }
}

function turnPlayer(game: Turn) {
  if (game.phase === 'ATTACK') return game.attackerId
  if (game.phase === 'DEFENSE' && game.table.some((pair) => !pair.defense)) return game.defenderId
  if (game.phase === 'ROUND_RESOLUTION') return game.defenderId
  if (game.phase !== 'DEFENSE' && game.phase !== 'TAKING') return
  // Several neighbours can add cards. Prefer the opener until they pass,
  // then look towards the next eligible seat. A real throw always wins.
  const start = game.players.findIndex((p) => p.id === game.attackerId)
  for (let k = 0; k < game.players.length; k++) {
    const player = game.players[(Math.max(0, start) + k) % game.players.length]
    if (player.id !== game.defenderId && !player.passed && player.cards && !player.out) return player.id
  }
}

// Directions use the same local axes as the character rig (+Z forward,
// positive yaw towards the left). Never consult another player's hand.
export function botGaze(game: Turn, i: number, seats: Seat[], roomTime: number, view: View = {}): BotPose {
  const player = game.players[i]
  const seq = Math.floor(roomTime / 65)
  const seconds = seq * 0.065 + i * 2.71
  const pose: BotPose = { sender: player.id, gameId: game.id, seq, ...neutral, attention: 'idle' }
  const seat = seats[i]
  const origin = view.faces?.[i]
  function aim(attention: Attention, target: Point) {
    const dx = target.x - (origin?.x ?? seat.x)
    const dz = target.z - (origin?.z ?? seat.z)
    const dy = target.y - (origin?.y ?? seat.height)
    const turn = seat.yaw + Math.PI - Math.atan2(dx, dz)
    const yaw = Math.atan2(Math.sin(turn), Math.cos(turn)) / rad
    const pitch = Math.atan2(dy, Math.hypot(dx, dz)) / rad
    const own = attention === 'card' && view.flight?.sender === player.id
    const limit = own ? 44 : 97
    const drift = attention === 'player' ? 0.85 : 0.14
    pose.attention = attention
    pose.yaw = clamp(yaw + drift * Math.sin(1.43 * seconds), -limit, limit)
    pose.pitch = clamp(pitch + drift * Math.cos(1.21 * seconds), -48, 32)
    pose.roll = 1.1 * Math.sin(0.82 * seconds) - 0.017 * pose.yaw
    return pose
  }
  if (view.flight) return aim('card', view.flight.position)
  const guest = view.attendant
  if (guest) {
    // Each passenger hears the door at a slightly different beat. Once
    // inside, keep the customer engaged while the others resume play.
    const delay = 115 + ((i * 83) % 245)
    if (guest.elapsed >= delay && (guest.elapsed < TEA_ENTER_MS + delay || guest.serving === player.id))
      return aim('attendant', guest.face)
  }
  const actor = view.actor ?? turnPlayer(game)
  const j = game.players.findIndex((p) => p.id === actor)
  if (j >= 0 && j !== i) {
    const to = seats[j]
    return aim('player', view.faces?.[j] ?? { x: to.x, y: to.height, z: to.z })
  }
  if (j === i && player.cards && !player.out && game.phase !== 'ROUND_RESOLUTION') {
    pose.attention = 'hand'
    pose.yaw = -10 + 3 * Math.sin(seconds * 2.1)
    pose.pitch = -29 + 1.4 * Math.sin(seconds * 1.6)
    pose.roll = 1.7 * Math.cos(seconds * 1.5)
    return pose
  }
  pose.yaw = 3.2 * Math.sin(seconds * 1.14)
  pose.pitch = -16 + 1.6 * Math.cos(seconds * 1.19)
  pose.roll = 1.2 * Math.sin(seconds * 0.89)
  return pose
}

// Bots sample local animation every frame. Feeding that signal through
// the network interpolation buffer would lose most of a short card flight.
// The eyes lead, the neck eases in/out and the shoulders follow last.
export function followBot() {
  const head = { ...neutral }
  const velocity = { yaw: 0, pitch: 0, roll: 0 }
  let shoulder = 0
  return (pose: (SeatPose & { attention?: Attention }) | undefined, _now: number, dt: number, instant: boolean) => {
    const gaze = pose ?? neutral
    const card = pose?.attention === 'card'
    const rate = card ? 27 : 15
    const t = clamp(dt, 0, 100) / 1000
    const decay = Math.exp(-rate * t)
    for (const axis of ['yaw', 'pitch', 'roll'] as const) {
      if (instant || !pose) {
        head[axis] = gaze[axis]
        velocity[axis] = 0
        continue
      }
      const error = head[axis] - gaze[axis]
      const b = velocity[axis] + rate * error
      const next = gaze[axis] + (error + b * t) * decay
      const limit = axis === 'yaw' ? 310 : axis === 'pitch' ? 225 : 62
      const delta = clamp(next - head[axis], -limit * t, limit * t)
      velocity[axis] = clamp((velocity[axis] - rate * b * t) * decay, -limit, limit)
      head[axis] += delta
    }
    shoulder += (head.yaw - shoulder) * (instant || !pose ? 1 : 1 - Math.exp(-dt / 145))
    return { head, gaze, shoulder }
  }
}

export function follow() {
  const head = { ...neutral }
  let shoulder = 0
  let seq = -1
  const queue: (Angles & { at: number })[] = []
  return (pose: SeatPose | undefined, now: number, dt: number, instant: boolean) => {
    if (!pose) {
      queue.length = 0
      seq = -1
    }
    if (pose && pose.seq > seq) {
      seq = pose.seq
      queue.push({ ...pose, at: now })
    }
    const time = now - 80
    while (queue.length > 1 && queue[1].at <= time) queue.shift()
    const gaze = pose ?? neutral
    const a = queue[0],
      b = queue[1]
    const t = b ? clamp((time - a.at) / (b.at - a.at), 0, 1) : 0
    for (const axis of ['yaw', 'pitch', 'roll'] as const) {
      const target = b ? a[axis] + (b[axis] - a[axis]) * t : gaze[axis]
      head[axis] = instant ? gaze[axis] : head[axis] + (target - head[axis]) * (1 - Math.exp(-dt / (b ? 23 : 71)))
    }
    shoulder += (head.yaw - shoulder) * (instant ? 1 : 1 - Math.exp(-dt / 109))
    return { head, gaze, shoulder }
  }
}
