import { Group, Vector3, Quaternion, type Scene } from 'three'
import { TEA_ENTER_MS, TEA_LEAVE_MS, TEA_SWAP_MS, type TeaService } from '../../../../shared/game.js'
import { Blocks, clamp } from './mesh.js'
import { segment } from './men.js'
import { teaGlass } from './tea.js'
import { step, type WristPose } from './throw.js'

const navy = 0x203052,
  dark = 0x131e3d,
  piping = 0x43a8c0,
  satin = 0xaddbef
const white = 0xfff8ea,
  gold = 0xeec476,
  skin = 0xeeb693,
  hair = 0x573327
const up = new Vector3(0, 1, 0)
const v = (x = 0, y = 0, z = 0) => new Vector3(x, y, z)

function uniform() {
  const b = new Blocks()
  const box = b.box.bind(b)
  // Blouse, waistcoat, pockets, piping and the two ends of the cravat.
  box(0, 0.271, 0, 0.329, 0.52, 0.196, white)
  for (let j = 0; j < 20; j++) {
    const y = 0.019 + j * 0.025
    const width = 0.319 - 0.049 * Math.sin(Math.min(1, j / 14) * Math.PI) + 0.023 * step(8, 15, j)
    const depth = 0.22 + 0.028 * step(7, 12, j) - 0.035 * step(15, 20, j)
    box(0, y, -0.021, width, 0.026, depth, navy)
    const trim = j > 12 ? (j - 12) * 0.015 : 0.004
    for (const s of [-1, 1]) {
      box(s * (width * 0.25 + trim / 2), y, 0.087, width * 0.5 - trim, 0.0255, depth - 0.188, navy)
      box(s * trim, y, depth * 0.5 - 0.004, 0.008, 0.026, 0.008, piping)
      if (j < 5) box(s * (0.055 + 0.017 * j), 0.082 + 0.005 * j, 0.119, 0.021, 0.006, 0.006, piping)
    }
    if (j % 3 === 0 && j <= 12) box(-0.009, y, 0.118, 0.008, 0.008, 0.007, gold)
  }
  for (const s of [-1, 1]) {
    box(s * 0.174, 0.484, 0, 0.067, 0.088, 0.166, white)
    for (let i = 0; i < 5; i++) {
      box(s * (0.044 + i * 0.011), 0.484 + 0.009 * i, 0.099, 0.026, 0.06, 0.044, white)
      box(s * (0.015 + 0.009 * i), 0.471 + 0.014 * i, 0.123, 0.021, 0.021, 0.019, satin)
    }
  }
  box(0, 0.55, 0, 0.102, 0.127, 0.106, skin)
  box(0, 0.466, 0.134, 0.055, 0.049, 0.043, piping)
  for (let i = 0; i < 8; i++) {
    box(-0.006 - i * 0.004, 0.437 - 0.013 * i, 0.13, 0.033, 0.016, 0.018, satin)
    box(0.009 + i * 0.002, 0.44 - 0.009 * i, 0.135, 0.021, 0.011, 0.014, 0x538cac)
  }
  box(0.099, 0.344, 0.128, 0.093, 0.052, 0.009, 0xc3bb99)
  box(0.099, 0.345, 0.134, 0.087, 0.044, 0.006, white)
  box(0.071, 0.345, 0.139, 0.016, 0.032, 0.003, piping)
  for (const k of [-1, 0, 1]) box(0.107, 0.345 + k * 0.009, 0.139, 0.042 - (k + 1) * 0.006, 0.003, 0.003, navy)
  return b.mesh('Waistcoat, scarf and badge')
}

function portrait() {
  const b = new Blocks()
  const box = b.box.bind(b)
  box(0, 0, 0, 0.18, 0.203, 0.17, skin)
  box(0, -0.078, 0.005, 0.156, 0.085, 0.157, skin)
  box(0, -0.114, 0.011, 0.122, 0.043, 0.136, skin)
  box(0, 0.045, -0.04, 0.201, 0.172, 0.143, hair)
  box(0, 0.093, 0.01, 0.198, 0.066, 0.148, hair)
  box(0, 0.126, 0.009, 0.155, 0.028, 0.107, 0x694030)
  box(0, 0.025, -0.126, 0.113, 0.113, 0.086, hair)
  box(0, -0.018, -0.133, 0.06, 0.021, 0.051, navy)
  for (let i = 0; i < 10; i++)
    box(0.004 * i, -0.028 - i * 0.019, -0.149 - 0.002 * i, 0.055, 0.027, 0.057, i % 3 ? hair : 0x6a4132)
  const eyes = new Blocks()
  for (const s of [-1, 1]) {
    const x = 0.038 * s
    box(0.095 * s, -0.035, 0.001, 0.02, 0.048, 0.021, skin)
    box(0.099 * s, -0.061, 0.012, 0.013, 0.012, 0.013, gold)
    for (let i = 0; i < 6; i++) {
      box((0.012 + i * 0.014) * s, 0.079 - 0.007 * i, 0.082, 0.022, 0.036 + 0.005 * i, 0.023, i < 2 ? 0x6b4030 : hair)
      box((0.097 - 0.001 * i) * s, 0.061 - 0.018 * i, 0.033, 0.019, 0.027, 0.079, hair)
    }
    box(x, 0.02, 0.089, 0.04, 0.008, 0.008, hair)
    box(x + s * 0.022, 0.015, 0.089, 0.012, 0.006, 0.007, hair)
    box(x, -0.041, 0.086, 0.036, 0.012, 0.003, 0xe39c82)
    eyes.box(x, -0.003, 0.09, 0.04, 0.018, 0.009, white)
    eyes.box(x, -0.002, 0.097, 0.015, 0.019, 0.006, 0x526555)
    eyes.box(x, -0.001, 0.101, 0.008, 0.013, 0.004, 0x261f20)
    eyes.box(x - 0.003, 0.002, 0.104, 0.004, 0.004, 0.002, white)
    eyes.box(x, 0.007, 0.097, 0.047, 0.005, 0.006, hair)
    eyes.box(x + s * 0.024, 0.01, 0.096, 0.008, 0.005, 0.005, hair)
    box(0.022 * s, -0.078, 0.086, 0.012, 0.006, 0.006, 0xac4c46)
  }
  box(0, -0.026, 0.092, 0.02, 0.047, 0.025, skin)
  box(0, -0.048, 0.097, 0.028, 0.015, 0.032, 0xe6a684)
  box(0, -0.082, 0.085, 0.04, 0.011, 0.008, 0xb64c46)
  box(0, -0.088, 0.086, 0.027, 0.006, 0.007, 0xd97567)
  const head = new Group()
  const lids = eyes.mesh('Eyes')
  head.add(b.mesh('Attendant'), lids)
  head.position.set(0, 0.7, 0.027)
  return { head, lids }
}

function sleeve(upper: boolean) {
  const b = new Blocks()
  const width = upper ? 0.104 : 0.084
  b.box(0, 0.5, 0, width, 1, width, white)
  b.box(0, 0.135, 0, width + 0.009, 0.283, width + 0.01, white)
  if (upper) {
    b.box(-0.054, 0.45, 0, 0.005, 0.19, 0.052, navy)
    b.box(-0.057, 0.45, 0, 0.005, 0.134, 0.039, piping)
  } else {
    b.box(0, 0.869, 0, 0.095, 0.21, 0.095, 0xe1e7eb)
    b.box(0, 0.955, 0, 0.096, 0.032, 0.096, navy)
  }
  return b.mesh(upper ? 'UpperArm' : 'Cuff')
}

// A stride is evaluated on the room clock, including when a viewer joins
// mid-step. Keep each planted foot at its next support point in world space.
type Stop = { x: number; z: number; yaw: number; approach: number }
const facing = -Math.PI / 2
function walkPath(progress: number, steps: number, path: (t: number) => Stop) {
  const phase = progress * steps
  const k = Math.min(steps - 1, Math.floor(phase))
  const swing = k % 2 ? 1 : -1
  const amount = step(0.06, 0.94, phase - k)
  const lift = Math.sin(amount * Math.PI)
  const here = path(progress)
  function footprint(side: number, beat: number) {
    const t = beat <= 0 ? 0 : beat >= steps - 1 ? 1 : (beat + 0.5) / steps
    const { x, z, yaw } = path(t)
    return { point: v(x + side * 0.093 * Math.cos(yaw), 0.079, z - side * 0.093 * Math.sin(yaw)), yaw }
  }
  function foot(side: number) {
    const active = side === swing
    const from = footprint(side, active ? k - 1 : k)
    const to = active ? footprint(side, k + 1) : from
    const stride = from.point.distanceTo(to.point)
    const pos = from.point.lerp(to.point, amount)
    pos.y += (active ? lift : 0) * Math.min(0.079, stride * 0.19)
    pos.sub(v(here.x, 0, here.z)).applyAxisAngle(up, -here.yaw)
    return {
      pos,
      yaw: from.yaw + (to.yaw - from.yaw) * amount - here.yaw,
      roll: active ? 0.21 * Math.sin(2 * Math.PI * amount) * Math.min(1, stride * 3) : 0,
    }
  }
  return { ...here, foot, bob: lift, sway: swing * lift }
}

// Ease into each straight stretch, keeping the cadence steady in the middle.
function travel(t: number) {
  const u = clamp(t, 0, 1)
  if (u < 0.2) return (u * u) / 0.32
  if (u > 0.8) return 1 - (1 - u) ** 2 / 0.32
  return (u - 0.1) / 0.8
}

function doorway(t: number, stop: Stop, leaving: boolean): Stop {
  const corridor = travel(t / 0.36)
  const approach = travel((t - 0.47) / 0.53)
  return {
    x: 2.56 + (stop.x - 2.56) * approach,
    z: (leaving ? -1 : 1) * 1.025 * (1 - corridor) + stop.z * step(0.6, 1, approach),
    yaw: -Math.PI + (Math.PI / 2) * step(0.3, 0.51, t),
    approach,
  }
}

function attendant(scene: Scene) {
  const root = new Group(),
    jacket = new Group()
  root.name = 'Проводница'
  scene.add(root)
  jacket.position.y = 0.876
  const { head, lids } = portrait()
  jacket.add(uniform(), head)
  const skirt = new Blocks()
  for (let i = 0; i < 14; i++) {
    const w = 0.36 - 0.0034 * i
    skirt.box(0, 0.502 + i * 0.03, 0, w, 0.031, 0.246, i === 0 ? dark : navy)
    for (const s of [-1, 1]) skirt.box(s * 0.108, 0.502 + i * 0.03, 0.125, 0.006, 0.03, 0.004, dark)
  }
  const tray = new Group()
  const t = new Blocks()
  t.box(0, -0.009, 0, 0.495, 0.019, 0.334, 0x744632)
  t.box(0, 0.001, 0, 0.471, 0.003, 0.318, 0x915741)
  for (const s of [-1, 1]) {
    t.box(0.242 * s, 0.004, 0, 0.012, 0.038, 0.337, 0xb78a55)
    t.box(0, 0.004, 0.163 * s, 0.49, 0.038, 0.01, 0xc19761)
    t.box(0, 0.024, 0.163 * s, 0.49, 0.004, 0.012, gold)
    t.box(0.242 * s, 0.024, 0, 0.014, 0.004, 0.337, gold)
  }
  tray.add(t.mesh('Serving tray'))
  root.add(jacket, skirt.mesh('Skirt'), tray)
  const sides = [-1, 1].map((s) => {
    const shin = new Blocks()
    shin.box(0, 0.51, 0, 0.092, 1.04, 0.102, 0x9d7466)
    const leg = shin.mesh('Shin')
    const pump = new Blocks()
    pump.box(0, -0.03, 0.038, 0.101, 0.068, 0.19, dark)
    pump.box(0, -0.053, 0.101, 0.095, 0.04, 0.079, 0x151828)
    pump.box(0, -0.048, -0.017, 0.077, 0.05, 0.061, 0x141525)
    const shoe = pump.mesh(s < 0 ? 'Left shoe' : 'Right shoe')
    const fabric = new Blocks()
    fabric.box(0, 0.5, 0, 0.137, 1.08, 0.143, navy)
    const thigh = fabric.mesh('Pleat')
    const upper = sleeve(true),
      lower = sleeve(false)
    const hand = new Blocks()
    if (s === 1) {
      // The wrist stays below the rear lip. The open palm and fingertips
      // meet the lower face of the tray at y = -18.5 mm.
      hand.box(0, 0.026, 0.013, 0.079, 0.064, 0.081, skin)
      hand.box(0, 0.0465, 0.062, 0.087, 0.042, 0.082, skin)
      for (let i = 0; i < 4; i++) {
        const length = [0.072, 0.083, 0.076, 0.059][i]
        hand.box(-0.031 + i * 0.021, 0.056, 0.1 + length / 2, 0.019, 0.023, length, skin)
      }
      hand.box(-0.05, 0.05, 0.066, 0.027, 0.032, 0.076, skin)
      upper.name = 'Supporting sleeve'
      lower.name = 'Supporting forearm'
    } else {
      hand.box(0, 0, 0, 0.062, 0.074, 0.053, skin)
      for (let i = 0; i < 4; i++) hand.box(0.014, 0.027 - 0.017 * i, 0.035, 0.054, 0.015, 0.031, skin)
      hand.box(0.033, 0.024, 0, 0.024, 0.022, 0.059, skin)
    }
    const palm = hand.mesh(s === 1 ? 'Supporting palm' : 'Palm')
    root.add(leg, thigh, shoe, upper, lower, palm)
    return { s, leg, thigh, shoe, upper, lower, palm }
  })
  // Work in the attendant's local space (+Z points into the compartment).
  function pose(walk: ReturnType<typeof walkPath>, lean: number, turn: number, target: Vector3, now: number) {
    const { bob, sway } = walk
    jacket.rotation.set(0.69 * lean, 0.48 * turn + 0.046 * sway, 0.017 * sway, 'YXZ')
    jacket.position.set(-0.012 * sway, 0.876 + 0.016 * bob - 0.075 * lean, 0.064 * lean)
    head.rotation.set(0.11 + 0.12 * lean + 0.011 * bob, 0.24 * turn - 0.025 * sway, -0.05 * turn, 'YXZ')
    lids.scale.y = now % 3540 < 130 ? 0.08 : 1
    for (const { s, leg, thigh, shoe, upper, lower, palm } of sides) {
      const foot = walk.foot(s)
      shoe.position.copy(foot.pos)
      shoe.rotation.set(foot.roll, foot.yaw, 0, 'YXZ')
      const hip = v(s * 0.093, 0.909 + 0.012 * bob, 0)
      const axis = hip.clone().sub(foot.pos)
      const length = axis.length()
      axis.normalize()
      const forward = v(0, 0, 1).addScaledVector(axis, -axis.z).normalize()
      const knee = hip
        .clone()
        .lerp(foot.pos, 0.485)
        .addScaledVector(forward, Math.sqrt(Math.max(0, 0.418 ** 2 - (length / 2) ** 2)))
      segment(leg, foot.pos, knee)
      segment(thigh, knee, hip)
      const shoulder = v(s * 0.175, 0.468, 0)
        .applyQuaternion(jacket.quaternion)
        .add(jacket.position)
      if (s === 1) {
        // Keep the entire upper arm behind the rim as she bends down.
        // The elbow follows the tray, with a nearly horizontal forearm.
        palm.position.copy(tray.position).add(v(0, -0.086, -0.101))
        const elbow = tray.position.clone().add(v(0.056, -0.12, -0.36))
        segment(upper, shoulder, elbow)
        segment(lower, elbow, palm.position)
        continue
      }
      palm.position.copy(target)
      const delta = palm.position.clone().sub(shoulder)
      const pole = v(0.78 * s, -0.95, -0.63)
      const reach = delta.length()
      delta.normalize()
      pole.addScaledVector(delta, -pole.dot(delta)).normalize()
      const elbow = shoulder
        .clone()
        .lerp(palm.position, 0.5)
        .addScaledVector(pole, Math.sqrt(Math.max(0.003, 0.302 ** 2 - (reach / 2) ** 2)))
      segment(upper, shoulder, elbow)
      segment(lower, elbow, palm.position)
    }
  }
  return { root, tray, pose }
}

type Place = { root: Group; tea: ReturnType<typeof teaGlass> | null; cupHome: Vector3 }
export function teaService(scene: Scene, openDoor: (fraction: number) => void, lite: boolean, seats: Place[]) {
  const { root, tray, pose } = attendant(scene)
  root.visible = false
  root.rotation.y = -Math.PI / 2
  // Reuse the same holders throughout the visit. The spare position on
  // the tray receives an empty glass before the next hot one is picked up.
  function spare(fill: number) {
    const g = teaGlass(lite)
    g.pose(v(), 1, fill)
    root.add(g.cup)
    g.shadow.geometry.dispose()
    g.shadow.material.dispose()
    return g.cup
  }
  // Only the two templates require their own geometry. Levels on the
  // tray are constant, so all additional glasses can share those buffers.
  const full = spare(1),
    dry = spare(0)
  const stock = seats.map((_, i) => {
    const empty = i ? dry.clone() : dry
    const fresh = i ? full.clone() : full
    if (i) root.add(empty, fresh)
    return { empty, fresh }
  })
  const homes = seats.map((s) => s.root.localToWorld(s.cupHome.clone()))
  const wrists = new Map<number, WristPose>()
  function frame(service: TeaService | undefined, players: { id: string }[], now: number) {
    wrists.clear()
    const ms = service ? now - service.started : -1
    const exit = TEA_ENTER_MS + (service?.players.length ?? 0) * TEA_SWAP_MS
    const duration = exit + TEA_LEAVE_MS
    root.visible = ms >= 0 && ms < duration
    openDoor(step(0, 1260, ms) - step(duration - 1260, duration, ms))
    for (const { tea } of seats) if (tea) tea.cup.visible = tea.shadow.visible = true
    if (!service || !root.visible) return
    const ids = service.players.map((id) => players.findIndex((p) => p.id === id))
    const turnAt = (i: number) => homes[ids[i]]?.z ?? 0
    const cursor = (ms - TEA_ENTER_MS) / TEA_SWAP_MS
    const index = clamp(Math.floor(cursor), 0, ids.length - 1)
    const a = clamp(cursor - index, 0, 1)
    const previous = Math.max(0, index - 1)
    const z = turnAt(previous) + (turnAt(index) - turnAt(previous)) * step(0, 0.16, a)
    const stop = (i: number): Stop => {
      const near = homes[ids[i]]?.x > 0.5
      return { x: near ? 1.619 : 1.261, z: 0.025 + 0.21 * turnAt(i) + (near ? 0.12 : 0), yaw: facing, approach: 1 }
    }
    const here = stop(index)
    const last = stop(previous)
    const moving = index > 0 && a < 0.16
    const gait =
      ms < TEA_ENTER_MS
        ? walkPath(ms / TEA_ENTER_MS, 11, (t) => doorway(t, here, false))
        : ms >= exit
          ? walkPath((ms - exit) / TEA_LEAVE_MS, 11, (t) => doorway(1 - t, here, true))
          : moving
            ? walkPath(a / 0.16, 2, (t) => ({
                ...here,
                x: last.x + (here.x - last.x) * step(0, 1, t),
                z: last.z + (here.z - last.z) * step(0, 1, t),
              }))
            : walkPath(0, 2, () => here)
    const lean = step(0.086, 0.237, a) - step(0.289, 0.432, a) + step(0.573, 0.715, a) - step(0.78, 0.93, a)
    root.position.set(gait.x, 0, gait.z)
    root.rotation.y = gait.yaw
    tray.position.set(
      0.113 + 0.137 * step(0.73, 1, gait.approach) + 0.042 * lean,
      1.046 + 0.007 * gait.bob - 0.048 * lean,
      0.377 + 0.284 * lean
    )
    const slot = (j: number) => {
      const row = Math.min(3, ids.length)
      if (!j) return tray.position.clone().add(v(-0.155, 0.142, 0.078))
      const x = j > 3 ? 0 : (j - (row + 1) / 2) * 0.153
      return tray.position.clone().add(v(x, 0.142, j > 3 ? 0.078 : -0.064))
    }
    const hand = v(-0.249, 0.867 + 0.015 * gait.bob, 0.16 + 0.061 * gait.sway)
    for (const [j, { empty, fresh }] of stock.entries()) {
      const i = ids[j]
      empty.visible = fresh.visible = false
      if (i === undefined || !homes[i]) continue
      const seat = seats[i]
      const u = clamp(cursor - j, 0, 1)
      const take = step(0.17, 0.43, u)
      const place = step(0.55, 0.841, u)
      const old = slot(j),
        next = slot(j + 1)
      const home = root.worldToLocal(homes[i].clone())
      // The window seats hand their cups across. At the two nearest
      // positions the attendant can pick up the handle directly.
      const far = seat.root.position.x < 0 || home.z > 1.015
      const meeting = far ? v(Math.min(0.009, home.x * 0.76), 1.074, Math.min(0.985, home.z - 0.04)) : home
      const meetOut = step(0.17, 0.258, u),
        meetBack = step(0.746, 0.841, u)
      const across = far ? step(0.258, 0.43, u) : take
      const back = far ? step(0.55, 0.746, u) : place
      empty.visible = u >= 0.17
      fresh.visible = u < 1
      if (u >= 0.17 && u < 1 && seat.tea) seat.tea.cup.visible = seat.tea.shadow.visible = false
      // Lift over the edge before moving across the tray. On the way
      // back, lower the new cup only after its base has cleared the rim.
      const carry = (from: Vector3, to: Vector3, t: number) => {
        const pos = from.clone().lerp(to, step(0.22, 0.87, t))
        const lift = to.y + 0.17
        pos.y = from.y + (lift - from.y) * step(0, 0.51, t) - 0.17 * step(0.58, 1, t)
        return pos
      }
      empty.position.copy(carry(home.clone().lerp(meeting, meetOut), old, across))
      fresh.position.copy(carry(meeting, next, 1 - back)).lerp(home, meetBack)
      if (far) {
        empty.position.y += 0.065 * Math.sin(meetOut * Math.PI)
        fresh.position.y += 0.065 * Math.sin(meetBack * Math.PI)
      }
      const orient = root.quaternion.clone().invert().multiply(seat.root.quaternion)
      empty.quaternion.copy(orient).slerp(new Quaternion(), take)
      fresh.quaternion.identity().slerp(orient, place)
      if (u <= 0 || u >= 1) continue
      const reach = step(0.03, far ? 0.258 : 0.17, u) - step(far ? 0.746 : 0.841, 0.987, u)
      const change = step(0.43, 0.55, u)
      const handle = (far && u < 0.258 ? meeting : empty.position).clone()
      handle.lerp(far && u > 0.746 ? meeting : fresh.position, change)
      handle.x -= 0.053
      handle.y += 0.136 * Math.sin(change * Math.PI) - 0.068
      hand.lerp(handle, reach)
      if (far) {
        const out = step(0.038, 0.17, u) - step(0.258, 0.39, u)
        const receive = step(0.61, 0.746, u) - step(0.841, 0.978, u)
        if (!out && !receive) continue
        const point = out ? (u > 0.258 ? meeting : empty.position) : u < 0.746 ? meeting : fresh.position
        const pos = seat.root.worldToLocal(root.localToWorld(point.clone()))
        pos.add(v(-0.081, -0.093, -0.059))
        wrists.set(i, {
          position: pos,
          rotation: new Quaternion().setFromAxisAngle(up, Math.PI),
          reach: out + receive,
          grip: out + receive,
          gesture: 'tea',
          curl: 0,
          opening: 0,
          scale: 1,
        })
      }
    }
    pose(gait, lean, z * 1.25 * gait.approach, hand, now)
    return service.players[index]
  }
  return { frame, wrists, root }
}
