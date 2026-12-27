import { suit, armhole } from './skin.js'
import { bendLimb } from './bend.js'
import { Group, Vector3, Quaternion, type Object3D, type Scene } from 'three'
import { TEA_ENTER_MS, TEA_LEAVE_MS, TEA_SWAP_MS, type TeaService } from '../../../../shared/game.js'
import { clamp } from './mesh.js'
import { face } from './faces.js'
import { DOOR_SLIDE_MS, FOOT_CONTACT, SHIFT_FRACTION, WALK_STEPS } from './railCues.js'
import { cupGrip, legs, servingHand, servingTray, skirt, sleeve, supportPalm, uniform } from './attendantBody.js'
import { teaGlass } from './tea.js'
import { step, type WristPose } from './throw.js'

const up = new Vector3(0, 1, 0)
const down = new Vector3(0, -1, 0)
const forward = new Vector3(0, 0, 1)
const flip = new Quaternion(1, 0, 0, 0)
const forwardRest = new Quaternion().setFromUnitVectors(up, forward)
const v = (x = 0, y = 0, z = 0) => new Vector3(x, y, z)

// A stride is evaluated on the room clock, including when a viewer joins
// mid-step. Keep each planted foot at its next support point in world space.
type Stop = { x: number; z: number; yaw: number; approach: number }
const facing = -Math.PI / 2
function walkPath(progress: number, steps: number, path: (t: number) => Stop, first = -1) {
  const phase = progress * steps
  const k = Math.min(steps - 1, Math.floor(phase))
  const swing = k % 2 ? -first : first
  const amount = travel((phase - k - (1 - FOOT_CONTACT)) / (2 * FOOT_CONTACT - 1))
  const lift = Math.sin(amount * Math.PI)
  const here = path(progress)
  // The eyes find the next heading a fraction of a step before the feet.
  const lead = (path(Math.min(1, progress + 0.48 / steps)).yaw - here.yaw) * step(0, 0.63, phase)
  function footprint(side: number, beat: number) {
    const t = beat <= 0 ? 0 : beat >= steps - 1 ? 1 : (beat + 0.5) / steps
    // At the table she shifts some of her weight over the leading shoe.
    // The hem only needs room for a short sideways step between guests.
    const { x, z, yaw, approach } = path(t)
    const px = x + side * 0.082 * Math.cos(yaw)
    const pz = z * (1 - 0.29 * step(0.58, 1, approach)) - side * 0.082 * Math.sin(yaw)
    const toe = yaw + side * 0.065
    // Both the heel and the ball of the foot have to clear the brass sill.
    const heelX = px - 0.028 * Math.sin(toe)
    const toeX = px + 0.113 * Math.sin(toe)
    const floor = Math.max(floorAt(heelX - 0.025), floorAt(heelX + 0.025), floorAt(toeX - 0.05), floorAt(toeX + 0.05))
    return { point: v(px, 0.079 + floor, pz), yaw: toe }
  }
  function foot(side: number) {
    const active = side === swing
    const from = footprint(side, active ? k - 1 : k)
    const to = active ? footprint(side, k + 1) : from
    const stride = from.point.distanceTo(to.point)

    const strideAxis = to.point.clone().sub(from.point)
    const forward = strideAxis.dot(v(Math.sin(from.yaw), 0, Math.cos(from.yaw)))
    const pos = from.point.lerp(to.point, amount)
    const yaw = from.yaw + (to.yaw - from.yaw) * amount
    // Sweep the lifted shoe around the planted one during a tight turn.
    // Interpolating on a straight chord would cross the two ankles.
    const arc = Math.min(1, Math.abs(to.yaw - from.yaw) / 2)
    const outer = side * (to.yaw - from.yaw) < 0
    const sweep = side * (0.066 + (outer ? 0.084 * step(0.35, 0.55, stride) : 0)) * lift * arc
    pos.x += sweep * Math.cos(yaw)
    pos.z -= sweep * Math.sin(yaw)
    pos.y += (active ? lift : 0) * Math.min(0.079, stride * 0.19 + 0.038 * arc)
    const floor = floorAt(pos.x)
    pos.sub(v(here.x, 0, here.z)).applyAxisAngle(up, -here.yaw)
    return {
      pos,
      floor,
      yaw: yaw - here.yaw,
      roll: active ? 0.12 * Math.sin(2 * Math.PI * amount) * clamp(forward * 2.45, -1, 1) : 0,
    }
  }
  return {
    ...here,
    foot,
    lead,
    bob: lift * lift,
    sway: -swing * lift,
    stride: swing * Math.cos(Math.PI * amount) * Math.sin(Math.PI * progress),
  }
}
function floorAt(x: number) {
  return x > 1.955 ? 0.006 : x >= 1.708 ? 0.008 : 0
}

// Ease into each straight stretch, keeping the cadence steady in the middle.
function travel(t: number) {
  const u = clamp(t, 0, 1)
  if (u < 0.2) return (u * u) / 0.32
  if (u > 0.8) return 1 - (1 - u) ** 2 / 0.32
  return (u - 0.1) / 0.8
}

function doorway(t: number, stop: Stop): Stop {
  const corridor = travel(t / 0.395)
  const approach = travel((t - 0.423) / 0.577)
  return {
    x: 2.535 + (stop.x - 2.535) * approach,
    z: 1.025 * (1 - corridor) + stop.z * step(0.62, 1, approach),
    yaw: -Math.PI + (Math.PI / 2) * step(0.28, 0.502, t),
    approach,
  }
}

// Turn into the space between the passengers, leading with the foot on
// the inside of the turn. Keep a continuous heading across ±π. Three
// short steps at the table leave eight beats for the doorway and aisle.
function departure(t: number, stop: Stop): Stop {
  const beat = t * WALK_STEPS
  const turn = stop.z > 0 ? -1 : 1
  const pivot = travel(beat / 3.15)
  const approach = 1 - step(0.46, 2.95, beat)
  const corner = 2.02
  const radius = 0.47
  const arc = (Math.PI / 2) * radius
  const straight = corner - stop.x
  // Traverse a quarter circle at walking speed. Its tangent is also the
  // direction of the tray, keeping the outer rim clear of the windows.
  const distance = (straight + arc + 0.68) * travel((beat - 2.85) / (WALK_STEPS - 2.85))
  const angle = clamp((distance - straight) / radius, 0, Math.PI / 2)
  return {
    x: stop.x + Math.min(straight, distance) + radius * Math.sin(angle),
    z: stop.z * approach - radius * (1 - Math.cos(angle)) - Math.max(0, distance - straight - arc),
    yaw: facing + turn * Math.PI * pivot + angle,
    approach,
  }
}

// Use the nearest rest axis for each joint. A hanging sleeve would cross
// the antipode of +Y twice per stride and flip its embroidered patch over.
function connect(mesh: Object3D, from: Vector3, to: Vector3, rest = up) {
  const axis = to.clone().sub(from)
  mesh.position.copy(from)
  mesh.scale.y = axis.length()
  mesh.quaternion.setFromUnitVectors(rest, axis.normalize())
  if (rest === down) mesh.quaternion.multiply(flip)
  if (rest === forward) mesh.quaternion.multiply(forwardRest)
}

function attendant(scene: Scene, lite: boolean) {
  const root = new Group(),
    jacket = new Group(),
    tray = new Group()
  root.name = 'Проводница'
  scene.add(root)
  const portrait = face(6, lite)
  const { head } = portrait
  head.scale.setScalar(1.05)
  head.position.set(0, 0.68, 0.028)
  const cheeks = head.getObjectByName('Face')
  if (cheeks) cheeks.name = 'Attendant'
  const vest = uniform(lite)
  const tailor = suit(vest, 0.173, 0.463, 0.04)
  jacket.add(vest, head)
  tray.add(servingTray(lite))
  const cloth = skirt(lite)
  root.add(jacket, cloth.mesh, tray)
  const sides = [-1, 1].map((s) => {
    const { leg, thigh, shoe, shadow } = legs(s, lite)
    const upper = sleeve(s, true, lite),
      lower = sleeve(s, false, lite)
    const palm = s === 1 ? supportPalm(lite) : servingHand(lite)
    root.add(leg, thigh, shoe, shadow, upper, lower, palm)
    return { s, leg, thigh, shoe, shadow, upper, lower, palm, knee: v() }
  })

  // Feet use world-space supports, pelvis and hem share the knee solver.
  // Counter-rotate the shoulders and keep the loaded tray level.
  function pose(
    walk: ReturnType<typeof walkPath>,
    lean: number,
    turn: number,
    watch: number,
    target: Vector3,
    rotation: Quaternion,
    grip: number,
    now: number
  ) {
    const { bob, sway, stride, lead } = walk
    const t = now / 1000
    const breath = 0.0024 * Math.sin(2.4 * t)
    jacket.position.set(
      0.022 * sway - 0.118 * walk.approach * walk.z,
      0.876 + 0.012 * bob - 0.032 * lean + breath,
      0.067 * lean
    )
    jacket.rotation.set(
      0.754 * lean + 0.018 * stride,
      turn + 0.048 * stride + 0.17 * lead,
      0.023 * sway - 0.051 * lean + 0.018 * lead,
      'YXZ'
    )
    head.rotation.set(
      0.132 - 0.112 * lean + 0.185 * watch + 0.013 * bob,
      0.43 * turn - 0.045 * stride + 0.54 * lead,
      -0.12 * turn - 0.018 * sway - 0.046 * lead,
      'YXZ'
    )
    portrait.throat(0.496)
    portrait.pose(t, 0.003 * turn + 0.007 * lead, -0.0017 * watch - 0.0014 * lean - 0.0007 * bob)
    for (const { s, leg, thigh, shoe, shadow, knee, upper, lower, palm } of sides) {
      const foot = walk.foot(s)
      shoe.position.copy(foot.pos)
      shoe.rotation.set(foot.roll, foot.yaw, 0, 'YXZ')
      shadow.rotation.y = foot.yaw
      shadow.position.copy(foot.pos)
      shadow.position.y = foot.floor + 0.0008
      shadow.material.opacity = 0.58 - 0.42 * step(0.079, 0.154, foot.pos.y - foot.floor)
      const hip = v(
        s * 0.093 + jacket.position.x,
        0.902 + 0.011 * bob - 0.029 * lean,
        0.021 * lean - 0.013 * s * stride
      )
      const axis = hip.clone().sub(foot.pos)
      const length = axis.length()
      axis.normalize()
      const pole = v(Math.sin(foot.yaw * 0.45), 0, Math.cos(foot.yaw * 0.45))
      pole.addScaledVector(axis, -pole.dot(axis)).normalize()
      knee
        .copy(hip)
        .lerp(foot.pos, 0.497)
        .addScaledVector(pole, Math.sqrt(Math.max(0.0005, 0.418 ** 2 - (length / 2) ** 2)))
      connect(leg, foot.pos, knee)
      connect(thigh, knee, hip)
      bendLimb(leg, thigh, 'knee')
      const shoulder = v(s * 0.173, 0.463, 0)
        .applyQuaternion(jacket.quaternion)
        .add(jacket.position)
      if (s === 1) {
        // The elbow stays behind the rim and the wrist below the tray.
        palm.position.copy(tray.position).add(v(0, -0.086, -0.101))
        const elbow = tray.position.clone().add(v(0.35 * (shoulder.x - tray.position.x), 0, -0.366))
        // When the tray comes in close on a turn the supporting elbow
        // stays outside her waistcoat, bending the forearm across the front.
        elbow.x = Math.max(elbow.x, jacket.position.x + 0.234)
        elbow.z = Math.max(elbow.z, 0.075 - 0.04 * step(0.06, 0.232, tray.position.x))
        const horizontal = (elbow.x - shoulder.x) ** 2 + (elbow.z - shoulder.z) ** 2
        elbow.y = Math.min(tray.position.y - 0.075, shoulder.y - Math.sqrt(Math.max(0, 0.31 ** 2 - horizontal)))
        connect(upper, shoulder, elbow, down)
        connect(lower, elbow, palm.position, forward)
        continue
      }
      palm.position.copy(target)
      palm.quaternion.copy(rotation)
      palm.morphTargetInfluences![0] = grip * grip
      palm.morphTargetInfluences![1] = 2 * grip * (1 - grip)
      const delta = target.clone().sub(shoulder)
      const reach = delta.length()
      delta.normalize()
      const out = v(-0.63, -0.88 + 0.995 * watch, -0.75 + 0.65 * step(0, 0.46, delta.z))
      out.addScaledVector(delta, -out.dot(delta)).normalize()
      const elbow = shoulder
        .clone()
        .lerp(target, 0.521)
        .addScaledVector(out, Math.sqrt(Math.max(0.001, 0.29 ** 2 - (reach / 2) ** 2)))
      connect(upper, shoulder, elbow, down)
      connect(lower, elbow, palm.position, forward)
    }
    for (const { upper, lower } of sides) bendLimb(upper, lower)
    tailor(
      jacket.quaternion,
      armhole(sides[1].upper, jacket.quaternion, 1),
      armhole(sides[0].upper, jacket.quaternion, -1),
      breath
    )
    cloth.drape(jacket.position, sides[0].knee, sides[1].knee)
  }
  return { root, tray, pose, head }
}
type Place = { root: Group; tea: ReturnType<typeof teaGlass> | null; cupHome: Vector3 }

// Keep the serving hand on the aisle side of the glass, opposite its loop.
// The holder sits on each guest's right, putting only one within direct reach.
function placeSetting({ root: seat, cupHome }: Place) {
  const home = seat.localToWorld(cupHome.clone())
  const aisle = seat.position.x > 0
  const right = seat.position.z > 0
  const near = aisle && right
  const stop: Stop = {
    x: near ? 1.478 : aisle ? 1.352 : 1.273,
    z: right ? (near ? 0.27 : 0.324) : aisle ? -0.267 : -0.224,
    yaw: facing,
    approach: 1,
  }
  const handover = near ? home : v(aisle ? 0.372 : 0.271, 1.076, right ? 0.396 : -0.421)
  const local = seat.worldToLocal(handover.clone())
  const swivel = near ? 0 : clamp(Math.atan2(local.x, local.z) - 0.75, -1.09, -0.2) + 1.09
  return { home, near, stop, handover, swivel }
}

export function teaService(scene: Scene, openDoor: (fraction: number) => void, lite: boolean, seats: Place[]) {
  const { root, tray, pose, head } = attendant(scene, lite)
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
    return g
  }
  // Only the two templates require their own geometry. Levels on the
  // tray are constant, so all additional glasses can share those buffers.
  const full = spare(1),
    dry = spare(0)
  const stock = seats.map((_, i) => {
    const empty = i ? dry.cup.clone() : dry.cup
    const { cup: fresh, follow } = i ? full.copyForTray() : full
    if (i) root.add(empty, fresh)
    return { empty, fresh, follow }
  })
  const places = seats.map(placeSetting)
  const wrists = new Map<number, WristPose>()
  function frame(service: TeaService | undefined, players: { id: string }[], now: number) {
    wrists.clear()
    const ms = service ? now - service.started : -1
    const exit = TEA_ENTER_MS + (service?.players.length ?? 0) * TEA_SWAP_MS
    const duration = exit + TEA_LEAVE_MS
    root.visible = ms >= 0 && ms < duration
    openDoor(step(0, DOOR_SLIDE_MS, ms) - step(duration - DOOR_SLIDE_MS, duration, ms))
    for (const { tea } of seats) if (tea) tea.cup.visible = tea.shadow.visible = true
    if (!service || !root.visible) return
    const ids = service.players.map((id) => players.findIndex((p) => p.id === id))
    const cursor = (ms - TEA_ENTER_MS) / TEA_SWAP_MS
    const index = clamp(Math.floor(cursor), 0, ids.length - 1)
    const a = clamp(cursor - index, 0, 1)
    const previous = Math.max(0, index - 1)

    const active = places[ids[index]] ?? places[0]
    const { stop: here, near } = active
    const last = places[ids[previous]]?.stop ?? here
    const moving = index > 0 && a < SHIFT_FRACTION
    const gait =
      ms < TEA_ENTER_MS
        ? walkPath(ms / TEA_ENTER_MS, WALK_STEPS, (t) => doorway(t, here))
        : ms >= exit
          ? walkPath((ms - exit) / TEA_LEAVE_MS, WALK_STEPS, (t) => departure(t, here), here.z > 0 ? -1 : 1)
          : moving
            ? walkPath(
                a / SHIFT_FRACTION,
                2,
                (t) => ({
                  ...here,
                  x: last.x + (here.x - last.x) * step(0, 1, t),
                  z: last.z + (here.z - last.z) * step(0, 1, t),
                }),
                here.z > last.z ? 1 : -1
              )
            : walkPath(0, 2, () => here)

    const lean =
      step(0.068, near ? 0.17 : 0.246, a) -
      step(0.31, 0.43, a) +
      step(0.552, 0.68, a) -
      step(near ? 0.841 : 0.76, 0.969, a)
    const watch = step(0.26, 0.362, a) - step(0.63, 0.711, a)
    const focus = step(0.016, 0.14, a) - step(0.86, 0.99, a)
    const turn = (here.z > 0 ? 0.19 : -0.13) * focus + 0.22 * watch
    root.position.set(gait.x, 0, gait.z)
    root.rotation.y = gait.yaw
    const tuck = ms >= exit ? step(0, 0.5, Math.abs(gait.lead)) : 0
    tray.position.set(
      0.105 + 0.128 * step(0.63, 1, gait.approach) + 0.056 * lean + 0.009 * gait.sway - 0.065 * tuck,
      1.149 + 0.007 * gait.bob - 0.161 * lean,
      0.395 + 0.343 * lean - 0.045 * watch - 0.061 * tuck
    )
    const slot = (j: number) => {
      const row = Math.min(3, ids.length)
      if (!j) return tray.position.clone().add(v(-0.155, 0.142, 0.078))
      const x = j > 3 ? 0 : (j - (row + 1) / 2) * 0.153
      return tray.position.clone().add(v(x, 0.142, j > 3 ? 0.078 : -0.064))
    }
    const hand = v(-0.236 + 0.018 * gait.sway, 0.813 + 0.014 * gait.bob, 0.103 + 0.073 * gait.stride)
    const rotation = new Quaternion().setFromAxisAngle(v(1), 1.16 - 0.17 * gait.stride)
    let grip = 0
    for (const [j, { empty, fresh, follow }] of stock.entries()) {
      const i = ids[j]
      empty.visible = fresh.visible = false
      if (!places[i]) continue
      const seat = seats[i]
      const u = clamp(cursor - j, 0, 1)
      const old = slot(j),
        next = slot(j + 1)
      const home = root.worldToLocal(places[i].home.clone())
      const far = !places[i].near
      const meeting = far ? root.worldToLocal(places[i].handover.clone()) : home
      // Pause briefly at the handoff so the grip can change without sliding.
      const meetOut = step(0.17, 0.248, u),
        meetBack = step(0.756, 0.841, u)
      const pickup = far ? 0.258 : 0.17,
        release = far ? 0.746 : 0.841
      const across = clamp((u - pickup) / (0.43 - pickup), 0, 1)
      const back = clamp((u - 0.55) / (release - 0.55), 0, 1)
      empty.visible = u >= 0.17
      fresh.visible = u < 1
      if (u >= 0.17 && u < 1 && seat.tea) seat.tea.cup.visible = seat.tea.shadow.visible = false
      // Lift over the edge before moving across the tray. On the way
      // back, lower the new cup only after its base has cleared the rim.
      const carry = (from: Vector3, to: Vector3, t: number) => {
        const pos = from.clone().lerp(to, step(0.24, 0.8, t))
        const lift = to.y + 0.186
        pos.y = from.y + (lift - from.y) * step(0, 0.36, t) - 0.186 * step(0.7, 1, t)
        return pos
      }
      empty.position.copy(carry(home.clone().lerp(meeting, meetOut), old, across))
      fresh.position.copy(carry(meeting, next, 1 - back)).lerp(home, meetBack)
      if (far) {
        empty.position.y += 0.065 * Math.sin(meetOut * Math.PI)
        fresh.position.y += 0.065 * Math.sin(meetBack * Math.PI)
      }
      const orient = root.quaternion.clone().invert().multiply(seat.root.quaternion)
      // Match the resting loop in teaGlass. Turn it toward the passenger's
      // wrist during the lift, then turn the holder to fit the tray.
      const swivel = places[i].swivel * (meetOut - meetBack)
      orient.multiply(new Quaternion().setFromAxisAngle(up, swivel))
      empty.quaternion.copy(orient).slerp(new Quaternion(), step(0, 1, across))
      fresh.quaternion.identity().slerp(orient, step(0, 1, back))
      if (fresh.visible) follow(fresh)
      if (u <= 0 || u >= 1) continue
      const reach = step(0.025, pickup, u) - step(release, 0.986, u)
      const change = step(0.458, 0.522, u)
      const handle = (far && u < 0.258 ? meeting : empty.position).clone()
      handle.lerp(far && u > 0.746 ? meeting : fresh.position, change)
      // Two distinct grasps: set down the empty glass, open the fingers
      // and go over the rim of the hot glass before closing them again.
      grip =
        step(pickup - 0.058, pickup, u) -
        step(0.43, 0.466, u) +
        step(0.514, 0.55, u) -
        step(release, release + 0.054, u)
      const acrossTray = step(0.252, 0.368, u) - step(0.617, 0.74, u)
      // The near cup needs a higher lift from the tabletop. Follow the
      // forearm through that arc rather than bending the wrist backwards.
      const arc = far ? 0 : step(0.178, 0.25, u) - step(0.283, 0.35, u) + step(0.62, 0.7, u) - step(0.748, 0.83, u)
      // On the tray orient the wrist along the row to clear the neighbouring glasses.
      const align = step(0.355, 0.394, u) - step(0.58, 0.65, u)
      const yaw = turn + (0.99 - 0.74 * turn) * acrossTray + 0.23 * align + 0.17 * arc
      const hold = new Quaternion().setFromAxisAngle(up, yaw)
      hold.multiply(new Quaternion().setFromAxisAngle(v(1), -0.148 * arc))
      rotation.slerp(hold, reach)
      handle.sub(cupGrip.clone().applyQuaternion(hold))
      // Withdraw to the outside of the holder as the fingers open.
      // Clear its lip before moving sideways to the next glass.
      const withdraw = step(0.69, 0.95, reach) * step(1, 0.5, grip)
      handle.add(v(-(0.062 - 0.036 * acrossTray) * withdraw).applyQuaternion(hold))
      handle.y += 0.134 * (step(0.433, 0.475, u) - step(0.505, 0.547, u))
      hand.lerp(handle, reach)
      hand.y += 0.107 * Math.sin(reach * Math.PI)
      if (far) {
        const out = step(0.038, 0.17, u) - step(0.258, 0.39, u)
        const receive = step(0.61, 0.746, u) - step(0.841, 0.978, u)
        if (!out && !receive) continue
        const point = out ? (u > 0.258 ? meeting : empty.position) : u < 0.746 ? meeting : fresh.position
        const pos = seat.root.worldToLocal(root.localToWorld(point.clone()))
        const angle = swivel - 1.09
        pos.add(v(-0.139, -0.094, -0.069).applyAxisAngle(up, angle))
        wrists.set(i, {
          position: pos,
          rotation: new Quaternion().setFromAxisAngle(up, Math.PI + angle),
          reach: out + receive,
          grip: out + receive,
          gesture: 'tea',
          curl: 0,
          opening: 0,
          scale: 1,
        })
      }
    }
    pose(gait, lean, turn, watch, hand, rotation, grip, now)
    return service.players[index]
  }
  return { frame, wrists, root, head }
}
