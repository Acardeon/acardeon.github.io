import { FOOD_SPEED, foodKeyframes } from '../../../../shared/food.js'
import {
  AdditiveBlending,
  Color,
  CylinderGeometry,
  DataTexture,
  DoubleSide,
  Euler,
  Group,
  LatheGeometry,
  LinearFilter,
  Mesh,
  MeshBasicMaterial,
  MeshPhongMaterial,
  Quaternion,
  Sprite,
  SpriteMaterial,
  Vector2,
  Vector3,
  type Object3D,
  type PerspectiveCamera,
} from 'three'
import { GESTURE_MS, PUFFS_PER_CIGARETTE, TEA_SIPS, TEA_IMPACT, TEA_SWALLOW, type SeatGesture } from '../../../../shared/game.js'
import { shotFrame, shotGlass } from './drinks.js'
import { teaGlass } from './tea.js'
import { Blocks, clamp, rad } from './mesh.js'
import { step, type WristPose } from './throw.js'

const up = new Vector3(0, 1, 0)
// Index and middle fingers straddle the tube along the wrist's X axis.
// The mouth end sits just past the pads, with the palm facing the chin.
const filterGrip = new Vector3(-0.049, 0.0426, -0.104)
const trayFilter = new Vector3(-0.043, 0.043, -0.125)
const acrossFingers = new Quaternion().setFromAxisAngle(up, -Math.PI / 2)
const neckGrip = new Vector3(-0.054, 0.16, -0.053)
const halfTurn = new Quaternion().setFromAxisAngle(up, Math.PI)
const bottleGrip = new Quaternion().setFromAxisAngle(up, Math.PI + 0.87)
const ease = (t: number, a: number, b: number, c: number, d: number) => step(a, b, t) - step(c, d, t)
const rotate = (pitch: number, yaw: number, roll = 0) =>
  new Quaternion().setFromEuler(new Euler(pitch, yaw, roll, 'YXZ'))

// Approach the filter from above with the knuckles high. Express the
// grip in cigarette space so the hand can roll over as it leaves the rim.
const trayGrip = rotate(0, 0, -0.31).multiply(acrossFingers)
const puffGrip = rotate(0, 0, 0.34).multiply(acrossFingers)

// Sample absolute time so a delayed packet, a newly opened 3D view and a
// returning spectator all enter the same phase without replaying the action.
export function actionFrame(event: SeatGesture | undefined, now: number, enabled: boolean, train = false) {
  const shot = train ? shotFrame(event, now, enabled) : undefined
  const food = event?.food
  const start = food ? food.startAt : event?.started
  const end = food?.endAt ?? event?.vodka?.endAt
  const duration = end !== undefined && start !== undefined ? end - start : event && GESTURE_MS[event.kind]
  const pending = food && (start === undefined || now < start)
  const t = pending || start === undefined || !duration || event?.cancelled ? 1 : clamp((now - start) / duration, 0, 1)
  let bite = 0, chew = 0
  if (enabled && food?.startAt !== undefined && t < 1) {
    const elapsed = (now - food.startAt) * FOOD_SPEED
    for (const at of foodKeyframes(food).bites) {
      const dt = elapsed - at
      bite += ease(dt, -375, -74, -12, 118)
      chew += ease(dt, 75, 235, 855, 1280) * (0.5 - 0.5 * Math.cos(dt * 0.015))
    }
  }
  // Both drinks use the same timed room event. The room determines the prop.
  const action = enabled && t < 1 ? event?.kind : undefined
  const kind = train && action === 'beer' ? 'tea' : action
  const tea = kind === 'tea'
  const sips = event?.teaSips ?? 0
  // The packet already counts the current sip. Remove it gradually while
  // the glass is at the lips, even if a spectator joins during the gesture.
  const remaining = tea && sips ? 1 - step(TEA_SWALLOW - 0.075, TEA_SWALLOW + 0.075, t) : 0
  const fill = 1 - (sips - remaining) / TEA_SIPS
  const slam = tea && sips === TEA_SIPS
  const anger = slam ? ease(t, 0.59, 0.748, 0.895, 1) : 0
  const hit = slam ? Math.max(0, t - TEA_IMPACT) * GESTURE_MS.beer / 1000 : 0
  const jolt = Math.sin(hit * 51) * Math.exp(-hit * 16)
  const beer = kind === 'beer'
  const puff = event?.kind === 'smoke' && !event.cancelled
  const used = (event?.puffs ?? 0) - (puff ? 1 - step(0.39, 0.625, t) : 0)
  return {
    kind,
    bite,
    chew,
    shot,
    t,
    used,
    fill,
    slam,
    anger,
    jolt,
    show: shot ? Math.max(shot.rise, shot.reach) : kind === 'like' ? ease(t, 0, .172, .75, 1)
      : kind === 'middle' ? ease(t, 0, .21, .709, 1) : kind ? ease(t, 0, .19, .83, 1) : 0,
    lean: beer ? ease(t, 0, 0.18, 0.23, 0.405) : 0,
    drink: shot ? shot.lips : tea ? ease(t, 0.21, 0.39, 0.668, 0.837) : beer ? ease(t, 0.252, 0.403, 0.68, 0.794) : 0,
    sip: shot ? 1.08 * shot.tilt : tea ? 0.41 * ease(t, 0.408, 0.514, 0.603, 0.718) : beer ? ease(t, 0.435, 0.54, 0.625, 0.735) : 0,
    toss: beer ? ease(t, 0.717, 0.807, 0.843, 1) : 0,
    smokeLift: kind === 'smoke' ? ease(t, 0.182, 0.371, 0.668, 0.839) : 0,
    drag: kind === 'smoke' ? ease(t, 0.371, 0.431, 0.594, 0.668) : 0,
  }
}
type Frame = ReturnType<typeof actionFrame>

// Looking down brings the head forward. Fade out the backward movement
// of a puff so the hand holding the fan stays ahead of the chest.
export function eyeAdvance(pitch: number, frame: Frame) {
  const forward = 0.134 * clamp((-pitch - 28) / 37, 0, 1)
  const puff = 0.058 * frame.smokeLift * step(-42, -22, pitch)
  return forward + 0.074 * frame.lean - puff
}

type Direction = Pick<SeatGesture, 'yaw' | 'pitch'>
// The player can look around throughout the gesture. Use the neck's
// range of motion for the avatar, without restricting the view camera.
export function gestureLook(head: Direction & { roll: number }, f: Frame) {
  if (f.shot) {
    const { rise, lips, tilt, contact, toastRise } = f.shot
    const free = 1 - Math.max(rise, lips, toastRise)
    return {
      yaw: head.yaw * free,
      pitch: head.pitch * free - rise * 27 + 22 * tilt - 14 * (toastRise - contact),
      roll: head.roll * free,
    }
  }
  if (f.kind === 'herring' || f.kind === 'sausage') {
    return {
      yaw: head.yaw * (1 - 0.92 * f.show),
      pitch: head.pitch * (1 - f.show) - 13 * f.show + 8 * f.bite + 1.8 * f.chew,
      roll: head.roll * (1 - f.show) + 2.4 * f.bite,
    }
  }
  if (f.kind === 'like' || f.kind === 'middle') {
    // Commit the eyes and chin first, accent the beat, then settle back.
    const yes = f.kind === 'like'
    const beat = ease(f.t, .055, .153, .153, .31)
    const settle = ease(f.t, .183, .29, .29, .49)
    return {
      yaw: head.yaw + (yes ? 1.7 : -3.4) * beat,
      pitch: head.pitch + (yes ? -6.2 : 5.3) * beat + (yes ? 2 : -1.5) * settle,
      roll: head.roll + (yes ? 2.8 : -3.9) * f.show,
    }
  }
  if (f.kind === 'tea') {
    // Look over the rim when sipping. The spectator sees the neck follow
    // only part of a free camera turn while the cup touches the lips.
    return {
      yaw: head.yaw * (1 - 0.91 * f.drink) * (1 - f.anger) + 23 * f.anger,
      pitch: (head.pitch * (1 - f.drink) + 17 * f.sip) * (1 - f.anger) - 25 * f.anger - 7 * f.jolt,
      roll: head.roll * (1 - f.drink),
    }
  }
  if (f.kind !== 'beer' && f.kind !== 'smoke') return head
  return {
    yaw: clamp(head.yaw * (1 - 0.65 * f.lean - 0.4 * f.toss) + 49 * f.lean + 36 * f.toss, -105, 105),
    pitch: clamp(head.pitch - 32 * f.lean + 19 * f.sip + 5 * f.smokeLift, -65, 60),
    roll: head.roll + 5 * f.lean,
  }
}

export function raisedHand(view: Direction, t: number, kind: 'like' | 'middle'): WristPose {
  const middle = kind === 'middle'
  // Lift, close the hand, accent the sign and relax. The return is longer
  // than the lift and the fingers start opening before touching the table.
  const reach = middle ? ease(t, 0, .245, .68, 1) : ease(t, 0, .196, .739, 1)
  const grip = middle ? ease(t, .032, .226, .736, .943) : ease(t, .027, .172, .784, .954)
  const accent = middle ? ease(t, .145, .27, .27, .412) : ease(t, .123, .211, .211, .337)
  const settle = ease(t, .292, .397, .412, .545)
  const breathe = Math.sin(3.2 * Math.PI * t)
  const yaw = -1.02 * Math.atan(view.yaw * rad)
  const pitch = clamp((view.pitch - 8.5) * rad, -1.24, .57)
  const forward = .363 + .047 * Math.cos(pitch)
  const position = new Vector3(middle ? -.114 : -.093, 1.114 + .153 * Math.sin(pitch), forward)
    .applyAxisAngle(up, yaw)
  position.z = (middle ? .447 : .473) - .068 * Math.sin(yaw) ** 2 + (middle ? .035 : .022) * accent - .012 * settle
  position.x += .009 * breathe - .013 * accent
  if (middle) position.y = 1.145 + .095 * Math.sin(pitch)
  position.y += .009 * breathe + .018 * accent - .008 * settle
  const lift = middle ? 1.481 + pitch * .067 + .06 * accent : .029 + pitch * .117 + .065 * accent
  const rotation = rotate(lift - .057 * settle, Math.PI + yaw + (middle ? .08 : .19))
  return { position, rotation, reach, scale: 1, curl: 0, opening: 0, gesture: kind, grip }
}

// A fixed anchor on the object determines the wrist, not a second, drifting animation.
function holding(
  position: Vector3,
  rotation: Quaternion,
  kind: 'smoke' | 'beer',
  reach: number,
  grip: number,
  lift = 1
): WristPose {
  const wrist = rotation.clone().multiply(kind === 'smoke' ? trayGrip.clone().slerp(puffGrip, lift) : bottleGrip)
  const socket = kind === 'smoke' ? trayFilter.clone().lerp(filterGrip, lift) : neckGrip.clone()
  return {
    position: position.clone().sub(socket.applyQuaternion(wrist)),
    rotation: wrist,
    scale: 1,
    reach,
    grip,
    gesture: kind,
    curl: 0,
    opening: 0,
  }
}

function vessel(parent: Group, profile: number[][], color: number, shine = 25) {
  const shape = new LatheGeometry(
    profile.map(([r, y]) => new Vector2(r, y)),
    16
  )
  const mesh = new Mesh(shape, new MeshPhongMaterial({ color, side: DoubleSide, shininess: shine, flatShading: true }))
  parent.add(mesh)
  return mesh
}
function tableThings(root: Group, tray: Vector3) {
  const stand = new Group()
  stand.position.copy(tray)
  root.add(stand)
  const metal = 0xb9c4c6
  vessel(
    stand,
    [
      [0, 0.001],
      [0.051, 0.001],
      [0.057, 0.006],
      [0.057, 0.021],
      [0.055, 0.024],
      [0.049, 0.024],
      [0.047, 0.021],
      [0.045, 0.009],
      [0, 0.009],
    ],
    metal,
    67
  )
  const ash = new Blocks()
  ash.box(0.006, 0.0095, 0.001, 0.025, 0.002, 0.013, 0x645d59)
  for (let i = 0; i < 14; i++) {
    const a = 2.4 * i,
      r = 0.008 + 0.0024 * i
    ash.box(Math.sin(a) * r, 0.01, Math.cos(a) * r, 0.006, 0.003, 0.006, i % 3 ? 0x595151 : 0x938a7b)
  }
  for (const s of [-1, 1]) ash.box(s * 0.052, 0.024, 0, 0.011, 0.002, 0.014, 0x72787e)
  stand.add(ash.mesh('Ash'))
  const pack = new Blocks()
  const cream = 0xffeed0,
    red = 0xb73329,
    gold = 0xeaba66
  pack.box(0, 0.014, 0, 0.062, 0.027, 0.093, cream)
  pack.box(0, 0.014, 0.026, 0.0625, 0.0274, 0.041, red)
  pack.box(0, 0.014, 0.021, 0.063, 0.028, 0.002, 0x732f27)
  pack.box(0, 0.028, 0.004, 0.062, 0.001, 0.003, gold)
  pack.box(0, 0.0285, -0.03, 0.049, 0.001, 0.002, 0x736855)
  pack.box(0, 0.0285, -0.035, 0.037, 0.001, 0.002, 0x998968)
  for (let i = -3; i <= 3; i++) pack.box(0.005 * i, 0.029, -0.006, 0.005, 0.0015, 0.029 - Math.abs(i) * 0.007, red)
  pack.box(0, 0.03, -0.004, 0.012, 0.001, 0.012, gold)
  const packet = pack.mesh('Cigarettes')
  packet.position.set(0.113, 0, -0.008)
  packet.rotation.y = Math.PI / 2 + 0.05
  stand.add(packet)
  const contact = new Mesh(
    new CylinderGeometry(0.06, 0.06, 0.00035, 18),
    new MeshBasicMaterial({ color: 0x101d29, transparent: true, opacity: 0.42 })
  )
  contact.position.y = 0.0006
  stand.add(contact)
  return stand
}
function glass() {
  const bottle = new Group()
  bottle.name = 'Amber bottle'
  vessel(
    bottle,
    [
      [0.008, -0.021],
      [0.008, 0],
      [0.014, 0],
      [0.015, -0.007],
      [0.012, -0.011],
      [0.014, -0.055],
      [0.018, -0.077],
      [0.03, -0.097],
      [0.033, -0.11],
      [0.033, -0.224],
      [0.03, -0.232],
      [0, -0.232],
    ],
    0x663219,
    70
  )
  vessel(
    bottle,
    [
      [0.014, -0.023],
      [0.017, -0.057],
    ],
    0xe3aa48
  )
  vessel(
    bottle,
    [
      [0.0336, -0.119],
      [0.0336, -0.201],
    ],
    0xf8db94
  )
  vessel(
    bottle,
    [
      [0.0339, -0.124],
      [0.0339, -0.196],
    ],
    0x185442
  )
  vessel(
    bottle,
    [
      [0.0342, -0.137],
      [0.0342, -0.182],
    ],
    0xffe6b2
  )
  const seal = new Blocks()
  for (const z of [-0.034, 0.034]) {
    for (let i = -3; i <= 3; i++) seal.box(0.004 * i, -0.16, z, 0.004, 0.035 - 0.008 * Math.abs(i), 0.003, 0xa63321)
    seal.box(0, -0.16, z, 0.005, 0.017, 0.004, 0xf5c873)
  }
  bottle.add(seal.mesh('Brewery seal'))
  return bottle
}

// A softly feathered alpha mask, shared by every wisp at a seat.
function mist() {
  const data = new Uint8Array(32 * 32 * 4)
  for (let y = 0; y < 32; y++)
    for (let x = 0; x < 32; x++) {
      const d = Math.hypot(x - 15.5, y - 15.5) / 16
      data.set([255, 255, 255, Math.round(255 * Math.max(0, 1 - d * d) ** 3)], (32 * y + x) * 4)
    }
  const map = new DataTexture(data, 32, 32)
  map.magFilter = map.minFilter = LinearFilter
  map.needsUpdate = true
  return map
}
function filterBlocks() {
  const filter = new Blocks()
  filter.box(0, 0, 0.011, 0.009, 0.009, 0.022, 0xdd9553)
  filter.box(0, 0, 0.02, 0.0093, 0.0093, 0.0018, 0xffdb94)
  return filter
}

function trayButts(root: Group, stand: Group) {
  const stub = filterBlocks()
  stub.box(0, 0, 0.024, 0.009, 0.009, 0.004, 0xfff0ce)
  stub.box(0, 0, 0.027, 0.0093, 0.0093, 0.002, 0x613a28)
  stub.box(0, 0, 0.029, 0.0095, 0.009, 0.002, 0x312c29)
  stub.box(0.001, 0.001, 0.031, 0.007, 0.008, 0.003, 0xb6aca1)
  const model = stub.mesh('Cigarette butt')
  // Filter ends in the bowl, in seat units. Reuse four slots even in long matches.
  return [
    [-0.024, 0.014, -0.011, 0.36],
    [0.006, 0.014, 0.019, 3.42],
    [0.02, 0.014, -0.017, -0.08],
    [0.015, 0.024, 0.004, -1.82],
  ].map(([x, y, z, angle]) => {
    const butt = model.clone()
    butt.position.set(x, y, z).applyQuaternion(stand.quaternion).add(stand.position)
    butt.rotation.y = stand.rotation.y + angle
    butt.visible = false
    root.add(butt)
    return butt
  })
}

function cigarette(root: Group, lite: boolean) {
  const stick = new Group()
  stick.name = 'Cigarette'
  root.add(stick)
  const filter = new Mesh(new CylinderGeometry(0.0045, 0.0045, 0.022, 12), new MeshPhongMaterial({ color: 0xdd9553 }))
  filter.name = 'Filter'
  filter.rotation.x = Math.PI / 2
  filter.position.z = 0.011
  const band = new Mesh(new CylinderGeometry(0.00459, 0.00459, 0.0016, 12), new MeshPhongMaterial({ color: 0xffdb94 }))
  band.position.y = 0.009
  filter.add(band)
  stick.add(filter)
  const tube = new Mesh(new CylinderGeometry(0.0045, 0.0045, 1, 9), new MeshPhongMaterial({ color: 0xfff9e1 }))
  tube.rotation.x = Math.PI / 2
  const ember = new Mesh(new CylinderGeometry(0.00465, 0.00465, 0.005, 9), new MeshBasicMaterial())
  ember.rotation.x = Math.PI / 2
  const map = mist()
  const glow = new Sprite(new SpriteMaterial({ map, color: 0xff3316, blending: AdditiveBlending, depthWrite: false }))
  stick.add(tube, ember, glow)
  const smoke = Array.from({ length: lite ? 10 : 17 }, () => {
    const wisp = new Sprite(new SpriteMaterial({ map, color: 0xe5e8e9, transparent: true, depthWrite: false }))
    root.add(wisp)
    return wisp
  })
  const dark = new Color(0x413839),
    hot = new Color(0xff2911)
  function burn(frame: Frame, seconds: number, visible: boolean) {
    const { used, drag } = frame
    // Even on the last puff the ember stays beyond the two finger pads.
    const length = 0.027 + 0.045 * (1 - used / PUFFS_PER_CIGARETTE)
    tube.scale.y = length
    tube.position.z = 0.022 + length * 0.5
    ember.position.z = 0.022 + length + 0.002
    ember.material.color.copy(dark).lerp(hot, drag)
    glow.visible = drag > 0
    glow.material.opacity = drag * 0.92
    glow.position.copy(ember.position)
    glow.scale.setScalar(0.024 + drag * 0.025)
    const source = ember.position.clone().applyQuaternion(stick.quaternion).add(stick.position)
    smoke.forEach((s, i) => {
      s.visible =
        visible && stick.visible && (frame.kind === 'smoke' || (i < 5 && used > 0 && used < PUFFS_PER_CIGARETTE))
      if (!s.visible) return
      const u = (seconds * 0.73 + i / (frame.kind === 'smoke' ? smoke.length : 5)) % 1
      const a = seconds * 3.1 - u * 5
      s.position.copy(source)
      s.position.x += u * (0.023 * Math.cos(a) - 0.036)
      s.position.y += u * (0.163 + drag * 0.052)
      s.position.z += u * (0.02 * Math.sin(a) + 0.045)
      const width = 0.011 + 0.082 * u
      s.scale.set(width, width * 1.52, 1)
      s.material.opacity = (0.28 + 0.17 * drag) * (1 - u) ** 1.35
    })
  }
  return { stick, burn }
}

export type Bench = { x: number; z: number; yaw: number; angle: number; train?: boolean }
export function trayPosition(point: Bench) {
  // Align to the straight table edge, including the two seats on a shared bench.
  const offset = point.x * Math.cos(point.angle) - point.z * Math.sin(point.angle)
  if (point.train) {
    // Leave room for the fingertips as the throwing hand settles flat.
    // Window seats also need a clear route back from the bottle.
    if (point.x > 0) return new Vector3(-0.3, 0.7577, offset > 0 ? 0.46 : 0.609)
    return new Vector3(-0.276, 0.7577, offset > 0 ? 0.454 : 0.598)
  }
  // Bring the corner ashtray inboard so the extended fingers clear
  // the jacket even when the shoulders turn to follow a neighbour.
  const lateral = offset > 0.2 ? 0.394 : offset < -0.2 ? -0.109 : 0.161
  const pos = new Vector3(lateral, 0.7577, offset > 0.2 ? 0.51 : 0.568).applyAxisAngle(up, point.angle)
  return pos.sub(new Vector3(point.x, 0, point.z)).applyAxisAngle(up, -point.yaw - Math.PI)
}
export function seatProps(point: Bench, lite: boolean) {
  const root = new Group()
  root.name = 'Table things'
  root.position.set(point.x, 0, point.z)
  root.rotation.y = point.yaw + Math.PI
  const tray = trayPosition(point)
  const stand = tableThings(root, tray)
  stand.scale.setScalar(0.82)
  stand.rotation.y = point.train ? 0.09 : point.angle - point.yaw
  const butts = trayButts(root, stand)
  const { stick, burn } = cigarette(root, lite)
  const bottle = point.train ? null : glass()
  if (bottle) root.add(bottle)
  const tea = point.train ? teaGlass(lite) : null
  // Stagger the pairs along each bench. The near glass must also clear
  // the neighbour's line of sight and the rotated card piles across the table.
  const shot = point.train
    ? shotGlass(root, tray.z < .5 ? new Vector3(-.33, .8398, .557) : new Vector3(-.207, .8398, .467), lite)
    : null
  const cupHome = new Vector3(-0.477, 0.8967, tray.z < 0.5 ? 0.466 : 0.603)
  if (tea) {
    tea.pose(cupHome, 1)
    root.add(tea.cup, tea.shadow)
  }
  const vapor = tea ? mist() : null
  const steam = tea
    ? Array.from({ length: lite ? 3 : 6 }, () => {
        const wisp = new Sprite(
          new SpriteMaterial({ map: vapor, color: 0xfff0d7, transparent: true, depthWrite: false })
        )
        root.add(wisp)
        return wisp
      })
    : []
  // Lay the filter towards the player, including the longer reach in the train.
  const trayYaw = point.train ? -1.32 : Math.sin(stand.rotation.y) > 0.2 ? -0.82 : stand.rotation.y
  const home = new Vector3(0.009, 0.039, -0.072).applyAxisAngle(up, trayYaw).add(tray)
  const rest = rotate(0.37, trayYaw - 0.32, -0.74)
  function pose(
    event: SeatGesture | undefined,
    frame: Frame,
    time: number,
    animated: boolean,
    head?: Object3D,
    view?: Direction,
    camera?: PerspectiveCamera
  ) {
    const { t, kind, lean, sip } = frame
    stick.position.copy(home)
    stick.quaternion.copy(rest)
    if (bottle) bottle.visible = false
    if (tea && kind !== 'tea') tea.pose(cupHome, 1, frame.fill)
    let wrist: WristPose | undefined
    const lips = () => {
      if (!head) return new Vector3(0, 1.123, 0.111)
      const mouth = head.getObjectByName('Lips')
      return root.worldToLocal(
        mouth ? mouth.getWorldPosition(new Vector3()) : head.localToWorld(new Vector3(0, -0.066, 0.101))
      )
    }
    const relative = (part: Object3D) =>
      root.getWorldQuaternion(new Quaternion()).invert().multiply(part.getWorldQuaternion(new Quaternion()))
    if (shot) wrist = shot.pose(event, frame.shot, lips, camera)
    if (kind === 'smoke') {
      const lift = frame.smokeLift
      const arc = Math.sin(lift * Math.PI)
      const target = lips()
      let direction = rotate(0.02, 0.31)
      if (camera) {
        // Keep the filter just inside the bottom of the view as the camera breathes.
        const depth = 0.15
        const height = depth * Math.tan(camera.fov * rad * 0.5)
        target.set(Math.min(0.038, height * camera.aspect * 0.39), -height * 0.8, -depth)
        root.worldToLocal(camera.localToWorld(target))
        // At the limits of free look the camera can be behind a shoulder.
        // Leave the cigarette in front of the chest instead of pulling it through.
        target.z = Math.max(0.102, target.z)
        // The camera looks along -Z, the seated character along +Z.
        const angle = new Euler().setFromQuaternion(relative(camera).multiply(halfTurn), 'YXZ')
        direction = rotate(clamp(angle.x, -0.68, 0.85), clamp(angle.y, -0.95, 0.95), angle.z).multiply(
          rotate(-0.15, Math.min(0.86, camera.aspect * 1.15))
        )
      } else if (head) {
        direction.premultiply(relative(head))
      }
      // Keep the hand on the outside of the filter when looking over
      // either shoulder. Rotate the whole grip, preserving lip contact.
      const tilt = new Euler().setFromQuaternion(direction, 'YXZ')
      direction = rotate(
        clamp(tilt.x + (camera ? 0.11 : 0), -0.42, 0.6),
        camera ? clamp(tilt.y, -0.74, 0.23) : clamp(tilt.y, -0.16, 0.97),
        camera ? 0.56 : 0.19 + 0.35 * step(0, 0.9, tilt.y)
      )
      stick.position.lerp(target, lift)
      stick.position.x -= 0.081 * arc
      stick.position.z += (point.train ? 0.084 : camera ? 0.102 : 0.146) * arc
      stick.position.y += (camera ? 0.022 : 0.084) * arc
      stick.quaternion.slerp(direction, lift)
      wrist = holding(
        stick.position,
        stick.quaternion,
        kind,
        ease(t, 0, 0.163, 0.859, 1),
        ease(t, 0.045, 0.18, 0.852, 0.98),
        lift
      )
      // Clear the rim with the open hand before closing the fingertips.
      // Reach also weights the wrist in the arm rig, so the detour is
      // zero both at rest and at the instant of contact with the filter.
      const clear = 1 - wrist.reach
      wrist.position.y += 0.1 * clear
      wrist.position.x -= 0.062 * clear
      if (frame.used >= PUFFS_PER_CIGARETTE) {
        // Pivot the shortened tube between the pads and press the ember
        // into the ash before the filter is released into the bowl.
        stick.quaternion.slerp(rotate(0.41, trayYaw - 0.32, -0.74), step(0.78, 0.844, t))
      }
    } else if ((kind === 'like' || kind === 'middle') && event) {
      // Start direction is a fallback until the first head update arrives.
      wrist = raisedHand(view ?? event, t, kind)
      if (camera) {
        // On tall phones keep the raised finger and the thumb inside
        // the frame. The on-table resting point is unchanged.
        const portrait = step(1.06, .46, camera.aspect)
        const across = new Vector3(1, 0, 0).applyQuaternion(relative(camera))
        wrist.position.addScaledVector(across, -.067 * portrait)
        wrist.position.y -= .012 * portrait
      }
    } else if (kind === 'tea' && tea) {
      const face = head ? new Euler().setFromQuaternion(relative(head), 'YXZ') : undefined
      const turn = rotate(
        clamp(face?.x ?? -((view?.pitch ?? -17) + 17) * rad, -0.22, 0.09),
        clamp(face?.y ?? -(view?.yaw ?? 0) * rad, -0.35, 0.39)
      )
      const mouth = lips()
      if (camera) {
        const eye = root.worldToLocal(camera.getWorldPosition(new Vector3()))
        mouth.set(0, -0.076, 0.136).applyQuaternion(turn).add(eye)
      }
      wrist = tea.pose(cupHome, t, frame.fill, mouth, turn, frame.slam)
    } else if (kind === 'beer' && bottle) {
      const lift = step(0.207, 0.439, t)
      const out = step(0.665, 0.794, t)
      const draw = step(0.197, 0.331, t)
      // Lift beside the hip, clear the edge with the base, then bring
      // the bottle forward. The open end is the pivot during the sip.
      const position = new Vector3(
        -0.472 + 0.222 * step(0.293, 0.365, t),
        0.705 + 0.457 * draw,
        0.126 + 0.17 * step(0.272, 0.33, t)
      )
      const release = new Vector3(-0.456, 1.169, 0.325)
      const drink = step(0.333, 0.452, t)
      const mouth = lips()
      const face = head ? new Euler().setFromQuaternion(relative(head), 'YXZ') : undefined
      const turn = rotate(
        clamp(face?.x ?? -((view?.pitch ?? -17) + 17) * rad, -0.21, 0.16),
        clamp(face?.y ?? -(view?.yaw ?? 0) * rad, -0.31, 0.46)
      )
      if (camera) {
        const eye = root.worldToLocal(camera.getWorldPosition(new Vector3()))
        mouth.set(0, -0.067, 0.111).applyQuaternion(turn).add(eye)
      }
      position.lerp(mouth, drink).lerp(release, out)
      // Pull the rim away from the face before swinging to the side.
      position.z += 0.053 * Math.sin(drink * Math.PI) + 0.114 * Math.sin(out * Math.PI)
      position.y += 0.041 * Math.sin(out * Math.PI)
      const rotation = rotate(
        -1.31 * step(0.32, 0.454, t) - 0.38 * sip + 0.71 * out,
        -0.085 * lift - 0.52 * out,
        -0.13 * lean + 0.53 * out
      )
      rotation.premultiply(new Quaternion().slerp(turn, drink * (1 - out)))
      const reach = ease(t, 0, 0.173, 0.809, 0.991)
      wrist = holding(position, rotation, kind, reach, ease(t, 0.082, 0.193, 0.775, 0.829))
      // First move back from the edge. Then dip below the tabletop.
      if (t < 0.18) wrist.position.y += 0.233 * (1 - step(0.09, 0.174, t))
      bottle.visible = t >= 0.065
      bottle.position.copy(position)
      bottle.quaternion.copy(rotation)
      if (t > 0.794) {
        const flight = ((t - 0.794) * GESTURE_MS.beer) / 1000
        // Integrate the centre of mass, then recover the rotating lip of the bottle.
        const center = new Vector3(0, -0.135, 0).applyQuaternion(rotation).add(release)
        center.x -= 1.86 * flight
        center.z += 0.28 * flight
        center.y += 1.46 * flight - 4.905 * flight ** 2
        bottle.rotateZ(flight * 9.3).rotateX(flight * 3.5)
        bottle.position.set(0, 0.135, 0).applyQuaternion(bottle.quaternion).add(center)
        bottle.visible = center.y > -0.12
      }
    }
    if (tea)
      steam.forEach((s, i) => {
        s.visible = animated && !frame.drink && frame.fill > 0
        if (!s.visible) return
        const u = (time * 0.62 + i / steam.length + point.x + 1) % 1
        s.position.copy(tea.cup.position)
        s.position.y += 0.011 + u * 0.113
        s.position.x += 0.017 * Math.sin(u * 5 + time * 2.35)
        s.scale.set(0.025 + 0.031 * u, 0.056 + 0.042 * u, 1)
        s.material.opacity = 0.103 * (1 - u)
      })
    const previous = event?.butts ?? 0
    const finished = frame.used >= PUFFS_PER_CIGARETTE
    const drop = kind === 'smoke' ? step(0.852, 0.934, t) : 1
    const deposited = finished && drop === 1
    stick.visible = !deposited
    const slot = previous % butts.length
    for (const [i, butt] of butts.entries()) {
      butt.visible = i < previous || (deposited && i === slot)
    }
    if (finished && drop > 0 && !deposited) {
      // The wrist is already letting go. Settle the spent filter inside the rim.
      const butt = butts[slot]
      butt.visible = false
      stick.position.lerp(butt.position, drop)
      stick.position.y += 0.012 * Math.sin(Math.PI * drop)
      stick.quaternion.slerp(butt.quaternion, drop)
    }
    burn(frame, time, animated)
    return wrist
  }
  function world(wrist?: WristPose) {
    if (!wrist) return
    wrist.position.applyQuaternion(root.quaternion).add(root.position)
    wrist.rotation.premultiply(root.quaternion)
    return wrist
  }
  return { root, pose, world, shot, tea, cupHome }
}
