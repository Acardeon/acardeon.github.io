import { Quaternion, Vector3 } from 'three'
import { clamp } from './mesh.js'
import { aspect, thickness } from './paper.js'
import type { HandPose } from './fan.js'
import type { CardId, YardAction } from '../../../../shared/game.js'

const up = new Vector3(0, 1, 0)
// Card width in the wrist rig's local units. A change of viewing scale
// must preserve the distance between thumb and index in paper thicknesses.
const gripWidth = 0.108
const pinch = new Quaternion().setFromAxisAngle(up, Math.PI / 2)
export const step = (a: number, b: number, t: number) => {
  const x = clamp((t - a) / (b - a), 0, 1)
  // Zero acceleration at the endpoints avoids a jerk on contact or release.
  return x * x * x * (10 + x * (6 * x - 15))
}
export const playMs = 805
export const landed = 0.84
export interface WristPose {
  position: Vector3
  rotation: Quaternion
  scale: number
  reach: number
  curl: number
  opening: number
  gesture?: YardAction | 'tea' | 'knife'
  grip?: number
  /** Local radius of the glass, bottle body or neck in metres. */
  gripRadius?: number
  /** Distance the hand slides towards the narrower foot of the shot glass. */
  gripDrop?: number
  /** Wide axis of the knife handle in the wrist frame. */
  handleAxis?: Vector3
  /** Weight on the legs during a handoff, including the window seat. */
  stand?: number
}
export interface Packet {
  tilt: Quaternion
  center: Vector3
  cards: (HandPose & { id: CardId; depth: number })[]
}
export interface Landing {
  position: Vector3
  rotation: Quaternion
  size: number
}

// The same pinch travels out and back along the same path. Lift in the
// plane of the fan before rolling the wrist over the short edge of the card.
export function showTrump(
  source: HandPose & { depth: number },
  plane: Quaternion,
  top: Vector3,
  t: number,
  local: boolean
) {
  const u = Math.min(t, 1 - t)
  const gather = step(0.038, 0.168, u)
  const lift = step(0.198, 0.286, u)
  const flip = step(0.276, 0.435, u)
  const sweep = step(0.33, 0.67, t) - 0.5
  const w = source.size
  const normal = new Vector3(0, 0, 1).applyQuaternion(plane)
  const along = new Vector3(1, 0, 0).applyQuaternion(plane)
  const delta = source.position.clone().sub(top)
  const pickup = top
    .clone()
    .addScaledVector(normal, delta.dot(normal))
    .addScaledVector(along, delta.dot(along) * (1 - lift) + lift * w * 0.6)
    .addScaledVector(up.clone().applyQuaternion(plane), w * (0.03 + 0.86 * lift))
  const target = local
    ? new Vector3(0.018 - 0.023 * sweep, -0.003, -0.326)
    : new Vector3(-0.012 - 0.059 * sweep, 1.086, 0.412)
  const held = pickup.lerp(target, flip)
  const size = w + ((local ? 0.078 : 0.094) - w) * flip
  const rotation = plane
    .clone()
    .slerp(new Quaternion().setFromAxisAngle(up, local ? 0 : Math.PI), flip)
    .multiply(new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), (local ? -2.52 : -2.93) * flip))
    .premultiply(new Quaternion().setFromAxisAngle(up, flip * (local ? sweep * 0.68 : sweep * 0.43 - 0.19)))
  const wrist = pinchPose(
    held,
    rotation,
    size,
    size * source.depth * thickness,
    0.3 * clamp(u / 0.201, 0, 1),
    w * 1.35 * (1 - step(0.106, 0.181, u)),
    0
  )
  // Reach almost all the way to the fan before the finger pads close.
  // Leave the same time for the return so the wrist eases onto the table.
  wrist.reach = step(0, 0.159, u)
  wrist.curl = step(0.018, 0.142, u)
  const card = {
    position: source.position.clone().lerp(held, gather),
    rotation: source.rotation.clone().slerp(rotation, gather),
    size,
    depth: source.depth,
  }
  return { card, wrist }
}

// Spread the speed of a long hand movement across the middle of the stroke.
// Both velocity and acceleration reach zero at each end. The peak speed is
// 1.5 times the average, so a short reach stays readable on slower displays.
export function cardStroke(a: number, b: number, t: number) {
  const u = clamp((t - a) / (b - a), 0, 1)
  return step(0, 1, u) + 12 * (u * (1 - u)) ** 3 * (1 - 2 * u)
}

// All positions in the fan and the release are measured in the same frame.
// Until extraction, only the in-plane coordinates and roll can change.
export function throwMotion(packet: Packet, targets: Landing[], t: number) {
  const { tilt, center, cards } = packet
  const w = cards[0].size
  const gather = step(0.073, 0.241, t)
  const lift = cardStroke(0.29, 0.445, t)
  const flick = cardStroke(0.39, 0.633, t)
  const roll = cardStroke(0.421, 0.635, t)
  const flight = clamp((t - 0.642) / (landed - 0.642), 0, 1)
  const normal = new Vector3(0, 0, 1).applyQuaternion(tilt)
  const depth = (card: HandPose) => card.position.clone().sub(center).dot(normal)
  const near = Math.max(...cards.map((c) => depth(c) + (w * c.depth * thickness) / 2))
  const far = Math.min(...cards.map((c) => depth(c) - (w * c.depth * thickness) / 2))
  const middle = (near + far) / 2
  // Reach left or right according to the original slot, then straighten
  // the packet above the other cards as it clears the thumb.
  const along = new Vector3(1, 0, 0).applyQuaternion(tilt)
  const slot = cards[0].position.clone().sub(center).dot(along)
  const pickup = clamp(slot * 0.78, -w * 0.49, w * 0.64)
  const castPoint = center
    .clone()
    .addScaledVector(normal, middle)
    .addScaledVector(along, pickup * (1 - lift))
    .add(new Vector3(0, w * (0.025 + lift * 0.885), 0).applyQuaternion(tilt))
  const target = targets[0]
  const castRotation = tilt.clone().slerp(target.rotation, 0.48 * roll)
  const castSize = w * (1 + flick * 0.39)
  // Carry the packet forward and open the fingers before it starts to turn.
  const forward = target.position.clone().sub(castPoint)
  castPoint.addScaledVector(forward, Math.min(0.165 / Math.max(0.001, forward.length()), 0.31) * flick)
  // The elbow starts forward before the wrist rolls. Both fingers and all
  // sheets travel on this arc together until the packet leaves the hand.
  castPoint.add(new Vector3(0.052 * flick, 0.035 * flick + 0.056 * flick * (1 - flick), 0).applyQuaternion(tilt))
  const separate = cardStroke(0.59, 0.721, t)
  const wrist = pinchPose(
    castPoint,
    castRotation,
    castSize,
    ((near - far) * castSize) / w,
    t,
    (1 - cardStroke(0.145, 0.27, t)) * w * 1.35,
    // Clear the trailing sheet even when the player looks down across the fan.
    0.155 * separate
  )
  const moving = cards.map((card, i) => {
    const dest = targets[i]
    const carry = castPoint
      .clone()
      .add(new Vector3(0, 0, ((depth(card) - middle) * castSize) / w).applyQuaternion(castRotation))
    const position = card.position.clone().lerp(carry, gather)
    const rotation = card.rotation.clone().slerp(castRotation, gather)
    const travel = flight * (1.15 - 0.15 * flight)
    // Keep the plane of the packet fixed until all pads have left its edge.
    const flip = step(0.647, 0.827, t)
    position.lerp(dest.position, travel)
    position.addScaledVector(new Vector3(0, 1, 0).applyQuaternion(tilt), 4 * travel * (1 - travel) * 0.051)
    rotation.slerp(dest.rotation, flip)
    return { id: card.id, position, rotation, size: castSize + (dest.size - castSize) * travel, depth: card.depth }
  })
  return { wrist, moving, placement: flight * flight * (3 - 2 * flight) }
}

export function packetTop(poses: HandPose[], tilt: Quaternion, origin: Vector3) {
  const vertical = new Vector3(0, 1, 0).applyQuaternion(tilt)
  let height = -Infinity
  for (const pose of poses) {
    const y = vertical.dot(pose.position.clone().sub(origin))
    const dx = Math.abs(vertical.dot(new Vector3(1, 0, 0).applyQuaternion(pose.rotation)))
    const dy = Math.abs(vertical.dot(new Vector3(0, 1, 0).applyQuaternion(pose.rotation)))
    height = Math.max(height, y + ((dx + dy * aspect) * pose.size) / 2)
  }
  return origin.clone().addScaledVector(vertical, height)
}

export function pinchPose(
  castPoint: Vector3,
  castRotation: Quaternion,
  castSize: number,
  packetDepth: number,
  t: number,
  approach: number,
  exit: number
): WristPose {
  const release = step(0.565, 0.656, t)
  const scale = castSize / gripWidth
  return {
    position: new Vector3(
      0.34 * castSize + 0.12 * scale + approach + exit,
      0.46 * castSize - 0.022 * scale + approach * 0.178,
      -0.018 * scale
    )
      .applyQuaternion(castRotation)
      .add(castPoint),
    rotation: castRotation.clone().multiply(pinch),
    scale,
    reach: cardStroke(0, 0.226, t) * (1 - cardStroke(0.662, 1, t)),
    curl: cardStroke(0.025, 0.185, t) * (1 - cardStroke(0.688, 0.96, t)),
    opening: (packetDepth * gripWidth) / (2 * castSize) + 0.00045 + 0.014 * (1 - step(0.235, 0.292, t) + release),
  }
}
