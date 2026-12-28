import type { CardId } from '../../../../shared/game.js'
import { Quaternion, Vector3 } from 'three'
import { clamp } from './mesh.js'
import { thickness } from './paper.js'
import { cardStroke, landed, pinchPose, showTrump, step, type Landing } from './throw.js'

export interface PlayTime {
  start: number
  duration: number
  /** Local render time by which the hand must be free to lift the glass. */
  deadline?: number
}

export interface OpponentPlay extends PlayTime {
  count: number
  ids: CardId[]
  targets: Landing[]
}

// Both cameras use the same hand clock. Only a packet still in the fan can
// accept more cards. Retiming a moving packet preserves its current pose.
export function queueStroke<T extends PlayTime>(queue: T[], next: T, now: number) {
  const waiting = queue.at(-1)
  if (waiting && now <= waiting.start) {
    waiting.start = Math.max(waiting.start, next.start)
    waiting.deadline = next.deadline
    waiting.duration = Math.min(next.duration, (next.deadline ?? Infinity) - waiting.start)
    return waiting
  }
  const current = queue[0]
  if (current) {
    const fraction = (now - current.start) / current.duration
    const remaining = current.duration * (1 - fraction)
    // Share a toast pause between the remaining motion and the new throw.
    // Do not accelerate while there is enough time for both at normal speed.
    const budget = next.deadline === undefined ? 265 : ((next.deadline - now) * remaining) / (remaining + next.duration)
    const tail = Math.max(next.start - now, budget)
    if (tail < remaining) {
      current.duration = tail / (1 - fraction)
      current.start = now - current.duration * fraction
    }
    next.start = Math.max(current.start + current.duration, next.start)
    if (next.deadline !== undefined) next.duration = Math.min(next.duration, next.deadline - next.start)
  }
  queue.push(next)
}

export function queuePlay(queue: OpponentPlay[], next: OpponentPlay, now = next.start) {
  while (queue.length && queue[0].start + queue[0].duration <= now) queue.shift()
  const waiting = queueStroke(queue, next, now)
  if (waiting) {
    waiting.ids.push(...next.ids)
    waiting.targets.push(...next.targets)
  }
}

const forward = new Vector3(0, 0, 1)
const turnOver = new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), Math.PI)
const width = 0.083
const releaseAt = 0.646

function fanPitch(count: number) {
  return Math.min(0.0019, 0.01 / Math.max(1, count - 1))
}

export function fanHalfDepth(count: number) {
  const pitch = fanPitch(count)
  return (Math.max(0, count - 1) * pitch + Math.min(thickness * width, 0.68 * pitch)) / 2
}

// The server exposes a count, never an opponent's hand order. Always peel
// the edge nearest the right hand. +Z in the fan points towards the table.
export function fanSlot(grip: Vector3, fan: Quaternion, index: number, count: number) {
  const lane = index - (count - 1) / 2
  const d = lane * Math.min(0.18, 1.15 / count)
  const pitch = fanPitch(count)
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
  const lift = cardStroke(0.29, 0.446, t)
  const flick = cardStroke(0.39, 0.633, t)
  const roll = cardStroke(0.421, 0.635, t)
  const center = new Vector3(-0.052 - 0.023 * lift, 0.087 + 0.088 * lift, middle).applyQuaternion(fan).add(grip)
  // Pull up parallel to the other backs, then rotate the packet as one
  // rigid body. Both pads follow the same frame up to release.
  const goal = targets[0].position
  const x = clamp(goal.x * 0.23, -0.115, 0.048)
  // Release while the elbow still has some bend, even facing a neighbour.
  center.lerp(new Vector3(x, 1.022, 0.462), flick)
  center.y += 0.084 * flick * (1 - flick)
  const rotation = fan.clone().multiply(turnOver)
  rotation.slerp(
    new Quaternion().copy(turnOver).multiply(new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), -1.22)),
    roll
  )
  const packetDepth = last.z - first.z + width * thickness * first.depth
  const wrist = pinchPose(
    center,
    rotation,
    width,
    packetDepth,
    t,
    0.101 * (1 - cardStroke(0.145, 0.27, t)),
    0.102 * cardStroke(0.59, 0.721, t)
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
