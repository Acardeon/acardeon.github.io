import {
  TEA_ENTER_MS,
  TEA_LEAVE_MS,
  TEA_SWAP_MS,
  pourProgress,
  type SeatGesture,
  type TeaService,
} from '../../../../shared/game.js'

export const railClips = ['pour-glass', 'door-open', 'door-shut', 'step-1', 'step-2', 'step-3', 'step-4'] as const
export type RailClip = (typeof railClips)[number]
export const STREAM_START = 0.422
export const DOOR_SLIDE_MS = 1260
export const WALK_STEPS = 11
export const FOOT_CONTACT = 0.94
export const SHIFT_FRACTION = 0.16
type Play = (name: RailClip, gain: number, rate: number) => void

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
    const after = Math.max(previous, now - 170)
    previous = Math.max(previous, now)
    if (!enabled) return
    const crossed = (at: number) => after < at && at <= now
    for (const { id } of players) {
      const e = read(id),
        v = e?.vodka
      if (e?.cancelled || v?.pourAt === undefined) continue
      // Compare on the same nonlinear clock as the bottle and stream.
      if (
        pourProgress(after - v.pourAt, v.helperId) < STREAM_START &&
        pourProgress(now - v.pourAt, v.helperId) >= STREAM_START
      )
        play('pour-glass', 0.66, 1)
    }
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
