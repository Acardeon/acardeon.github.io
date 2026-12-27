import type { CardId } from '../../../../shared/game.js'
import { Quaternion, Vector3 } from 'three'
import { clamp } from './mesh.js'
import { thickness } from './paper.js'
import { landed, pinchPose, showTrump, step, type Landing } from './throw.js'

export interface OpponentPlay {
  start: number
  duration: number
  count: number
  ids: CardId[]
  targets: Landing[]
}

// A player can throw several cards faster than a slow client can animate.
// Finish the current stroke without skipping a pose, then lift the next packet.
export function queuePlay(queue: OpponentPlay[], next: OpponentPlay) {
  const now = next.start
  while (queue.length && queue[0].start + queue[0].duration <= now) queue.shift()
  if (queue.length > 1) {
    queue[1].ids.push(...next.ids)
    queue[1].targets.push(...next.targets)
    return
  }
  const current = queue[0]
  if (current) {
    const fraction = (now - current.start) / current.duration
    current.duration = Math.min(current.duration, 265 / (1 - fraction))
    current.start = now - current.duration * fraction
    next.start = current.start + current.duration
  }
  queue.push(next)
}

const forward = new Vector3(0, 0, 1)
const turnOver = new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), Math.PI)
const width = 0.083
const releaseAt = 0.646

// The server exposes a count, never an opponent's hand order. Always peel
// the edge nearest the right hand. +Z in the fan points towards the table.
export function fanSlot(grip: Vector3, fan: Quaternion, index: number, count: number) {
  const lane = index - (count - 1) / 2
  const d = lane * Math.min(0.18, 1.15 / count)
  const pitch = Math.min(0.0019, 0.01 / Math.max(1, count - 1))
  const z = lane * pitch
  const position = new Vector3(Math.sin(d) * 0.102, 0.031 - 0.057 * (1 - Math.cos(d)), z).applyQuaternion(fan).add(grip)
  const rotation = fan.clone().multiply(new Quaternion().setFromAxisAngle(forward, -d))
  const depth = Math.min(1, (0.68 * pitch) / (thickness * width))
  return { position, rotation, size: width, depth, z }
}

export function opponentTrump(grip: Vector3, fan: Quaternion, count: number, t: number) {
  const source = fanSlot(grip, fan, 0, count)
  source.rotation.multiply(turnOver)
  const top = new Vector3(0, 0.097, 0).applyQuaternion(fan).add(grip)
  return showTrump(source, fan.clone().multiply(turnOver), top, t, false)
}

export function opponentThrow(grip: Vector3, fan: Quaternion, count: number, targets: Landing[], t: number) {
  const start = targets.map((_, i) => fanSlot(grip, fan, i, count))
  const first = start[0],
    last = start[start.length - 1]
  const middle = (first.z + last.z) * 0.5
  const gather = step(0.074, 0.236, t)
  const lift = step(0.29, 0.446, t)
  const flick = step(0.425, 0.61, t)
  const center = new Vector3(-0.052 - 0.023 * lift, 0.087 + 0.088 * lift, middle).applyQuaternion(fan).add(grip)
  // Pull up parallel to the other backs, then rotate the packet as one
  // rigid body. Both pads follow the same frame up to release.
  const goal = targets[0].position
  const x = clamp(goal.x * 0.23, -0.115, 0.048)
  // Release while the elbow still has some bend, even facing a neighbour.
  center.lerp(new Vector3(x, 1.022, 0.462), flick)
  const rotation = fan.clone().multiply(turnOver)
  rotation.slerp(
    new Quaternion().copy(turnOver).multiply(new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), -1.22)),
    flick
  )
  const packetDepth = last.z - first.z + width * thickness * first.depth
  const wrist = pinchPose(
    center,
    rotation,
    width,
    packetDepth,
    t,
    0.101 * (1 - step(0.16, 0.27, t)),
    0.102 * step(0.59, 0.684, t)
  )
  const flight = clamp((t - releaseAt) / (landed - releaseAt), 0, 1)
  const sheets = start.map((source, i) => {
    const dest = targets[i]
    const carry = new Vector3(0, 0, middle - source.z).applyQuaternion(rotation).add(center)
    const position = source.position.lerp(carry, gather).lerp(dest.position, flight)
    position.y += 0.076 * 4 * flight * (1 - flight)
    const face = source.rotation
      .multiply(turnOver)
      .slerp(rotation, gather)
      .slerp(dest.rotation, step(releaseAt, 0.832, t))
    return {
      position,
      rotation: face,
      size: width + (dest.size - width) * flight,
      depth: source.depth + (1 - source.depth) * flight,
    }
  })
  return { wrist, sheets, released: t >= releaseAt, placement: flight * flight * (3 - 2 * flight) }
}
