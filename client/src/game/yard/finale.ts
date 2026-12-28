import { Euler, Group, Quaternion, Vector3, type Mesh, type PerspectiveCamera } from 'three'
import { Shape, type XYZ } from './shape.js'
import { clamp, rad } from './mesh.js'
import { man, neutral } from './men.js'
import { fanSlot } from './opponent.js'
import { finaleTime } from './seats.js'

const ease = (a: number, b: number, t: number) => {
  const x = clamp((t - a) / (b - a), 0, 1)
  return x * x * (3 - 2 * x)
}

const dropStart = 0.365
const contact = 0.525

// Pull up out of the first-person seat, then arc towards a gap between
// benches. The large tree is behind different corners in the two yards.
function tableView(camera: PerspectiveCamera, actors: ReturnType<typeof man>[], winter: boolean, train = false) {
  const from = camera.position.clone()
  const orientation = camera.quaternion.clone()
  const initialFov = camera.fov
  const bearing = Math.atan2(from.x, from.z)
  const radius = Math.hypot(from.x, from.z)
  const focus = new Vector3(0, 0.855, 0)
  const arc = (angle: number) => Math.atan2(Math.sin(angle - bearing), Math.cos(angle - bearing))
  const rightBenchFree = !actors.some((a) => a.root.position.x > 0.6)
  const corners = rightBenchFree && actors.length <= 3 ? [80, 100] : [54, 126, winter ? -54 : -126]
  const turn = train
    ? arc(Math.PI / 2)
    : corners.map((deg) => arc(deg * rad)).sort((a, b) => Math.abs(a) - Math.abs(b))[0]
  return (t: number) => {
    const travel = ease(0.1, 0.51, t)
    const rise = ease(0.1, 0.29, t)
    const reframe = ease(0.79, 1, t)
    const orbit = ease(0.1, 0.48, t)
    const yaw = bearing + turn * orbit + (train ? 0 : 0.105 * ease(0.46, 1, t))
    const distance = train ? radius + (1.48 - radius) * travel : radius + (2.31 - radius) * travel + 0.13 * reframe
    camera.position.set(
      distance * Math.sin(yaw),
      train ? from.y + (1.629 - from.y) * rise : from.y + (1.84 - from.y) * rise + 0.55 * travel + 0.19 * reframe,
      distance * Math.cos(yaw)
    )
    camera.lookAt(focus)
    camera.quaternion.slerp(orientation, 1 - ease(0.1, 0.36, t))
    const span = train ? Math.max(2.24, 4.2 / camera.aspect) : Math.max(2.07 + 1.08 * reframe, 2.8 / camera.aspect)
    const wide = (2 * Math.atan(span / (2 * camera.position.distanceTo(focus)))) / rad
    camera.fov = initialFov + (wide - initialFov) * travel
    camera.setViewOffset(camera.aspect, 1, 0, 0.204 * reframe, camera.aspect, 1)
    camera.updateMatrixWorld()
    return rise
  }
}

function applause(actor: ReturnType<typeof man>, i: number, t: number) {
  // Stagger the first beat and the tempo slightly around the table.
  const local = t - ((i * 3) % 7) * 0.006
  const lift = ease(0.16, 0.27, local) * (1 - ease(0.81, 0.945, local))
  const phase = Math.PI * (7 + (i % 3)) * clamp((local - 0.27) / 0.54, 0, 1)
  const spread = Math.max(0, (Math.abs(Math.cos(phase)) - 0.1) / 0.9)
  actor.applaud(lift, spread, t * 5.5, phase)
}

export function drawFinale(
  camera: PerspectiveCamera,
  actors: ReturnType<typeof man>[],
  self: number,
  start: number,
  speed: number,
  winter: boolean,
  train = false
) {
  const length = finaleTime(speed)
  const overview = tableView(camera, actors, winter, train)
  function frame(now: number, settled = false) {
    const t = settled ? 1 : clamp((now - start) / length, 0, 1)
    const rise = overview(t)
    for (const [i, actor] of actors.entries()) {
      actor.root.visible = i !== self || rise > 0.43
      if (t > 0.1) applause(actor, i, t)
    }
    return t
  }
  return { frame }
}

export function jesterHat(curls: boolean) {
  const root = new Group()
  root.name = 'Jester hat'
  const red = 0xcb2639,
    blue = 0x304692,
    gold = 0xffb835
  const rim = new Shape()
  rim.loft(
    [
      [-0.014, 0.117, 0.123, 0, -0.006],
      [0.011, 0.119, 0.125, 0, -0.006],
      [0.032, 0.114, 0.121, 0, -0.006],
      [0.061, 0.097, 0.098],
      [0.083, 0.062, 0.07],
      [0.093, 0.006, 0.007],
    ],
    blue,
    40
  )
  for (const height of [-0.012, 0.03]) {
    const arc: XYZ[] = Array.from({ length: 41 }, (_, i) => [
      0.117 * Math.sin((i * Math.PI) / 20),
      height,
      0.124 * Math.cos((i * Math.PI) / 20) - 0.006,
    ])
    rim.tube(arc, 0.005, gold, 8, 48)
  }
  for (let i = 0; i < 16; i++) {
    const a = (i * Math.PI) / 8
    rim.oval(0.118 * Math.sin(a), 0.009, 0.125 * Math.cos(a) - 0.006, 0.009, 0.014, 0.004, i % 2 ? red : 0xffe691, [
      0,
      a,
      0.45,
    ])
  }
  root.add(rim.mesh('Velvet band'))
  const tails = [-1, 0, 1].map((side) => {
    const tail = new Shape()
    const points: XYZ[] = []
    for (let i = 0; i <= 8; i++) {
      const u = i / 8
      points.push([
        side ? side * (0.053 + 0.149 * u) : 0.055 * u,
        side ? 0.048 + 0.315 * u - 0.314 * u * u : 0.055 + 0.268 * u - 0.202 * u * u,
        side ? -0.014 + 0.038 * u : -0.021 + 0.102 * u,
      ])
    }
    const [x, y, z] = points[8]
    tail.tube(
      points,
      points.map((_, i) => 0.052 - 0.0054 * i),
      side === 0 ? 0xe99d22 : side < 0 ? red : blue,
      16,
      24
    )
    tail.tube(
      [
        [x, y, z],
        [x, y - 0.025, z],
      ],
      0.004,
      0xbd7c2d
    )
    tail.oval(x, y - 0.031, z, 0.019, 0.019, 0.019, gold)
    tail.oval(x - 0.006, y - 0.026, z + 0.017, 0.005, 0.005, 0.002, 0xfff29f)
    tail.oval(x, y - 0.041, z + 0.015, 0.002, 0.006, 0.0018, 0x96511b)
    const mesh = tail.mesh('Bell')
    root.add(mesh)
    return mesh
  })
  if (curls) root.scale.set(1.08, 1, 1.08)
  function pose(t: number) {
    const fall = clamp((t - dropStart) / (contact - dropStart), 0, 1)
    const impact = Math.max(0, t - contact)
    const bounce = Math.exp(-impact * 15) * Math.sin(impact * 55)
    root.visible = fall > 0
    root.position.y = (curls ? 0.094 : 0.079) + 0.355 * (1 - fall * (0.5 + 0.5 * fall)) + Math.abs(bounce) * 0.034
    root.rotation.z = 0.36 * (1 - fall) - 0.108 * bounce
    root.rotation.y = -0.45 * (1 - fall)
    tails.forEach((tail, i) => (tail.rotation.z = bounce * (i === 0 ? -0.2 : 0.2)))
  }
  pose(0)
  return { root, pose }
}

// The table is oriented towards each viewer. From lift-off onwards use the
// loser's axes so everyone sees the same suits settle on the same shoulders.
function shoulderFlight(actor: ReturnType<typeof man>, sheets: Mesh[]) {
  const inverse = actor.root.quaternion.clone().invert()
  // The tracksuit, tank top and winter jackets have different shoulder seams.
  const seam = actor.root.name === 'M02' ? 1.017 : actor.root.name === 'M04' ? 1.049 : 1.033
  const tracks = sheets.map((sheet, i) => {
    const side = i % 2 ? 1 : -1
    const layer = Math.floor(i / 2)
    const start = sheet.position.clone().sub(actor.root.position).applyQuaternion(inverse)
    const facing = inverse.clone().multiply(sheet.quaternion)
    const width = sheet.scale.x
    const landing = new Vector3(side * (actor.shoulder + 0.036 * layer), seam, 0.084 + 0.005 * layer)
    const rest = new Quaternion().setFromEuler(new Euler(-1.04, side * 0.06, side * 0.15, 'YXZ'))
    const reveal = new Quaternion().setFromEuler(new Euler(-0.2, -side * 0.18, -side * 0.24, 'YXZ'))
    const peak = new Vector3(side * (0.25 + 0.183 * layer), 1.225 - 0.074 * layer, 0.32 - layer * 0.051)
    actor.chest.add(sheet)
    sheet.visible = false
    return (t: number) => {
      sheet.visible = t > 0.1
      if (!sheet.visible) return
      const delay = 0.031 * i
      const up = ease(0.126 + delay, 0.349 + i * 0.012, t)
      const down = ease(0.354 + delay, 0.482 + delay, t)
      const bounce = Math.max(0, t - 0.482 - delay)
      const wobble = Math.exp(-bounce * 34) * Math.sin(bounce * 83)
      const unturn = actor.chest.quaternion.clone().invert()
      sheet.position.copy(start).sub(actor.chest.position).applyQuaternion(unturn).lerp(peak, up).lerp(landing, down)
      // The first pair clears the next two before their paths fan out.
      sheet.position.y += (layer ? -0.082 : 0.124) * Math.sin(Math.PI * up)
      sheet.position.y += 0.048 * Math.sin(Math.PI * down) + 0.015 * Math.abs(wobble)
      sheet.position.x += side * 0.042 * Math.sin(Math.PI * down)
      sheet.quaternion.copy(facing).premultiply(unturn).slerp(reveal, up).slerp(rest, down)
      sheet.rotateZ(side * (0.36 * Math.sin(Math.PI * up) + 0.065 * wobble))
      sheet.scale.setScalar(width + (0.114 - width) * down)
    }
  })
  return (t: number) => {
    for (const pose of tracks) pose(t)
  }
}

// Track the actual seat, including the player's own seat and diagonal benches.
// The local full actor is hidden until the camera is clear of its head.
export function finale(
  camera: PerspectiveCamera,
  actor: ReturnType<typeof man>,
  self: boolean,
  start: number,
  speed: number,
  sixes: Mesh[] = [],
  audience?: { actors: ReturnType<typeof man>[]; viewer: number; winter: boolean; train?: boolean },
  hand: Mesh[] = []
) {
  // At the cut the table and first-person renderers give way to the actor.
  // Mount the same fan in wrist coordinates so it follows every nod.
  const held = new Group()
  held.visible = false
  actor.fan.add(held)
  const origin = new Vector3(),
    identity = new Quaternion()
  for (const [i, sheet] of hand.entries()) {
    const pose = fanSlot(origin, identity, i, hand.length)
    sheet.position.copy(pose.position)
    sheet.quaternion.copy(pose.rotation)
    sheet.scale.set(pose.size, pose.size, pose.size * pose.depth)
    held.add(sheet)
  }
  const hat = jesterHat(actor.root.name === 'M03')
  const mio = actor.root.name === 'M07'
  if (mio) hat.root.scale.set(1.05, 1, 1.2)
  actor.head.add(hat.root)
  const decorated = sixes.length > 0
  const straps = shoulderFlight(actor, sixes)
  const overview = decorated && audience ? tableView(camera, audience.actors, audience.winter, audience.train) : null
  const aim = new Vector3()
  const from = camera.position.clone(),
    orientation = camera.quaternion.clone(),
    fov = camera.fov
  const front = new Vector3(0, 0, 1).applyQuaternion(actor.root.quaternion)
  const side = new Vector3(1, 0, 0).applyQuaternion(actor.root.quaternion)
  const focus = actor.root.position.clone().addScaledVector(front, 0.053)
  focus.y = actor.height + (actor.root.name === 'M03' ? 0.057 : 0.052)
  const length = finaleTime(speed, decorated)
  function frame(now: number, settled = false) {
    const t = settled ? 1 : clamp((now - start) / length, 0, 1)
    held.visible = t > 0.1
    // Give the whole table a beat together, then follow the sixes in.
    // The local seat changes from first to third person during the pullback.
    if (overview && audience) {
      const rise = overview(Math.min(0.63, 0.1 + (t - 0.1) * 2.85))
      for (const [i, guest] of audience.actors.entries()) {
        guest.root.visible = i !== audience.viewer || rise > 0.43
        if (guest !== actor && t > 0.1) applause(guest, i, 0.166 + (t - 0.1) * 1.2)
      }
    }
    const travel = overview ? ease(0.289, 0.449, t) : ease(0.1, decorated ? 0.39 : 0.53, t)
    const turn = ease(self ? 0.19 : 0.1, decorated ? 0.37 : 0.49, t)
    const approach = ease(0.43, 1, t)
    // Leave the lower 40% of the very same viewport for the results.
    // Reframe gradually after the bells have settled, even on a portrait screen.
    const reframe = ease(decorated ? 0.81 : 0.76, 1, t)
    const spread = sixes.length > 2 ? 1.52 : 1.04
    const span = decorated
      ? Math.max(0.86 + 0.31 * reframe, (spread + (0.87 - spread) * approach) / camera.aspect)
      : Math.max(0.65 + 0.405 * reframe, 0.62 / camera.aspect)
    if (decorated) focus.y = actor.height - 0.084 + (actor.root.name === 'M03' ? 0.093 : 0.087) * ease(0.34, 0.59, t)
    const distance = span / (2 * Math.tan(21 * rad))
    const end = focus
      .clone()
      .addScaledVector(front, Math.min(0.95, distance) + 0.043 * (1 - approach))
      .addScaledVector(side, 0.091 - 0.07 * approach)
    end.y += decorated ? 0.155 - 0.045 * approach : -0.036
    const lift = Math.sin(travel * Math.PI)
    const finalFov = (2 * Math.atan(span / (2 * Math.min(0.95, distance)))) / rad
    if (overview) {
      if (travel > 0) {
        // Curve to the open side when crossing the recipient's bench.
        const arc = camera.position.dot(side) < 0 ? -1 : 1
        camera.position.lerp(end, travel).addScaledVector(side, arc * 0.61 * lift)
        camera.position.y += 0.12 * lift
        camera.fov += (finalFov - camera.fov) * travel
        camera.lookAt(aim.set(0, 0.855, 0).lerp(focus, travel))
      }
    } else {
      camera.position.lerpVectors(from, end, travel).addScaledVector(side, lift * (self ? 0.294 : 0.12))
      camera.position.y += lift * (self ? 0.45 : 0.185)
      camera.fov = fov + (finalFov - fov) * travel
      camera.lookAt(focus)
      camera.quaternion.slerp(orientation, 1 - turn)
      actor.root.visible = !self || travel > 0.255
    }
    camera.setViewOffset(camera.aspect, 1, 0, 0.175 * reframe, camera.aspect, 1)
    camera.updateMatrixWorld()
    // Let the cards settle before dropping the cap at its usual speed.
    const capTime = decorated ? dropStart + (t - 0.555) * 1.2 : t
    if (t > 0.1) {
      const nod = Math.max(0, capTime - contact)
      const dip = Math.sin(nod * 40) * Math.exp(-nod * 13)
      const head = { ...neutral, pitch: -17 + 19 * ease(0.1, 0.45, t) - 12 * dip - 6 * approach, roll: 4 * approach }
      if (decorated) {
        const glance = ease(0.29, 0.44, t) * (1 - ease(0.561, 0.661, t))
        head.yaw = glance * (24 - (sixes.length > 1 ? 46 * ease(0.44, 0.55, t) : 0))
        head.pitch -= 22 * glance
      }
      // Drive the eyelids and eyeballs together. Scaling the eye group here
      // would accumulate when the face reuses the same aperture on two frames.
      actor.react({
        jaw: 0, smile: 0, dismay: ease(0.19, 0.62, t),
        surprise: ease(0.107, 0.237, t) - ease(0.32, 0.54, t),
        focus: 0, nod: 0, tilt: -0.51 * approach, inhale: -0.32 * approach,
        blink: ease(0, 0.016, nod) * (1 - ease(0.021, 0.041, nod)),
      })
      actor.pose(head, head, 0, settled ? 0 : now / 1000, 0, !hand.length)
    }
    straps(t)
    hat.pose(capTime)
    if (mio) hat.root.position.y += 0.014
    return t
  }
  return { frame }
}
