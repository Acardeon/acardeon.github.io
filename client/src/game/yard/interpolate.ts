import { clamp } from './mesh.js'
import { neutral, type Angles } from './men.js'
import type { SeatPose } from '../../../../shared/protocol.js'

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
