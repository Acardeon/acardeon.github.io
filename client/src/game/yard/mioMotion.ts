import { clamp } from './mesh.js'
import type { Expression } from './reactions.js'

const { sin, cos, PI } = Math

// A raised fan, then a short look over its edge. The shoulders start the
// bow, the chin follows and the head comes back up before the hands settle.
// The shared game clock still determines every card and prop contact.
function pulse(t: number, peak: number, radius: number) {
  return 0.5 + 0.5 * cos(PI * clamp((t - peak) / radius, -1, 1))
}

export function mioMotion(
  t: number, mood: Expression, resting: boolean, free: number, play: number, gesture: number, anger: number
) {
  const cycle = ((t % 9.8) + 9.8) % 9.8
  const pause = free * (1 - play) * (1 - gesture)
  const peek = pulse(cycle, 3.2, 1.8) * pause
  const gather = pulse(cycle, 2.92, 1.74) * pause
  const settle = pulse(cycle, 3.51, 1.84) * pause
  const shy = pulse(cycle, 3.53, 1.64) * pause
  const bow = pulse(cycle, 7.65, 0.85) * pause * (resting ? 1 : 0.41)
  const dip = (pulse(cycle, 7.78, 0.64) + 0.39 * pulse(cycle, 8.53, 0.36)) * pause
  const flutter = sin(2.4 * t + 0.3) * sin(1.2 * t)
  const flick = sin(PI * play)
  const show = free * gesture
  const focus = free * (mood.focus + 0.55 * mood.dismay)
  const chin = free * (0.092 * mood.nod - 0.065 * mood.surprise + 0.042 * mood.smile)
  return {
    breath: 0.0031 * sin(2.18 * t) + 0.0011 * sin(4.36 * t - 0.8),
    lean: 0.122 * bow + 0.023 * focus - 0.019 * peek + free * (0.012 * flutter + 0.028 * play - 0.04 * flick),
    shift: 0.015 * shy + 0.009 * sin(1.43 * t) * pause - 0.032 * show,
    tilt: free * (0.056 * cos(1.1 * t) + 0.094 * mood.smile - 0.105 * mood.dismay - 0.077 * play)
      + 0.113 * shy - show * (0.122 - 0.25 * anger),
    nod: chin + 0.108 * dip + 0.045 * peek + 0.035 * focus - 0.048 * show + 0.012 * sin(t * 2.2) * pause,
    turn: 0.069 * shy - 0.048 * dip + 0.071 * show,
    fanLift: 0.063 * peek + 0.019 * focus + pause * (0.011 + 0.003 * flutter) - 0.014 * free * play,
    fanRoll: 0.094 * settle - 0.065 * free * flick + 0.024 * sin(1.7 * t) * pause,
    fanIn: 0.029 * gather + 0.016 * focus + 0.016 * pause,
    lap: pause * (0.009 * sin(t * 2.18 - 0.7) + 0.036 * bow),
  }
}

// A glance over the shoulder in the lobby. The eyes lead the turn and
// return to the table before the bow, independently of the in-game gaze.
export function mioGreeting(t: number) {
  const local = (t + 1.15) % 9.8
  const glance = pulse(local, 1.92, 1.83) - 0.53 * pulse(local, 6.38, 1.52)
  const head = {
    yaw: -48 * glance,
    pitch: 2 - 12 * pulse(local, 2.06, 1.52) - 9 * pulse(local, 4.7, 1.56),
    roll: -18 * pulse(local, 2.1, 1.58) + 6 * pulse(local, 6.62, 1.36),
  }
  const gaze = { ...head, yaw: head.yaw - 15 * (pulse(local, 1.61, 1.56) - pulse(local, 2.67, 1.22)) }
  return { head, gaze, smile: 0.05 + 0.52 * pulse(local, 2.94, 1.36) + 0.48 * pulse(local, 8.53, 1.0) }
}
