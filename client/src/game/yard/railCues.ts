import { foodTiming } from '../../../../shared/food.js'
import {
  TEA_ENTER_MS,
  TEA_LEAVE_MS,
  TEA_SWAP_MS,
  TOAST_LOWER_MS,
  pourProgress,
  VODKA_SPEED,
  vodkaMs,
  type SeatGesture,
  type TeaService,
} from '../../../../shared/game.js'

const bites = ['bite-1', 'bite-2', 'bite-3'] as const
export const railClips = ['pour-glass', 'door-open', 'door-shut', 'step-1', 'step-2', 'step-3', 'step-4', ...bites] as const
export type RailClip = (typeof railClips)[number] | 'shot-down'
export const STREAM_START = 0.422
export const SHOT_LIFTOFF_MS = vodkaMs(260) // The hand closes around the glass before the base leaves the table.
export const SHOT_CONTACT_MS = vodkaMs(160) // Time left for the fingers to release after the base touches the table.
export const DOOR_SLIDE_MS = 1260
export const WALK_STEPS = 11
export const FOOT_CONTACT = 0.94
export const SHIFT_FRACTION = 0.16
type Play = (name: RailClip, gain: number, rate: number) => void

// A brief wooden knock under the higher, much thinner glass resonances.
// Synthesise once per audio context. The same buffer works in offline renders.
export function shotImpact(context: Pick<BaseAudioContext, 'sampleRate' | 'createBuffer'>) {
  const rate = context.sampleRate
  const buffer = context.createBuffer(1, Math.ceil(0.21 * rate), rate)
  const samples = buffer.getChannelData(0)
  const tau = Math.PI * 2
  for (let i = 0; i < samples.length; i++) {
    const t = i / rate
    const wood = 0.39 * Math.sin(tau * 178 * t) * Math.exp(-65 * t)
      + 0.19 * Math.sin(tau * 413 * t) * Math.exp(-113 * t)
    const glass = 0.096 * Math.sin(tau * 2530 * t) * Math.exp(-38 * t)
      + 0.048 * Math.sin(tau * 4018 * t) * Math.exp(-65 * t)
    const contact = 0.16 * Math.sin(tau * t * (1720 - 48000 * t)) * Math.exp(-490 * t)
    samples[i] = wood + glass + contact
  }
  return buffer
}

// Sample only the current frame interval. A missed visit must never be
// replayed when returning to the tab, nor a pour repeated on a toast update.
export function railCues(play: Play) {
  let previous = -Infinity
  return (
    now: number,
    enabled: boolean,
    visit: TeaService | undefined,
    players: readonly { id: string }[],
    read: (id: string) => SeatGesture | undefined
  ) => {
    const first = previous === -Infinity
    const after = Math.max(previous, now - 170)
    previous = Math.max(previous, now)
    if (!enabled) return
    const crossed = (at: number) => after < at && at <= now
    let contacts = 0
    for (const { id } of players) {
      const e = read(id),
        v = e?.vodka
      if (e?.cancelled) continue
      const food = e?.food
      if (food?.startAt !== undefined && after < food.endAt && now >= food.startAt) {
        const { startAt, kind } = food
        foodTiming(food).bites.forEach((offset, index) => {
          // On reopening the scene a bite just before the first frame
          // may already have sounded in the previous view.
          const at = startAt + offset
          if (!crossed(at) || (first && at < now)) return
          // The firmer sausage casing breaks on the first bite.
          const clip = (kind === 'sausage' ? [1, 0, 2] : [2, 1, 0])[index]
          play(bites[clip], [0.53, 0.41, 0.48][clip], (kind === 'sausage' ? 1 : 0.91) + 0.02 * index)
        })
      }
      if (!v) continue
      if (v.raiseAt !== undefined) {
        if (v.lowerAt !== undefined && v.lowerAt - v.raiseAt > SHOT_LIFTOFF_MS
          && crossed(v.lowerAt + TOAST_LOWER_MS - SHOT_CONTACT_MS)) contacts++
        if ((v.lowerAt === undefined || v.resumeAt !== undefined) && crossed(v.endAt - SHOT_CONTACT_MS)) contacts++
      }
      // Compare on the same nonlinear clock as the bottle and stream.
      if (
        v.pourAt !== undefined &&
        pourProgress(after - v.pourAt, v.helperId) < STREAM_START &&
        pourProgress(now - v.pourAt, v.helperId) >= STREAM_START
      )
        play('pour-glass', 0.22, VODKA_SPEED)
    }
    // Simultaneous glasses share a single, slightly stronger impact.
    if (contacts) play('shot-down', 0.63 + 0.06 * contacts, 1)
    if (!visit) return
    const { started, players: order } = visit
    const exit = started + TEA_ENTER_MS + TEA_SWAP_MS * order.length
    if (crossed(started)) play('door-open', 0.66, 1)
    if (crossed(exit + TEA_LEAVE_MS - DOOR_SLIDE_MS)) play('door-shut', 0.55, 1)
    function footsteps(at: number, span: number, n: number, leaving = false) {
      if (now < at || after > at + span) return
      const k = Math.floor(((now - at) * n) / span - FOOT_CONTACT)
      if (k < 0 || k >= n || !crossed(at + ((k + FOOT_CONTACT) * span) / n)) return
      const distance = leaving ? k / n : 1 - k / n
      const index = (k + (leaving ? 1 : 0)) % 4
      play(railClips[3 + index], n === 2 ? 0.22 : 0.42 - 0.23 * distance, [1.01, 0.967, 1.036, 0.991][index])
    }
    footsteps(started, TEA_ENTER_MS, WALK_STEPS)
    for (let i = 1; i < order.length; i++)
      footsteps(started + TEA_ENTER_MS + i * TEA_SWAP_MS, TEA_SWAP_MS * SHIFT_FRACTION, 2)
    footsteps(exit, TEA_LEAVE_MS, WALK_STEPS, true)
  }
}
