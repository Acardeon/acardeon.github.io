import { clamp, rad } from './mesh.js'
import { neutral, type Angles } from './men.js'
import type { SeatPose } from '../../../../shared/protocol.js'
import type { GameView } from '../../../../shared/game.js'

interface Seat {
  x: number
  z: number
  yaw: number
  height: number
}
type Turn = Pick<GameView, 'id' | 'phase' | 'table' | 'attackerId' | 'defenderId'> & {
  players: Pick<GameView['players'][number], 'id' | 'out' | 'passed' | 'cards'>[]
}

// Public turn information and the room clock give every viewer the same
// target. Quantize at the rate of a human's head updates before smoothing.
export function botGaze(game: Turn, i: number, seats: Seat[], roomTime: number): SeatPose {
  const player = game.players[i]
  const seq = Math.floor(roomTime / 65)
  const seconds = seq * 0.065 + i * 2.71
  const pose = { sender: player.id, gameId: game.id, seq, ...neutral }
  const defending = game.phase === 'DEFENSE' && game.table.some((pair) => !pair.defense)
  const deciding =
    game.phase === 'ATTACK'
      ? player.id === game.attackerId
      : defending
        ? player.id === game.defenderId
        : (game.phase === 'DEFENSE' || game.phase === 'TAKING') && !player.passed && player.id !== game.defenderId
  if (deciding && player.cards && !player.out) {
    pose.yaw = -10 + 3 * Math.sin(seconds * 2.1)
    pose.pitch = -29 + 1.4 * Math.sin(seconds * 1.6)
    pose.roll = 1.7 * Math.cos(seconds * 1.5)
    return pose
  }
  const cycle = seconds / (5.4 + (i % 3) * 0.6)
  const u = cycle % 1
  const glance = Math.sin(Math.PI * clamp(u / 0.36, 0, 1)) ** 2
  const from = seats[i]
  const to = seats[(i + 1 + ((Math.floor(cycle) + i) % (seats.length - 1))) % seats.length]
  const dx = to.x - from.x,
    dz = to.z - from.z
  const turn = from.yaw + Math.PI - Math.atan2(dx, dz)
  const yaw = Math.atan2(Math.sin(turn), Math.cos(turn)) / rad
  const pitch = Math.atan2(to.height - from.height, Math.hypot(dx, dz)) / rad
  pose.yaw = clamp(yaw, -45, 45) * glance + 2.2 * Math.sin(seconds * 1.51)
  pose.pitch = -13 + (13 + pitch) * glance + 1.6 * Math.sin(seconds * 1.19)
  pose.roll = 1.8 * Math.cos(seconds * 1.05) * glance
  return pose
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
