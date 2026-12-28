import type { GameCue, GameView } from '../../../../shared/game.js'
import type { actionFrame } from './gestures.js'
import { clamp } from './mesh.js'
import { step } from './throw.js'

export const neutralFace = { jaw: 0, smile: 0, dismay: 0, surprise: 0, focus: 0, nod: 0, tilt: 0, inhale: 0 }
export type Expression = typeof neutralFace & { blink?: number }

type Table = Pick<GameView, 'phase' | 'id' | 'version' | 'attackerId' | 'defenderId' | 'collecting' | 'table'> & {
  players: Pick<GameView['players'][number], 'id' | 'out' | 'passed'>[]
}
type Beat = { at: number; duration: number; weight: Partial<Expression> }
const unit = (value: number) => clamp(value, 0, 1)

// Each actor observes only public moves. The leading glance, the recoil of
// the chin and the longer held expression have separate attack/release times.
export function reactions(id: string, seat: number) {
  let previous: Table | undefined,
    batchId = -1,
    thinking = 0,
    target = 0,
    since = 0
  let beats: Beat[] = []
  function update(game: Table, batch: { id: number; cues: GameCue[] } | null, now: number, active: boolean) {
    const before = previous
    previous = game
    const fresh = batch && batchId !== batch.id
    if (batch) batchId = batch.id
    if (
      !active ||
      !before ||
      before.id !== game.id ||
      game.version < before.version ||
      game.version > before.version + 1 ||
      game.phase === 'PAUSED' ||
      before.phase === 'PAUSED'
    ) {
      beats = []
      thinking = target = 0
      since = now
      return
    }
    const here = game.players.find((p) => p.id === id)
    const defender = game.defenderId === id
    const pressure = defender && game.phase === 'DEFENSE' && game.table.some((pair) => !pair.defense)
    const next =
      here?.out || here?.passed ? 0 : pressure ? 0.57 : game.phase === 'ATTACK' && game.attackerId === id ? 0.36 : 0
    if (next !== target) {
      thinking = attention(now)
      target = next
      since = now
    }
    if (game.version === before.version || !here) return
    function add(weight: Partial<Expression>, delay = 0, duration = 1780) {
      beats.push({ weight, at: now + delay + seat * 17, duration })
    }
    const out = before.players.find((p) => p.id === id)?.out
    if (here.out && !out) add({ smile: 1, tilt: 0.74, nod: 0.83, inhale: 0.75 }, 80, 3750)
    for (const { kind, playerId, count = 1 } of fresh ? batch.cues : []) {
      const own = playerId === id
      if (kind === 'attack' || kind === 'throw' || kind === 'transfer') {
        if (own) add({ smile: kind === 'transfer' ? 0.91 : count > 1 ? 0.84 : 0.43, tilt: 0.43, nod: 0.49 }, 105)
        else if (defender) {
          const strength = kind === 'transfer' || count >= 2 ? 0.99 : game.table.length > 2 ? 0.69 : 0.36
          add({ surprise: strength, nod: -strength, inhale: strength }, 290, 1100)
          add({ dismay: 0.51 * strength, focus: 0.37, tilt: -0.39 }, 690, 1820)
        } else if (count > 1 || kind === 'transfer') add({ surprise: 0.39, tilt: 0.27 }, 430, 1360)
      } else if (kind === 'defend' && own) {
        add({ focus: 0.42, nod: 0.47, smile: game.table.every((pair) => pair.defense) ? 0.49 : 0.12 }, 195, 1280)
      } else if (kind === 'challenge') {
        add(own ? { dismay: 0.99, surprise: 0.84, nod: -0.9 } : { surprise: 0.6, smile: 0.58, tilt: 0.56 }, 50, 2330)
      } else if (kind === 'take' || kind === 'taking') {
        const heavy = count >= 4 || game.table.length >= 3
        if (own) add({ dismay: heavy ? 1 : 0.76, nod: 0.86, inhale: -0.85, tilt: -0.46 }, 65, heavy ? 2860 : 2230)
        else if (before.attackerId === id || game.attackerId === id)
          add({ smile: 0.83, nod: 0.55, tilt: 0.57 }, 190, 2250)
        else if (heavy) add({ smile: 0.52, surprise: 0.37 }, 340)
      }
    }
    // A pass may settle the round without a cue. The defender may be the
    // next attacker, so celebrate while the covered pairs are still visible.
    if (
      game.phase === 'ROUND_RESOLUTION' &&
      !game.collecting &&
      before.phase !== 'ROUND_RESOLUTION' &&
      game.table.length
    ) {
      if (defender) add({ smile: 0.98, nod: 0.95, inhale: -0.69, tilt: 0.33 }, 90, 2650)
      else if (game.attackerId === id) add({ dismay: 0.57, tilt: -0.65, nod: -0.4 }, 225, 1970)
    }
  }
  function attention(now: number) {
    return thinking + (target - thinking) * step(0, 440, now - since)
  }
  function frame(now: number, enabled: boolean, gesture?: ReturnType<typeof actionFrame>, proof = 0): Expression {
    if (!enabled) return neutralFace
    const e = { ...neutralFace, focus: attention(now), smile: 0.49 * proof }
    beats = beats.filter((b) => now - b.at < b.duration)
    for (const { at, duration, weight: w } of beats) {
      const t = (now - at) / duration
      const peak = step(0, 0.15, t) - step(0.46, 1, t)
      const fast = step(0, 0.095, t) - step(0.25, 0.68, t)
      const pulse = step(0.055, 0.185, t) - step(0.185, 0.39, t) - 0.21 * (step(0.24, 0.42, t) - step(0.42, 0.64, t))
      e.smile += (w.smile ?? 0) * peak
      e.dismay += (w.dismay ?? 0) * peak
      e.focus += (w.focus ?? 0) * peak
      e.surprise += (w.surprise ?? 0) * fast
      e.nod += (w.nod ?? 0) * pulse
      e.tilt += (w.tilt ?? 0) * peak
      e.inhale += (w.inhale ?? 0) * fast
    }
    if (gesture) {
      const { kind, t, show, shot } = gesture
      if (kind === 'middle') {
        e.dismay += 0.84 * show
        e.tilt -= 0.62 * show
      } else if (kind === 'like') {
        e.smile += 0.95 * show
        e.inhale += 0.4 * show
      } else if (kind === 'toast' && shot) {
        e.smile += (0.75 + 0.23 * shot.contact) * shot.lift * (1 - shot.lips)
      } else if (kind === 'herring' || kind === 'sausage') {
        e.focus += 0.44 * show
        e.nod += 0.21 * gesture.chew - 0.17 * gesture.bite
        e.smile += 0.3 * gesture.chew + 0.48 * (step(0.7, 0.8, t) - step(0.84, 1, t))
      } else if (kind === 'smoke') e.focus += 0.37 * show
      else if (kind === 'tea' || kind === 'beer')
        e.smile += 0.5 * (step(0.63, 0.77, t) - step(0.81, 1, t)) * (1 - gesture.anger)
    }
    const balance = e.smile - e.dismay
    return {
      jaw: gesture ? gesture.bite + 0.19 * gesture.chew : 0,
      smile: unit(balance),
      dismay: unit(-balance),
      focus: unit(e.focus) * (1 - unit(e.surprise)),
      surprise: unit(e.surprise),
      nod: clamp(e.nod, -1, 1),
      tilt: clamp(e.tilt, -1, 1),
      inhale: clamp(e.inhale, -1, 1),
    }
  }
  return { update, frame }
}
