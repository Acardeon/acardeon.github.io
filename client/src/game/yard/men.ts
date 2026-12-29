import { mioHair } from './mioHair.js'
import { mioGreeting, mioMotion } from './mioMotion.js'
import { bendLimb } from './bend.js'
import { suit, armhole } from './skin.js'
import { neutralFace, type Expression } from './reactions.js'
import { face } from './faces.js'
import { contactShadow, firstGrip, openHand, opponentGrip, playingHand } from './hands.js'
import { lower, raisedWaist, sleeveMesh, torso } from './wardrobe.js'
import { step, type WristPose } from './throw.js'
import { Euler, FrontSide, Group, Matrix4, Mesh, Object3D, Quaternion, Vector3 } from 'three'
import { MODELS, type ModelId } from '../../../../shared/game.js'
import { clamp, rad } from './mesh.js'

// Swatches and proportions sculpted from the player references, in attachment order.
// Shoulder offsets and eye heights are in metres.
const people = [
  {
    skin: 0xefba92,
    tan: 0xc78766,
    flush: 0xd99272,
    coat: 0x254571,
    trim: 0xffe6be,
    cuff: 0x172d50,
    pants: 0x4e5056,
    shoulder: 0.211,
    height: 1.19,
  },
  {
    skin: 0xc78e72,
    tan: 0x99624d,
    flush: 0xb17860,
    coat: 0x405352,
    trim: 0xe2e4d7,
    cuff: 0x2a3739,
    pants: 0x253032,
    shoulder: 0.218,
    height: 1.168,
  },
  {
    skin: 0xd7a28a,
    tan: 0xb27860,
    flush: 0xcd8c74,
    coat: 0x312d2f,
    trim: 0x58463a,
    cuff: 0x201e21,
    pants: 0x343238,
    shoulder: 0.228,
    height: 1.18,
  },
  {
    skin: 0xe7ae81,
    tan: 0xac6f4a,
    flush: 0xc48261,
    coat: 0xeee9d9,
    trim: 0x474348,
    cuff: 0xd49d77,
    pants: 0x283047,
    shoulder: 0.206,
    height: 1.166,
  },
  {
    skin: 0xe2a175,
    tan: 0xac694a,
    flush: 0xc67c5e,
    coat: 0x252326,
    trim: 0x514b44,
    cuff: 0x15161a,
    pants: 0xffedd2,
    shoulder: 0.236,
    height: 1.18,
  },
  {
    skin: 0xe9a683,
    tan: 0xb87159,
    flush: 0xcf7c66,
    coat: 0xe42f22,
    trim: 0x79778a,
    cuff: 0xb3221d,
    pants: 0x454954,
    shoulder: 0.22,
    height: 1.168,
  },
  {
    // Keep Mio's palm proportions independent of her narrower shoulders.
    handBreadth: 1 + (0.162 - 0.219) * 2.2,
    handScale: 0.94,
    skin: 0xffe6db,
    tan: 0xe9a4a3,
    flush: 0xf6a0ad,
    coat: 0x302534,
    trim: 0x958692,
    cuff: 0x3c3141,
    pants: 0x2a2330,
    shoulder: 0.141,
    height: 1.156,
  },
]
// Rig 6 belongs to the train attendant, outside the playable roster.
export const rigIndex = (id: ModelId) => id === 'M07' ? 7 : MODELS.indexOf(id)
const leftRight = [-1, 1]
export const eyeHeight = (model: ModelId) => people[MODELS.indexOf(model)].height
function group(name: string, parent?: Object3D) {
  const part = new Group()
  part.name = name
  parent?.add(part)
  return part
}
function sleeve(id: ModelId, side: number, upper: boolean, lite: boolean) {
  return sleeveMesh(rigIndex(id), people[MODELS.indexOf(id)], side, upper, lite)
}
export function forearm(id: ModelId, side: number, lite: boolean) {
  return sleeve(id, side, false, lite)
}
export function armParts(id: ModelId, side: number, lite = false) {
  const hand = openHand(people[MODELS.indexOf(id)], side, lite)
  return { upper: sleeve(id, side, true, lite), lower: forearm(id, side, lite), ...hand }
}
const up = new Vector3(0, 1, 0)
const down = new Vector3(0, -1, 0)
const flip = new Quaternion(1, 0, 0, 0)
const initial = new Quaternion().setFromAxisAngle(up, Math.PI)
const benchFrame = new Quaternion()

export function segment(part: Object3D, from: Vector3, to: Vector3) {
  const axis = new Vector3().subVectors(to, from)
  part.position.copy(from)
  part.scale.y = axis.length()
  // A hanging upper arm sits at the antipode of +Y. Use -Y as its
  // rest direction to avoid a full roll when the elbow passes underneath.
  axis.normalize()
  if (part.name === 'UpperArm') part.quaternion.setFromUnitVectors(down, axis).multiply(flip)
  else part.quaternion.setFromUnitVectors(up, axis)
}
function armElbow(
  shoulder: Vector3,
  hand: Vector3,
  side: number,
  frame: Quaternion,
  fingers?: Vector3,
  lift = 0,
  raise = 0,
  atTable = false,
  fold = 0,
  mio?: { tuck: number }
) {
  // Intersect the two joint spheres in jacket space. The upper arm is a
  // little longer than the forearm. Keep the elbow out from the ribs as
  // the wrist moves towards the face, back as it drops below the table.
  const inverse = frame.clone().invert()
  const delta = hand.clone().sub(shoulder).applyQuaternion(inverse)
  const distance = Math.max(0.001, delta.length())
  // Mio has shorter arms. Keep a little compliance near full extension
  // so the hand still meets a shared card or glass at its world anchor.
  const tuck = mio?.tuck ?? 0
  const extension = mio ? step(0.445, 0.6, distance) : 1
  const upper = 0.31 - 0.034 * (1 - extension)
  const lower = 0.302 - 0.033 * (1 - extension)
  const forward = step(0, 0.26, delta.z)
  const across = step(0, 0.16, -side * delta.x) * forward
  const pole = new Vector3(side * (0.36 + 0.68 * forward), -0.85, -0.95 + 0.84 * forward + 0.84 * across)
  // A raised, vertical finger leads the forearm upwards. Let the elbow
  // tuck under it rather than cranking the wrist to point at the ceiling.
  if (tuck) {
    // Drop the elbows beside the waist and let the wrists come forward.
    // Keep the fan elbow in the bench frame. The free arm follows the ribs.
    const soft = new Vector3(side * (side < 0 ? 0.29 : 0.36), -1, side < 0 ? -0.74 : -0.43)
    if (side > 0) soft.applyQuaternion(inverse)
    pole.lerp(soft, tuck)
  }
  if (fold) pole.lerp(new Vector3(side * 0.29, -0.61, -1.02), fold)
  if (lift) pole.lerp(new Vector3(side * 0.18, -1, 0.14), lift)
  const along = (distance * distance + upper * upper - lower * lower) / (2 * distance)
  delta.divideScalar(distance)
  pole.addScaledVector(delta, -pole.dot(delta)).normalize()
  // Ease through the last few degrees of extension instead of snapping
  // from a bent elbow to a straight line at the reach limit.
  // Leave clearance between the two sleeve folds at the inside of a
  // tightly bent elbow. The padded cuff can slide slightly up the wrist.
  const reach = Math.sqrt(Math.max(0, upper * upper - along * along))
  const radius = side < 0 ? Math.min(reach, Math.max(0.258, 1.37 * distance)) : reach
  const bend = 0.046 + (radius - 0.046) * step(0.046, 0.078, radius)
  if (fingers) {
    // Swivel about the shoulder-to-hand axis. Keep the elbow on the
    // outside of the ribcage, and never flip poles when the hand turns
    // through the opposite direction. Both bone lengths stay unchanged.
    const aim = fingers.clone().normalize().applyQuaternion(inverse)
    const forearm = delta
      .clone()
      .multiplyScalar(distance - along)
      .addScaledVector(pole, -bend)
    const weight = step(0.58, 1.42, aim.angleTo(forearm)) * (1 - tuck)
    const turn = pole.clone().cross(aim).dot(delta)
    pole.applyAxisAngle(delta, -0.68 * weight * Math.tanh(2.1 * turn))
  }
  if ((side < 0 || atTable) && tuck < 1) {
    // At the table the elbow can swivel about the shoulder-to-wrist
    // line, leaving the planted hand and the two bone lengths unchanged.
    const support = (1 - tuck) * (atTable ? 1 : Math.max(
      step(0, 0.27, raise),
      step(0.697, 0.78, hand.y) * step(1.001, 0.92, hand.y) * step(0.032, 0.127, delta.z)
    ))
    if (support > 0) {
      const vertical = up.clone().applyQuaternion(inverse)
      const rise = delta.dot(vertical)
      vertical.addScaledVector(delta, -rise)
      const span = vertical.length() * bend
      vertical.normalize()
      const current = pole.dot(vertical)
      const floor = side > 0 ? 0.820 : 0.831
      const required = clamp((floor - shoulder.y - along * rise) / Math.max(0.001, span), -0.99, 0.89)
      const need = required - current
      if (need > 0) {
        const outward = delta.clone().cross(vertical).multiplyScalar(-side)
        const height = current + need * support * step(0, 0.08, need)
        pole
          .copy(vertical)
          .multiplyScalar(height)
          .addScaledVector(outward, Math.sqrt(1 - height * height))
      }
    }
  }
  const elbow = delta.multiplyScalar(along).addScaledVector(pole, bend)
  return elbow.applyQuaternion(frame).add(shoulder)
}

const handAxis = (wrist: Object3D) => new Vector3(0, 0, -1).applyQuaternion(wrist.quaternion)

// Holding a card fixes the distance between thumb and index, but still
// allows a swivel in its plane. Pivot at the pinch instead of rotating
// the whole wrist through the sheet when turning over the trump.
function cardWrist(wrist: Object3D, shoulder: Vector3, frame: Quaternion, amount: number, mio?: { tuck: number }) {
  const elbow = armElbow(shoulder, wrist.position, -1, frame, handAxis(wrist), 0, 0, false, 0, mio)
  const arm = wrist.position.clone().sub(elbow).normalize().applyQuaternion(wrist.quaternion.clone().invert())
  const strength = step(-0.78, -0.04, arm.z) * amount
  if (!strength) return
  const pivot = new Vector3(-0.018, 0.022, -0.121).multiplyScalar(wrist.scale.x)
  wrist.position.add(pivot.clone().applyQuaternion(wrist.quaternion))
  wrist.rotateX(0.79 * strength * Math.tanh(2.3 * arm.y))
  wrist.position.sub(pivot.applyQuaternion(wrist.quaternion))
}

// At the far end of the table the shoulder follows the hand. Start
// shifting weight while the elbow still has a few degrees of flexion.
function shoulderTravel(shoulder: Vector3, target: Vector3) {
  const delta = target.clone().sub(shoulder)
  const reach = delta.length()
  return delta.setLength(Math.max(0, reach - 0.581) * step(0.581, 0.64, reach))
}

// A tucked elbow approaches the hand from below. Raise the near edge
// of Mio's first-person cuff while keeping the palm pads on the table.
function localCuff(mio: boolean, reach: number) {
  return new Vector3(0, 0.038 + (mio ? 0.01 * (1 - step(0, 0.78, reach)) : 0), 0.033)
}

// Treat the sleeve end as the joint. On the way down the cuff leads and
// the palm follows it, rather than rotating about the centre of the hand.
function guideHand(
  wrist: Object3D,
  shoulder: Vector3,
  frame: Quaternion,
  motion: WristPose,
  target: Vector3,
  facing: Quaternion,
  local: boolean,
  mio: boolean
) {
  const a = motion.reach
  if (a === 0) return
  const middle = motion.gesture === 'middle'
  const grip = motion.grip ?? 0
  const pivot = local ? localCuff(mio, a) : new Vector3(0, 0.031, 0.026)
  const start = pivot.clone().applyQuaternion(wrist.quaternion).add(wrist.position)
  const axis = handAxis(wrist)
  const aim = new Vector3(0, 0, -1).applyQuaternion(facing)
  const end = target.clone().addScaledVector(aim, -0.027)
  end.y += local && middle ? -0.007 : 0.02
  const cuff = start.clone().lerp(end, a)
  // Unweight the palm before advancing. Keep the elbow out from the
  // ribs as the hand sweeps across the chest towards the opposite side.
  const sweep = Math.sin(Math.PI * a)
  const side = local ? -1 : 1
  // Mio leads with the wrist in a tighter, higher arc followed by a
  // small outward flourish. Both views use the same path.
  cuff.y += (mio ? 0.113 - 0.035 * a : 0.081) * sweep
  cuff.x -= side * (mio ? 0.026 + 0.025 * Math.sin(a * 2 * Math.PI) : 0.058) * sweep
  cuff.z += side * 0.079 * sweep
  const offset = cuff.clone().sub(shoulder)
  const active = step(0, 0.4, a)
  const distance = offset.length()
  const limit = clamp(distance, 0.28, 0.55)
  cuff.addScaledVector(offset, active * (limit / distance - 1))

  function axes(at: Vector3, raise = 0) {
    const elbow = armElbow(shoulder, at, -1, frame, undefined, middle ? 0.92 * raise : 0, raise,
      false, 0, mio ? { tuck: 1 - step(0, 0.75, raise) } : undefined)
    const forearm = at.clone().sub(elbow).normalize()
    const outside = elbow.clone().sub(shoulder).cross(forearm).normalize()
    return { forearm, outside, elbow }
  }
  // Measure pronation from the elbow's own plane. This stays continuous
  // when the camera turns through either end of the yaw range.
  const rest = axes(start)
  const back = up
    .clone()
    .applyQuaternion(wrist.quaternion)
    .applyQuaternion(new Quaternion().setFromUnitVectors(axis, rest.forearm))
  const neutral = Math.atan2(rest.outside.clone().cross(back).dot(rest.forearm), rest.outside.dot(back))
  const { forearm, outside, elbow } = axes(cuff, a)
  const upright = aim.clone().cross(up).normalize().applyQuaternion(new Quaternion().setFromUnitVectors(aim, forearm))
  const thumb = Math.atan2(outside.clone().cross(upright).dot(forearm), Math.max(0.12, outside.dot(upright)))
  const roll = neutral + ((middle ? 1.39 : thumb) - neutral) * (0.8 * a + 0.2 * grip)
  outside.applyAxisAngle(forearm, roll)

  // Flexion and lateral deviation have different ranges. Resolve them
  // separately so an extreme look direction cannot twist the palm over.
  const lateral = forearm.clone().cross(outside)
  const point = axis.lerp(aim, a).normalize()
  const along = Math.max(0.22, point.dot(forearm))
  const flex = 0.78 * Math.tanh(point.dot(outside) / (0.78 * along))
  const tilt = 0.39 * Math.tanh(point.dot(lateral) / (0.39 * along))
  const limited = forearm.clone().addScaledVector(outside, flex).addScaledVector(lateral, tilt).normalize()
  point.lerp(limited, active).normalize()
  back.copy(outside).applyQuaternion(new Quaternion().setFromUnitVectors(forearm, point))
  lateral.crossVectors(point, back)
  wrist.quaternion.setFromRotationMatrix(new Matrix4().makeBasis(lateral, back, point.negate()))
  // The thumb grip already rolls the skin through a quarter turn.
  if (!middle) wrist.rotateZ((grip * Math.PI) / 2)
  wrist.position.copy(cuff).sub(pivot.applyQuaternion(wrist.quaternion))
  return elbow
}

type ToastPose = { toastRise: number; contact: number; lift: number; reach?: number; stand?: number }
const shoulderLift = (pose: ToastPose) => 0.295 * pose.toastRise - 0.1 * pose.contact + 0.2 * (pose.stand ?? 0)
const shoulderAdvance = (pose: ToastPose) => 0.32 * pose.contact + 0.16 * (pose.stand ?? 0)
function localShoulder(width: number, distance: number, lean: number, toast?: ToastPose) {
  // The right shoulder reaches towards the table. The left stays back
  // against the bench so the cards can be held close to the chest.
  const back = width > 0 ? 0.081 : 0.146
  return new Vector3(
    width + 0.122 * lean,
    0.94 - 0.16 * lean + (toast ? shoulderLift(toast) : 0),
    distance + back - 0.042 * lean - (toast ? shoulderAdvance(toast) : 0)
  )
}

export interface Angles {
  yaw: number
  pitch: number
  roll: number
}
export const neutral: Angles = { yaw: 0, pitch: -17, roll: 0 }
// Wrist origins just outside the lip of the table. The fingertips extend
// onto the felt. A diagonal seat has a different lip depth on each side.
function mioPalmDepth(restDepth?: number) {
  return restDepth ? (restDepth < 0.3 ? 0.139 : 0.31) : 0.185
}

// From the tucked pose the palm travels farther to the glass. Spread
// the travel across the pickup/release and keep the arc shallow. At
// contact the original grip, timing and zero end velocities are exact.
function mioGlassReach(motion?: WristPose) {
  if (motion?.gesture !== 'beer' || !motion.gripRadius || motion.stand !== undefined) return
  const a = motion.reach
  return a + 0.4 * a * (1 - a) * (1 - 2 * a)
}

export function man(id: ModelId, lite = false, restDepth?: number) {
  const m = rigIndex(id),
    p = people[MODELS.indexOf(id)]
  const root = group(id),
    pelvis = group('Pelvis', root),
    spine = group('Spine', root)
  const chest = group('Chest', spine),
    neck = group('Neck', chest)
  const { head, eyes, pose: expression, throat } = face(m, lite)
  neck.add(head)
  neck.position.set(0, p.height - 0.096, 0.019)
  head.position.set(0, 0.096, 0.006)
  const hair = id === 'M07' ? mioHair(chest, neck, head, lite) : undefined
  const legs = lower(m, p, lite, restDepth)
  root.add(legs.mesh)
  const waistcoat = raisedWaist(p, lite, m)
  pelvis.add(waistcoat)
  const clothes = torso(m, p, lite)
  chest.add(clothes)
  const tailor = suit(clothes, p.shoulder)
  const lifts = [0, 0]
  let feeling = neutralFace
  const react = (mood: Expression) => {
    feeling = mood
  }
  let breathing = 0
  function drape() {
    tailor(chest.quaternion, lifts[1], lifts[0], breathing)
  }
  const right = playingHand(p, lite)
  const arms = leftRight.map((side) => {
    const arm =
      side === 1
        ? armParts(id, side, lite)
        : { upper: sleeve(id, side, true, lite), lower: forearm(id, side, lite), ...right }
    const g = group(side === 1 ? 'Left' : 'Right', root)
    g.add(arm.upper, arm.lower, arm.wrist)
    return arm
  })
  arms[1].wrist.name = 'EmptyLeftWrist'
  const holdingWrist = group('LeftWrist', root)
  const fan = group('FanGrip', holdingWrist)
  fan.position.set(-0.037, 0.048, 0.106)
  group('FreeGrip', arms[0].wrist).position.set(0, 0.022, -0.12)
  // Seen from across the table, the curled fingers are on the backs of
  // the cards. The thumb and palm stay on the player's side. The packet
  // occupies only |z| < 6 mm, with its lowest corner above y = -59 mm.
  const packet = opponentGrip(p, lite)
  fan.add(packet.hand)
  fan.rotation.set(0.095, -0.16, -0.115, 'YXZ')
  const fanOffset = fan.position.clone()
  const fanRest = fan.quaternion.clone()
  const swing = new Euler(0, 0, 0, 'YXZ')
  const grip = new Vector3()
  let articulated = false
  function connect(
    arm: (typeof arms)[number],
    shoulder: Vector3,
    hand: Vector3,
    side: number,
    aim?: Vector3,
    guided?: Vector3,
    tuck = 0
  ) {
    // When the hands rest over the lap the elbows settle beside the waist.
    // Fade back into the regular pole before the palm reaches the tabletop.
    const fold = hair ? step(0.754, 0.682, hand.y) * step(0.188, 0.14, Math.abs(hand.x)) : 0
    const elbow = guided ?? armElbow(shoulder, hand, side, chest.quaternion, aim, 0, 0, false, fold, hair ? { tuck } : undefined)
    segment(arm.upper, shoulder, elbow)
    segment(arm.lower, elbow, hand)
    bendLimb(arm.upper, arm.lower)
    if (side === -1) right.fitSleeve(arm.lower)
    lifts[side === 1 ? 1 : 0] = armhole(arm.upper, chest.quaternion, side)
    return elbow
  }
  function cuff() {
    const { wrist } = right
    return new Vector3(0, 0.031, 0.026)
      .multiplyScalar(wrist.scale.x)
      .applyQuaternion(wrist.quaternion)
      .add(wrist.position)
  }
  function play(motion: WristPose) {
    const glass = hair ? mioGlassReach(motion) : undefined
    const { wrist } = right,
      a = glass ?? motion.reach
    const shoulder = new Vector3(-p.shoulder, 0.94, 0).applyQuaternion(chest.quaternion).add(chest.position)
    const free = motion.gesture === 'like' || motion.gesture === 'middle'
    let guided: Vector3 | undefined
    if (free) guided = guideHand(wrist, shoulder, chest.quaternion, motion, motion.position, motion.rotation, false, id === 'M07')
    else {
      wrist.position.lerp(motion.position, a)
      wrist.position.y += (glass === undefined ? 0.072 : 0.055) * Math.sin(a * Math.PI)
      wrist.quaternion.slerp(motion.rotation, a)
    }
    wrist.scale.setScalar(1 + (motion.scale - 1) * a)
    right.bend(motion)
    articulated = true
    const tuck = 1 - step(0, 0.78, a)
    if (motion.curl) cardWrist(wrist, shoulder, chest.quaternion, motion.curl, hair ? { tuck } : undefined)
    const end = cuff()
    connect(arms[0], shoulder, end, -1, free ? undefined : handAxis(wrist), guided, tuck)
    drape()
    hair?.follow()
  }
  function pose(
    a: Angles,
    look: Angles,
    bodyYaw: number,
    t: number,
    reach = 0,
    rest = false,
    sweep = 0,
    lean = 0,
    aside = 0,
    smoking = 0,
    drink = 0,
    anger = 0,
    stand = 0,
    stretch?: Vector3,
    toast?: ToastPose,
    stretchWeight = 1
  ) {
    const turning = (clamp(Math.abs(bodyYaw) - 30, 0, 75) * Math.sign(bodyYaw)) / 3
    // Let the eyes turn before the shoulder while the fingers are still
    // wrapped around the glass on the table.
    const y = turning * (hair ? 0.48 : 1) * (1 - 0.8 * lean - 0.6 * drink) * (1 - (toast?.reach ?? toast?.lift ?? 0))
    const phase = t * (1.4 + 0.061 * m) + m * 1.17 + 0.185 * Math.sin(t * 0.565 + m)
    const relax = (1 - drink) * (1 - smoking) * (1 - (toast?.toastRise ?? 0)) * (1 - stand) * (1 - lean)
    const style = hair && mioMotion(t, feeling, rest, relax, reach, aside, anger)
    const air = style?.breath ?? (0.0041 * Math.sin(phase) + 0.0013 * Math.sin(phase * 2 - 0.7))
    const breath = air * (1 - 0.61 * drink - 0.33 * smoking) + 0.0048 * smoking + 0.005 * feeling.inhale
    const accent = style?.nod ?? relax * (feeling.nod * 0.063 + 0.016 * feeling.dismay - 0.009 * feeling.smile)
    const weightShift = style?.shift ??
      relax * (0.0032 * Math.sin(0.615 * phase) + 0.0016 * Math.sin(0.935 * phase - 0.91) + 0.004 * feeling.tilt)
    // Allow the near shoulder to follow the arm. Shift the rib cage about
    // the lumbar spine, keeping the hips and the contact points stationary.
    const free = (1 - lean) * (1 - stand) * (1 - (toast?.toastRise ?? 0)) * (1 - drink)
    const intent = free * Math.max(reach, aside * 0.61, anger)
    const sink = free * (m === 3 ? 0.015 : m === 1 ? 0.009 : 0)
    const nod = style?.lean ??
      free *
      (0.009 * Math.sin(phase - 0.48) +
        0.003 * Math.sin(phase * 1.72) +
        0.009 * feeling.focus -
        0.008 * feeling.surprise)
    const roll = style?.tilt ?? free * ([-0.019, 0.087, -0.031, 0.057, -0.009, -0.047][m] + 0.012 * Math.sin(0.71 * phase))
    // Pivot around the seated waist. Neck and shoulders share the same transform.
    chest.rotation.set(0.1 * lean, -y * rad, 0.245 * lean, 'YXZ')
    chest.position.set(0.106 * lean, breath - 0.124 * lean, -0.052 * lean)
    // The seated accents already fade with the rise. Keep their residual
    // rotation on the first and last frames of the lean.
    chest.rotation.x += 0.048 * intent + nod - sink
    chest.rotation.y += 0.059 * intent
    chest.rotation.z -= 0.014 * intent + weightShift
    chest.position.x += 0.54 * weightShift - 0.012 * intent
    chest.position.y -= sink * 0.48
    chest.position.z -= 0.54 * (0.048 * intent + nod - sink)
    // On the diagonal benches leave room for the front corner of the jacket.
    const back = restDepth ? 0.062 : 0
    chest.position.z -= back
    const lift = toast?.toastRise ?? 0
    const forward = toast?.contact ?? 0
    const distance = stretch ? Math.hypot(stretch.x, stretch.z) : 0
    const rise = Math.max(lift, stand + (1 - stand) * step(0.26, 0.74, distance) * stretchWeight)
    // Both feet stay planted. Shift a little to the loaded leg before
    // leaning across the table. The hips stay on our side of its edge.
    pelvis.position.set(0, 0.19 * rise, 0.009 * rise)
    waistcoat.visible = rise > 0 || !!stretch
    if (waistcoat.visible) {
      const waist = new Vector3(0, 0.56, 0)
      const hinge = waist.clone().applyQuaternion(chest.quaternion).add(chest.position)
      hinge.y += 0.269 * rise
      hinge.z += 0.019 * rise
      if (lift) {
        // Bring the shoulders forward only after lifting the hem clear.
        const bend = 0.285 * lift + 0.57 * forward
        chest.rotation.x += bend
        chest.rotation.y *= 1 - lift
        hinge.z += 0.117 * forward * step(0.62, 1, lift)
      } else {
        chest.rotation.x += 0.19 * rise
        if (stretch) {
          const reach = step(0.38, 0.99, distance)
          const turn = clamp(Math.atan2(stretch.x + 0.18, stretch.z), -1.42, 1.42) * step(0.12, 0.68, distance)
          const orientation = chest.quaternion.clone()
          chest.rotation.set(0.74 * reach + 0.19 * rise, turn * (turn < 0 ? 0.5 : 0.88), 0, 'YXZ')
          const shoulder = new Vector3(-p.shoulder, 0.38, 0).applyQuaternion(chest.quaternion).add(hinge)
          const along = new Vector3(1, 0, 0).applyQuaternion(root.quaternion.clone().invert())
          const travel = shoulderTravel(shoulder, stretch)
          travel.y = 0
          const sideways = travel.dot(along)
          const pull = stretchWeight * step(0.28, 0.75, stretch.y)
          travel.addScaledVector(along, -sideways).clampLength(0, 0.11 * step(0.4, 1, rise))
          hinge.addScaledVector(travel.addScaledVector(along, sideways), pull)
          pelvis.position.addScaledVector(along, 0.29 * sideways * pull)
          // Blend about the hinge so the coat follows the spine's arc.
          chest.quaternion.slerp(orientation, 1 - stretchWeight)
        }
      }
      chest.position.copy(hinge).sub(waist.applyQuaternion(chest.quaternion))
      const hips = new Vector3(0, 0.5, 0)
      const torso = new Vector3(0, 0.59, 0).applyQuaternion(chest.quaternion).add(chest.position).sub(pelvis.position)
      segment(waistcoat, hips, torso)
    }
    legs.rise(pelvis.position, restDepth ? root.rotation.y : 0)
    // Meet the cigarette halfway. The neck turns less than the eyes when
    // looking over a shoulder, keeping the right arm in front of the coat.
    smoking = Math.min(1, smoking * 1.5)
    const relative = clamp(a.yaw - y, -80, 80)
    const contact = Math.max(smoking, drink)
    let turn = relative + (clamp(relative, -28 + 9 * smoking, 25 - 6 * smoking) - relative) * contact
    let pitch = a.pitch + (clamp(a.pitch, -1, 18 - 4 * drink) - a.pitch) * contact
    // Mio's shorter face needs a little more forward travel to clear
    // the collar with the little finger, keeping the filter at her lips.
    neck.position.z = 0.019 + (style ? 0.067 : 0.06) * smoking + (restDepth ? 0.078 : 0.046) * drink
    if (stand && stretch) {
      // Lead the grasp with the eyes. Solve in the bent torso frame so
      // the head doesn't double the tilt or look away during the pass.
      const focus = stretch.clone().sub(chest.position).applyQuaternion(chest.quaternion.clone().invert()).sub(neck.position)
      const attend = step(0, 0.86, stretchWeight)
      const targetYaw = clamp(-Math.atan2(focus.x, Math.max(0.13, focus.z)) / rad, -51, 51)
      const targetPitch = clamp(Math.atan2(focus.y, Math.hypot(focus.x, focus.z)) / rad, -34, 32)
      turn += (targetYaw - turn) * attend
      pitch += (targetPitch - pitch + 1.6 * Math.sin(phase + 0.37)) * attend
    }
    neck.rotation.set(-pitch * rad * 0.28 + 0.36 * accent, -turn * rad * 0.31, 0.018 * feeling.tilt * relax, 'YXZ')
    head.rotation.set(
      -pitch * rad * 0.72 + 0.64 * accent + 0.009 * relax * Math.sin(phase - 0.85),
      -turn * rad * 0.69 + (style?.turn ?? 0) + 0.013 * relax * Math.sin(0.73 * phase - 1.11),
      a.roll * rad * (1 - 0.6 * drink) + roll * (1 - contact) + 0.057 * feeling.tilt * relax,
      'YXZ'
    )
    throat(0.984, neck)
    expression(
      t,
      clamp((look.yaw - a.yaw) * -0.00051, -0.008, 0.008),
      clamp((look.pitch - a.pitch) * 0.0004, -0.004, 0.004),
      anger,
      drink,
      smoking,
      feeling
    )
    for (let j = 0; j < 2; j++) {
      const side = leftRight[j],
        arm = arms[j],
        move = j === 0 ? reach : 0
      const shoulder = new Vector3(side * p.shoulder, 0.94, 0).applyQuaternion(chest.quaternion).add(chest.position)
      const hand = arm.wrist.position
      hand.set(
        side * (j ? 0.088 : Math.max(0.302, p.shoulder + 0.088)) + sweep * move,
        (j ? 0.889 : 0.805) + move * 0.095 + (rest ? -0.093 : breath),
        (rest ? 0.173 : j ? 0.251 : 0.218) + move * 0.258
      )
      if (rest && style) {
        // Fold the hands inwards over the lap, lifting them slightly on a bow.
        hand.x = side * (0.103 - style.lap * 0.24)
        hand.y = 0.610 + Math.max(0, style.lap) ** 2 * 21 + 0.026 * j - (restDepth ? 0.003 : 0)
        hand.z = 0.161 + 0.33 * style.lap
      }
      if (j) {
        // Move the entire packet (including the curled fingers) in the same
        // frame as the head. Limit the reach to an arc the elbow can follow.
        const yaw = rest ? 0 : clamp(-a.yaw * 0.68, -42, 44) * rad
        const pitch = rest ? 0 : clamp(a.pitch - neutral.pitch, -32, 45) * rad
        const settle = (rest ? 0 : 1 - move) * (1 - 0.7 * aside)
        const roll = rest ? 0 : a.roll * rad * 0.72 + (style?.fanRoll ?? 0) + settle * 0.014 * Math.sin(phase * 1.21 - 0.8)
        swing.set(-pitch * 0.47, yaw, roll, 'YXZ')
        fan.quaternion.setFromEuler(swing)
        fan.position.copy(fanOffset).applyQuaternion(fan.quaternion)
        fan.quaternion.multiply(fanRest)
        hand.x += 0.2 * Math.sin(yaw) + 0.094 * aside + 0.0032 * settle * Math.sin(phase * 0.79)
        hand.z += 0.0035 * settle * Math.cos(phase - 0.43)
        hand.y += Math.max(-0.027, 0.113 * Math.sin(pitch)) - 0.032 * aside + 0.042 * lean
        const tucked = (1 - rise) * (1 - lean)
        if (style && !rest) {
          hand.y += style.fanLift + (0.007 - 0.089 * Math.max(0, Math.sin(pitch))) * tucked
          hand.x += (0.034 - 0.064 * Math.sin(yaw) - 0.035 * aside) * tucked - style.fanIn
          hand.z += 0.18 * style.fanLift - (restDepth && restDepth > 0.3 ? 0.093 : 0.056) * tucked
        }
        hand.y += 0.22 * lift
        hand.z += 0.266 * forward - 0.051 * (1 - Math.cos(yaw)) + 0.09 * lift
        if (stretch && !rest) {
          // Carry the packet with the left shoulder during the reach.
          const a = step(0.22, 0.82, stretch.length()) * stretchWeight
          hand.x += (shoulder.x - p.shoulder) * 0.68 * a
          hand.y += (shoulder.y - 0.94) * 0.74 * a
          hand.z += (shoulder.z + back) * 0.76 * a
        }
        if (rest && style) {
          arm.wrist.rotation.set(0.264, -0.26, -0.05)
          arm.fingers.rotation.x = 0.024 + 0.012 * Math.sin(t * 2.35 + j)
        } else {
          arm.wrist.rotation.set(-0.53, -side * 0.56, -0.72)
          arm.fingers.rotation.x = 0.48 + Math.sin(t * 2.35 + j) * 0.023
        }
        // Keep the fan elbow in the bench frame while the torso hinges
        // over it. A rotating chest pole can flip past the raised wrist.
        const trainHand = restDepth !== undefined && !rest
        if (trainHand && style) {
          // Carry the fan clear of the cups on the near bench and let
          // the cuff stay at the edge when the player looks down.
          if (restDepth < 0.3) {
            hand.y -= 0.038 * tucked
            hand.x += (0.023 - 0.062 * Math.sin(yaw) - 0.018 * aside) * tucked
            hand.z -= 0.022 * tucked
          } else {
            hand.x -= (0.008 + 0.066 * Math.sin(yaw)) * tucked
            hand.y -= (0.012 + 0.67 * style.fanLift) * tucked
            hand.z += 0.008 * tucked
          }
          const settleToTable = restDepth < 0.3 ? step(0, -0.5, pitch) * tucked : 0
          hand.y = Math.max(0.833, hand.y) - 0.016 * settleToTable
        } else if (trainHand) {
          // On alternate diagonals the elbow is outside the edge. Rest
          // the cuff on the lip instead, then lift clear with the torso.
          const cuffRest = restDepth < 0.3 ? (1 - rise) * (1 - lean) : 0
          hand.y = Math.max(0.858 - 0.03 * cuffRest, hand.y - 0.055 * cuffRest)
          // Don't swing across the neighbouring tea until the knuckles
          // have cleared its rim. Reverse that order when sitting down.
          if (restDepth < 0.3) {
            const clear = step(0.878, 1.098, hand.y)
            hand.x += (0.186 - 0.142 * Math.sin(yaw) - 0.06 * aside) * (1 - clear)
          }
          hand.z = Math.max(shoulder.z + 0.211, hand.z + 0.035 * cuffRest)
        }
        const planted = trainHand
          ? armElbow(shoulder, hand, 1, benchFrame, fan.position, 0, 0, true, 0,
            hair ? { tuck: tucked } : undefined)
          : undefined
        const elbow = connect(arm, shoulder, hand, side, rest ? undefined : fan.position, planted, rest ? 0 : tucked)
        if (!rest) {
          const forearm = hand.clone().sub(elbow).normalize()
          const aim = fan.position.clone().normalize()
          const bend = aim.angleTo(forearm)
          if (bend > 0.86) {
            const rotation = new Quaternion().setFromUnitVectors(aim, forearm)
            const align = new Quaternion().slerp(rotation, step(0.86, 1.22, bend) * (1 - 0.86 / bend))
            fan.position.applyQuaternion(align)
            fan.quaternion.premultiply(align)
          }
        }
      } else {
        if (restDepth && !rest) {
          hand.x = -0.335 + (sweep * 0.18 + 0.026) * move
          hand.z += (restDepth - 0.218) * (1 - move)
        }
        if (style && !rest) {
          hand.x += ((restDepth ? 0.335 : 0.302) - 0.246) * (1 - move)
          hand.z += (mioPalmDepth(restDepth) - (restDepth ?? 0.218)) * (1 - move)
        }
        if (rest && style) arm.wrist.rotation.set(0.325, Math.PI + 0.26, 0.05)
        else arm.wrist.rotation.set(move * 0.18, Math.PI + (restDepth ? 0.23 - 0.04 * move : 0.19), 0)
        arm.wrist.scale.setScalar(1)
        if (!rest) hand.y = 0.758 + move * 0.12
        if (articulated) right.bend()
        articulated = false
        connect(arm, shoulder, cuff(), side, undefined, undefined, rest ? 0 : 1 - step(0, 0.76, move))
      }
    }
    breathing = breath
    drape()
    fan.visible = !rest
    arms[1].wrist.visible = rest
    holdingWrist.position.copy(arms[1].wrist.position)
    if (rest) arms[1].fitSleeve(arms[1].lower)
    else packet.fitSleeve(arms[1].lower)
    grip.copy(fan.position).add(holdingWrist.position)
    hair?.pose(t, Math.max(reach, aside, drink, smoking, rise), arms)
  }
  // Applied after the normal pose so the shoulders and the cards in the
  // observer's own hand keep their resting position. +Z is face forward.
  function watchCard(world: Vector3, weight: number) {
    if (weight <= 0) return
    const target = chest.worldToLocal(world.clone())
    const aim = (d: Vector3, share: number) => {
      const yaw = clamp(Math.atan2(d.x, d.z), -1.32, 1.32)
      const pitch = Math.atan2(-d.y, Math.hypot(d.x, d.z))
      return new Quaternion().setFromEuler(new Euler(pitch * share, yaw * share, 0, 'YXZ'))
    }
    const pivot = new Vector3(0, p.height, 0.025)
    neck.quaternion.slerp(aim(target.clone().sub(pivot), 0.31), weight)
    // The neck turn also moves the eye line. Recompute it before aiming
    // the head so neighbours at the same bench look at the raised card.
    pivot.copy(head.position).applyQuaternion(neck.quaternion).add(neck.position)
    const facing = aim(target.sub(pivot), 1)
    head.quaternion.slerp(neck.quaternion.clone().invert().multiply(facing), weight)
    throat(0.984, neck)
    hair?.follow()
    const gaze = eyes.getObjectByName('Gaze')
    gaze?.position.multiplyScalar(1 - weight)
    if (hair && gaze instanceof Mesh && gaze.morphTargetInfluences) gaze.morphTargetInfluences[0] = gaze.position.x
  }
  // Both palm pads meet in the same vertical plane. The open left hand
  // points along +Z, while the articulated right hand points along -Z.
  function applaud(amount: number, spread: number, time: number, phase: number) {
    react({ ...neutralFace, smile: 0.47 + 0.48 * amount, tilt: 0.34 * amount })
    const nod = amount * Math.sin(phase * 2)
    const glance = {
      yaw: 9 * Math.sin(phase * 0.41) * amount,
      pitch: -6 + 3.2 * nod,
      roll: 2 * Math.cos(phase * 0.59) * amount,
    }
    pose(glance, glance, 0, time, 0, true)
    const height = p.height - (hair ? 0.16 : 0.236) + (hair ? 0.024 : 0.017) * nod
    const sideways = hair ? -0.051 + 0.03 * Math.cos(phase * 0.43) : 0.023 * Math.sin(phase * 0.57)
    for (const [j, arm] of arms.entries()) {
      const side = leftRight[j]
      const hand = arm.wrist
      const gap = spread * (hair ? 0.152 : 0.163)
      const target = new Vector3(
        sideways + side * (gap + (j ? 0.027 : 0.001)),
        height - 0.028 * spread * spread + 0.009 * side * spread,
        0.325 - spread * 0.068
      )
      const palm = new Quaternion().setFromEuler(new Euler(-1.04 + 0.12 * spread, j ? 0 : Math.PI, -Math.PI / 2))
      hand.position.lerp(target, amount)
      hand.quaternion.slerp(palm, amount)
      if (j) arm.fingers.rotation.x *= 1 - amount
      const shoulder = new Vector3(side * p.shoulder, 0.94, 0).applyQuaternion(chest.quaternion).add(chest.position)
      connect(arm, shoulder, j ? hand.position : cuff(), side)
      if (j) arm.fitSleeve(arm.lower)
    }
    drape()
    hair?.follow()
  }
  function lobby(t: number) {
    if (!hair) return pose(neutral, neutral, 0, t, 0, true)
    const { head, gaze, smile } = mioGreeting(t)
    react({ ...neutralFace, smile })
    pose(head, gaze, head.yaw, t, 0, true)
  }
  pose(neutral, neutral, 0, 0)
  return {
    lobby,
    root,
    chest,
    head,
    eyes,
    fan,
    pose,
    react,
    watchCard,
    play,
    applaud,
    grip,
    height: p.height,
    shoulder: p.shoulder,
  }
}

// Left hand viewed from the player's eyes. The palm and fingers run behind
// the packet, while the two thumb joints pinch the front of the bottom edge.
// Positions here are in card widths, relative to the centre of the pinch.
export function cardGrip(id: ModelId, lite = false) {
  return firstGrip(people[MODELS.indexOf(id)], lite)
}

export function restingRightArm(id: ModelId, lite: boolean, distance = 0.9, restDepth?: number) {
  const person = people[MODELS.indexOf(id)]
  const width = person.shoulder
  const mio = id === 'M07'
  const root = group('Right arm at table')
  const { wrist, fingers, bend, fitSleeve } = playingHand(person, lite)
  const sleeve = forearm(id, -1, lite)
  root.add(wrist, sleeve)
  const shadow = contactShadow(lite)
  if (person.handScale) {
    shadow.scale.set(person.handScale * person.handBreadth, 1, person.handScale)
    shadow.material.transparent = true
    shadow.material.depthWrite = false
    shadow.material.side = FrontSide
  }
  root.add(shadow)
  const home = new Vector3(),
    elbow = new Vector3(),
    reachOffset = new Vector3()
  const relaxed = new Quaternion().setFromAxisAngle(up, restDepth ? 0.23 : 0.34)
  let active = false
  function pose(motion?: WristPose, lean = 0, toast?: ToastPose) {
    if (!motion && !active) return
    active = !!motion
    const glass = mio ? mioGlassReach(motion) : undefined
    const a = glass ?? motion?.reach ?? 0
    wrist.position.copy(home)
    wrist.quaternion.copy(relaxed)
    wrist.scale.setScalar(1)
    const shoulder = localShoulder(width, distance, lean, toast)
    const free = motion?.gesture === 'like' || motion?.gesture === 'middle'
    let guided: Vector3 | undefined
    if (motion) {
      const inv = root.quaternion.clone().invert()
      const target = motion.position.clone().applyQuaternion(inv)
      const facing = inv.multiply(motion.rotation)
      if (free) guided = guideHand(wrist, shoulder, initial, motion, target, facing, true, id === 'M07')
      else {
        wrist.position.lerp(target, a)
        wrist.position.y += Math.sin(a * Math.PI) * (glass === undefined ? 0.084 : 0.055)
        wrist.quaternion.slerp(facing, a)
      }
      wrist.scale.setScalar(1 + (motion.scale - 1) * a)
    }
    bend(motion)
    if (mio) shadow.material.opacity = 0.26 * (1 - step(0, 0.06, a))
    shadow.visible = a < (mio ? 0.06 : 0.01)
    const style = mio ? { tuck: 1 - step(0, 0.78, a) } : undefined
    if (motion?.curl) cardWrist(wrist, shoulder, initial, motion.curl, style)
    const cuff = localCuff(mio, a)
      .multiplyScalar(wrist.scale.x)
      .applyQuaternion(wrist.quaternion)
      .add(wrist.position)
    reachOffset.set(0, 0, 0)
    if (motion?.gripRadius || motion?.curl) {
      reachOffset.copy(shoulderTravel(shoulder, cuff))
      shoulder.add(reachOffset)
    }
    // Match the shoulder used by seatedBody, including the lean on pickup.
    // First person looks down -Z, so turn into the same frame as the actor.
    elbow.copy(guided ?? armElbow(shoulder, cuff, -1, initial, free || !motion ? undefined : handAxis(wrist), 0, 0, false, 0, style))
    segment(sleeve, elbow, cuff)
    sleeve.scale.x = sleeve.scale.z = 0.82 * wrist.scale.x
    fitSleeve(sleeve)
  }
  function rest(aspect: number) {
    if (mio) home.set(0.246, 0.758, distance - mioPalmDepth(restDepth))
    else if (restDepth) home.set(0.335, 0.758, distance - restDepth)
    else home.set(clamp(aspect * 0.433, 0.293, 0.342), 0.758, 0.544)
    shadow.position.copy(home).add(new Vector3(0.004, 0.00055, 0))
    shadow.quaternion.copy(relaxed)
    active = true
    pose()
  }
  return { root, rest, pose, wrist, fingers, elbow, reachOffset, sleeve, fitSleeve }
}

// The local body uses the same outfit and seated legs as the full actor.
// In bench coordinates +Z points towards the back of the bench.
export function seatedBody(id: ModelId, lite: boolean, distance: number, restDepth = 0) {
  const m = rigIndex(id),
    p = people[MODELS.indexOf(id)]
  const root = group('First person')
  const body = group('Seated body', root)
  const chest = torso(m, p, lite)
  const tailor = suit(chest, p.shoulder)
  const legs = lower(m, p, lite, restDepth)
  const pelvis = group('Pelvis', body)
  const waistcoat = raisedWaist(p, lite, m)
  pelvis.add(waistcoat)
  waistcoat.visible = false
  body.rotation.y = Math.PI
  body.position.z = distance + 0.146
  // The camera is set back from the shoulders. Keep both sets of shoes
  // in the same place when the view changes to the full character.
  if (restDepth) legs.mesh.position.z = 0.146
  body.add(legs.mesh, chest)
  const left = armParts(id, 1, lite)
  const right = sleeve(id, -1, true, lite)
  const relaxed = new Vector3(-0.292, 0.682, body.position.z - 0.036)
  left.wrist.position.set(-0.158, 0.623, body.position.z - 0.239)
  left.wrist.rotation.y = Math.PI - 0.32
  segment(left.lower, relaxed, left.wrist.position)
  root.add(left.upper, left.lower, left.wrist, right)
  chest.rotation.x = -0.19
  const slim = id === 'M07' ? { tuck: 0.78 } : undefined
  function leftElbow(wrist: Vector3, lean: number, toast?: ToastPose) {
    return armElbow(localShoulder(-p.shoulder, distance, lean, toast), wrist, 1, initial, undefined, 0, 0, false, 0, slim)
  }
  const incline = (toast?: ToastPose) => -0.19 + 0.38 * (toast?.stand ?? 0) + 0.69 * (toast?.contact ?? 0)
  function reach(lean: number, offset: Vector3, toast?: ToastPose) {
    const turn = new Quaternion().setFromEuler(new Euler(incline(toast), 0, 0.245 * lean))
    const to = offset.clone().applyQuaternion(initial)
    // Slide along the bench before leaning sideways. A full roll about
    // the opposite shoulder would lift the player's left elbow into the fan.
    const slope = new Vector3(0.28 * to.x, 0.43 + to.y, to.z).normalize()
    const hinge = new Quaternion().setFromUnitVectors(up, slope)
    const rise = Math.max(toast?.stand ?? 0, toast?.toastRise ?? 0)
    if (rise) {
      // On the far window seat the right shoulder crosses the centre
      // line of the body. Turn about the spine first, then pitch towards
      // the hand. This keeps both shoulders level and the hips in place.
      const d = new Vector3(-p.shoulder, 0.38, 0).applyQuaternion(turn).add(to)
      const yaw = 1.5 * Math.tanh(2.6 * to.x)
      const pitch = Math.atan2(d.z * Math.cos(yaw) + d.x * Math.sin(yaw), d.y)
      const pose = new Quaternion().setFromEuler(new Euler(pitch, yaw, 0.245 * lean, 'YXZ'))
      hinge.slerp(pose.multiply(turn.clone().invert()), step(0, 0.42, rise))
    }
    const span = new Vector3(2 * p.shoulder, 0, 0).applyQuaternion(turn)
    const across = span.clone().applyQuaternion(hinge).sub(span).applyQuaternion(initial)
    return { to, hinge, across }
  }
  function fanArm(wrist: Vector3, palm: Vector3, lean: number, toast?: ToastPose, offset?: Vector3) {
    const shoulder = localShoulder(-p.shoulder, distance, lean, toast)
    if (offset?.lengthSq()) shoulder.add(offset).add(reach(lean, offset, toast).across)
    // Keep the pinch point on the card. Let the cuff slide across the
    // heel of the hand as the camera tilts, keeping the wrist in range.
    const tip = wrist.clone().add(palm)
    const cuff = wrist.clone()
    const aim = palm.clone().normalize()
    let elbow = armElbow(shoulder, cuff, 1, initial, aim, 0, 0, restDepth > 0.3, 0, slim)
    const arm = cuff.clone().sub(elbow).normalize()
    const angle = aim.angleTo(arm)
    if (angle > 0.92) {
      const swivel = new Quaternion().setFromUnitVectors(aim, arm)
      const excess = Math.min(0.61, angle - 0.92) * step(0.92, 1.15, angle)
      aim.applyQuaternion(new Quaternion().slerp(swivel, excess / angle))
      cuff.copy(tip).addScaledVector(aim, -palm.length())
      elbow = armElbow(shoulder, cuff, 1, initial, aim, 0, 0, restDepth > 0.3, 0, slim)
    }
    return { elbow, cuff }
  }
  function pose(
    breath: number,
    l: Vector3 | undefined,
    r: Vector3,
    lean = 0,
    toast?: ToastPose,
    reachOffset?: Vector3
  ) {
    const rise = Math.max(toast?.stand ?? 0, toast?.toastRise ?? 0)
    chest.position.set(0.106 * lean, breath + 0.028 - 0.124 * lean, 0.123 - lean * 0.052)
    if (restDepth) chest.position.z += 0.092
    chest.rotation.set(-0.19, 0, 0.245 * lean)
    if (rise && toast) {
      // Move the same shoulder point as the first-person arm solver,
      // bending the spine to keep the hem over the lifted hips.
      const shoulder = new Vector3(0, 0.94, 0)
      chest.position.add(shoulder.clone().applyQuaternion(chest.quaternion))
      chest.rotation.x = incline(toast)
      chest.position.sub(shoulder.applyQuaternion(chest.quaternion))
      chest.position.y += shoulderLift(toast)
      chest.position.z += shoulderAdvance(toast)
    }
    const shoulder = localShoulder(p.shoulder, distance, lean, toast)
    const other = localShoulder(-p.shoulder, distance, lean, toast)
    if (reachOffset?.lengthSq()) {
      // Reconstruct the visible jacket around the same shoulder used by
      // first-person IK. The camera faces -Z, the jacket faces +Z.
      const { to, hinge, across } = reach(lean, reachOffset, toast)
      const rightPoint = new Vector3(-p.shoulder, 0.94, 0).applyQuaternion(chest.quaternion)
      chest.position.add(to).add(rightPoint).sub(rightPoint.applyQuaternion(hinge))
      chest.quaternion.premultiply(hinge)
      shoulder.add(reachOffset)
      other.add(reachOffset).add(across)
    }
    pelvis.position.set(0, 0.19 * rise, 0.009 * rise)
    legs.rise(pelvis.position, restDepth ? root.rotation.y : 0)
    pelvis.position.add(legs.mesh.position)
    waistcoat.visible = rise > 0
    if (rise) {
      const torso = new Vector3(0, 0.59, 0).applyQuaternion(chest.quaternion).add(chest.position).sub(pelvis.position)
      segment(waistcoat, new Vector3(0, 0.5, 0), torso)
    }
    shoulder.y += breath
    segment(right, shoulder, r)
    other.y += breath
    left.lower.visible = left.wrist.visible = !l
    segment(left.upper, other, l ?? relaxed)
    const frame = initial.clone().multiply(chest.quaternion)
    tailor(chest.quaternion, armhole(left.upper, frame, 1), armhole(right, frame, -1), breath)
    if (!l) {
      bendLimb(left.upper, left.lower)
      left.fitSleeve(left.lower)
    }
  }
  return { root, pose, leftElbow, fanArm, leftUpper: left.upper, rightUpper: right }
}
