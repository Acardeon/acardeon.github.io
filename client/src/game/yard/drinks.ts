import {
  CylinderGeometry,
  Group,
  LatheGeometry,
  Mesh,
  MeshBasicMaterial,
  MeshPhongMaterial,
  Quaternion,
  Sphere,
  TorusGeometry,
  Vector2,
  Vector3,
  type PerspectiveCamera,
  type Scene,
} from 'three'
import {
  TOAST_CLINK_MS,
  TOAST_LOWER_MS,
  TOAST_RAISE_MS,
  pourProgress,
  vodkaMs,
  VODKA_SHAKE_MS,
  VODKA_SHOTS,
  VODKA_SWALLOW_MS,
  type SeatGesture,
} from '../../../../shared/game.js'
import { clamp } from './mesh.js'
import { cardStroke, step, type WristPose } from './throw.js'
import { SHOT_CONTACT_MS, SHOT_LIFTOFF_MS, STREAM_START } from './railCues.js'
import { glassWall, shotLiquid } from './liquid.js'
import { vodkaBottle } from './vodkaBottle.js'

const up = new Vector3(0, 1, 0)
const xAxis = new Vector3(1, 0, 0)
const rest = new Vector3(-0.94, 0.758, 0)
const pulse = (t: number, a: number, b: number, c: number, d: number) => cardStroke(a, b, t) - cardStroke(c, d, t)

export function shakeFactor(event: SeatGesture | undefined, now: number) {
  const drink = event?.vodka?.drinkAt
  const swallowed =
    drink !== undefined && now >= drink + VODKA_SWALLOW_MS && now < drink + VODKA_SWALLOW_MS + VODKA_SHAKE_MS
  return swallowed || (event?.shakeUntil ?? 0) > now ? 3 : 1
}

function pourRise(t: number, aisle: boolean) {
  return aisle ? pulse(t, 0.067, 0.225, 0.81, 0.944) : pulse(t, 0, 0.174, 0.811, 1)
}

// Waiting for another pour or an answer to a toast can extend a gesture.
// All phases use server time so extending the wait never rewinds the wrist.
function pourPhase(v: NonNullable<SeatGesture['vodka']>, now: number) {
  if (v.pourAt === undefined) return v.refill ? 0 : 1
  return pourProgress(now - v.pourAt, v.helperId)
}

export function shotFrame(event: SeatGesture | undefined, now: number, enabled: boolean) {
  const v = event?.vodka
  if (!v || !enabled || event?.cancelled || now >= v.endAt) return
  const pour = pourPhase(v, now)
  const rise = pourRise(pour, !!v.helperId)
  // A member of the toast can free a hand to pass the bottle, then
  // pick up the same full glass again. Don't drive that wrist in between.
  const resumed = v.resumeAt !== undefined && now >= v.resumeAt
  const raised = (resumed ? v.resumeAt : v.raiseAt) ?? Infinity
  const lowered = !resumed && v.lowerAt !== undefined ? v.lowerAt + TOAST_LOWER_MS : v.endAt
  // When interrupted partway up, descend from the current height. A
  // subsequent lift uses the updated room clock, including after reconnect.
  const age = Math.min(now, lowered - TOAST_LOWER_MS) - raised
  const lift = cardStroke(SHOT_LIFTOFF_MS, TOAST_RAISE_MS, age) * cardStroke(SHOT_CONTACT_MS, TOAST_LOWER_MS, lowered - now)
  // Start only once the join window has closed. A late participant can
  // still extend the deadline until then. Stand before reaching over the edge.
  const clink = v.clinkAt === undefined ? -1 : (now - v.clinkAt) / TOAST_CLINK_MS
  const toastRise = pulse(clink, 0, 0.36, 0.71, 1.12)
  const contact = pulse(clink, 0.16, 0.49, 0.56, 0.93)
  const drink = v.drinkAt === undefined ? -Infinity : now - v.drinkAt
  const lips = pulse(drink, vodkaMs(790), vodkaMs(1310), vodkaMs(2040), vodkaMs(2380))
  const tilt = pulse(drink, vodkaMs(1295), vodkaMs(2090), vodkaMs(2110), vodkaMs(2280))
  const fill = step(0.425, 0.624, pour) * (1 - step(VODKA_SWALLOW_MS - vodkaMs(405), VODKA_SWALLOW_MS + vodkaMs(405), drink))
  const grip = cardStroke(vodkaMs(12), vodkaMs(258), age) * cardStroke(0, vodkaMs(184), lowered - now)
  const reach = cardStroke(0, vodkaMs(250), age) * cardStroke(0, SHOT_CONTACT_MS, lowered - now)
  const phase = (now - (event?.started ?? now)) * 0.001
  return { pour, rise, lift, toastRise, contact, lips, tilt, fill, grip, reach, phase }
}
type Shot = NonNullable<ReturnType<typeof shotFrame>>

// The palm, glass centre and curled fingers share one fixed grip.
function gripPose(target: Vector3, turn: Quaternion, reach: number, grip: number, gripRadius = 0.029): WristPose {
  const rotation = turn.clone().multiply(new Quaternion().setFromAxisAngle(up, Math.PI + 0.35))
  return {
    position: target.clone().sub(new Vector3(-gripRadius - 0.022, 0.017, -0.059).applyQuaternion(rotation)),
    rotation,
    scale: 1,
    reach,
    grip,
    gripRadius,
    gesture: 'beer',
    curl: 0,
    opening: 0,
  }
}

const rimRadius = 0.0295
const rimTube = 0.0015
const gripOffset = 0.06
// In the tilted rim's plane the two neighbours touch at azimuths
// atan(cos(tilt)) and pi - atan(cos(tilt)). Put both on real vertices
// of the 32-sided lip, nine segments apart, also present at full detail.
const rimContact = 7 * Math.PI / 32
const fourTilt = Math.acos(Math.tan(rimContact))
// For three seats the two contacts are six segments apart. Two seats
// have one contact on the line between their glass centres.
const triangleContact = 5 * Math.PI / 16
const triangleTilt = Math.acos(Math.tan(triangleContact) / Math.sqrt(3))
const lipSegments = 15

export function shotGlass(parent: Group, home: Vector3, lite: boolean) {
  const glass = new Group()
  glass.name = 'Shot glass'
  glass.position.copy(home)
  parent.add(glass)
  const n = lite ? 28 : 40
  const profile = [
    [0, -0.082],
    [0.025, -0.082],
    [0.026, -0.074],
    [rimRadius + rimTube, 0],
    [0.028, 0],
    [0.023, -0.067],
    [0, -0.067],
  ]
  const section = profile.map(([r, y]) => new Vector2(r, y))
  const inner = new Mesh(
    new LatheGeometry(section.slice(4), n),
    new MeshPhongMaterial({
      color: 0xcaeeff,
      opacity: 0.112,
      transparent: true,
      depthWrite: false,
      specular: 0xffffff,
      shininess: 71,
      flatShading: true,
    })
  )
  glass.add(inner)
  const setLiquid = shotLiquid(glass, lite)
  const wall = new Mesh(new LatheGeometry(section.slice(0, 5), n), glassWall())
  // Match the liquid's sort depth, including when looking down at the rim.
  for (const layer of [inner, wall]) layer.geometry.boundingSphere = new Sphere(new Vector3(0, -.041, 0), .053)
  glass.add(wall)
  const trim = new MeshPhongMaterial({ color: 0xf9dc98, specular: 0xfffef3, shininess: 42 })
  let lip!: Mesh
  for (const [r, y] of [
    [rimRadius, 0],
    [0.0255, -0.076],
  ]) {
    const ring = new Mesh(new TorusGeometry(r, rimTube, y ? 5 : lipSegments, y ? n : lite ? 32 : 64), trim)
    if (!y) {
      lip = ring
      ring.name = 'Shot rim'
      ring.rotation.z = rimContact - gripOffset
    }
    ring.rotation.x = Math.PI / 2
    ring.position.y = y
    glass.add(ring)
  }
  const shadow = new Mesh(
    new CylinderGeometry(0.034, 0.034, 0.0003, n),
    new MeshBasicMaterial({ color: 0x100c09, opacity: 0.43, transparent: true, depthWrite: false })
  )
  shadow.position.copy(home).y -= 0.0816
  parent.add(shadow)
  // Contact is in world space, independently of seat yaw.
  const contact = new Vector3(0, 1.116, 0)
  const clink = { axis: new Vector3(1, 0, 0), tilt: 0, swivel: 0, depth: 0.033 }
  function pose(
    event: SeatGesture | undefined,
    f: Shot | undefined,
    getMouth: () => Vector3,
    camera?: PerspectiveCamera
  ) {
    const fill = f?.fill ?? (event?.shotFull === false ? 0 : 1)
    glass.position.copy(home)
    glass.quaternion.identity()
    shadow.visible = !f?.lift
    if (!f?.reach || f.pour < 1) {
      setLiquid(fill)
      return
    }
    const { lift, lips, tilt } = f
    // Breathing, a slight settling of the wrist and the carriage sway.
    // Keep the rim constraints exact at both clink and sip.
    const beat = f.phase + 0.89 * parent.position.x + parent.position.z
    const sway = Math.sin(beat * 1.61) + 0.27 * Math.sin(beat * 3.83 + 0.51)
    const target = new Vector3(
      -0.153 + 0.009 * sway,
      1.066 + 0.104 * f.toastRise + 0.008 * Math.cos(beat * 1.73 - 0.42),
      0.474 + 0.012 * Math.sin(beat * 1.09)
    )
    if (f.contact) target.lerp(parent.worldToLocal(contact.clone()), f.contact)
    const rotation = glass.quaternion.setFromAxisAngle(xAxis, -0.307 * lips - 1.333 * tilt)
    if (f.contact) rotation.setFromAxisAngle(clink.axis, clink.tilt * f.contact)
    const mouth = camera ? new Vector3() : getMouth()
    if (camera) {
      // Keep the near rim just below the eye even in a narrow portrait view.
      mouth.set(0, -0.072, -0.135)
      parent.worldToLocal(camera.localToWorld(mouth))
      mouth.z = Math.max(0.116, mouth.z)
      const relative = parent.getWorldQuaternion(new Quaternion()).invert().multiply(camera.quaternion)
      relative.multiply(new Quaternion().setFromAxisAngle(up, Math.PI))
      // The glass follows the lips in position. A spectator turning the
      // camera does not turn the glass upside down in the passenger's hand.
      // Only yaw follows a glance. Pitch and roll would tip a full glass
      // before its rim reached the lips.
      const forward = new Vector3(0, 0, 1).applyQuaternion(relative)
      rotation.premultiply(new Quaternion().setFromAxisAngle(up, 0.22 * lips * Math.atan2(forward.x, forward.z)))
    }
    const rim = new Vector3(0, 0, 0.03).applyQuaternion(rotation).add(mouth)
    glass.position.lerp(target, lift).lerp(rim, lips)
    glass.position.y += 0.027 * Math.sin(lift * Math.PI) + 0.022 * Math.sin(lips * Math.PI)
    glass.position.x -= 0.015 * Math.sin(Math.PI * lift) + 0.012 * Math.sin(Math.PI * f.contact)
    // A round glass can turn about its own axis while keeping both the rim
    // and liquid level fixed. Approach from the side with a neutral wrist,
    // then roll the forearm as the base of the glass is raised.
    const salute = (0.12 + 0.038 * sway) * lift * (1 - f.contact) + clink.swivel * f.contact
    rotation.multiply(new Quaternion().setFromAxisAngle(up, salute * (1 - lips) + 1.04 * lips * (1 - tilt)))
    setLiquid(fill)
    const gripDrop = clink.depth * f.contact
    const hold = new Vector3(0, -0.042 - gripDrop, 0).applyQuaternion(rotation).add(glass.position)
    const wrist = gripPose(hold, rotation, f.reach, f.grip)
    wrist.gripDrop = gripDrop
    return wrist
  }
  return { home, contact, clink, pose, glass, lip }
}

type Place = { root: Group; shot: ReturnType<typeof shotGlass> | null }
type Player = { id: string }
export function drinks(scene: Scene, lite: boolean, seats: Place[]) {
  const bottle = vodkaBottle(lite)
  const stream = new Mesh(
    new CylinderGeometry(0.003, 0.004, 1, 7),
    new MeshPhongMaterial({ color: 0xc9f0ff, transparent: true, opacity: 0.8, shininess: 85 })
  )
  stream.name = 'Pour'
  scene.add(bottle.root, stream)
  const wrists = new Map<number, WristPose>()
  const homes = seats.map((s) => s.root.localToWorld(s.shot!.home.clone()))
  function pour(i: number, t: number, helper: number) {
    const seat = seats[i].root
    const target = homes[i]
    // A window passenger passes the bottle across the long table for
    // someone on the aisle. Both wrists meet at the same transfer point.
    const aisle = helper >= 0
    const side = Math.sign(seat.position.z)
    const pass = aisle ? pulse(t, 0.098, 0.236, 0.805, 0.91) : 0
    const lift = pulse(t, aisle ? 0.237 : 0.19, 0.418, 0.64, 0.805)
    const tip = pulse(t, 0.32, 0.443, 0.62, 0.728)
    const exchange = new Vector3(-0.026, 0.898, 0.405 * side)
    const start = rest.clone().lerp(exchange, pass)
    start.y += 0.102 * Math.sin(pass * Math.PI)
    start.z += 0.083 * side * Math.sin(pass * Math.PI)
    // Pour by rolling the forearm about its long axis. In each passenger's
    // own frame the bottle base swings out to their right, away from cards.
    const way = new Vector3(0.915, 0, -0.404).normalize().applyQuaternion(seat.quaternion)
    // Rotate about the opening, then recover the base. Aim the stream
    // into the glass instead of moving a detached pouring effect.
    const angle = (2.06 + 0.018 * Math.sin((t - 0.44) * 41)) * tip
    const neck = up.clone().multiplyScalar(Math.cos(angle)).addScaledVector(way, Math.sin(angle))
    bottle.root.quaternion.setFromUnitVectors(up, neck)
    const lip = target.clone().addScaledVector(up, 0.17)
    bottle.root.position.copy(start).lerp(lip.addScaledVector(neck, -0.317), lift)
    bottle.root.position.y += 0.142 * Math.sin(lift * Math.PI)
    stream.visible = t >= STREAM_START && t < 0.635
    if (stream.visible) {
      const spout = bottle.root.position.clone().addScaledVector(neck, 0.317)
      const end = target.clone().addScaledVector(up, -0.063 + 0.054 * step(0.425, 0.624, t))
      stream.position.copy(spout).lerp(end, 0.5)
      stream.scale.y = spout.distanceTo(end)
      stream.quaternion.setFromUnitVectors(up, end.sub(spout).normalize())
    }
    const hold = (j: number, reach: number, grip: number, height: number, stand: number) => {
      if (j < 0 || !reach) return
      const root = seats[j].root
      // The receiver reaches towards the exchange point, never across
      // the helper's chest to chase a bottle at the far end of the table.
      const base = !aisle
        ? bottle.root.position.clone()
        : j === helper
          ? start.clone()
          : exchange.clone().add(bottle.root.position).sub(start)
      const handing = j === helper
      const axis = handing ? up : neck
      const hand = root.worldToLocal(base.addScaledVector(axis, height))
      if (handing) {
        // Keep the free palm nearby between handoffs. Move clear of the
        // bottle before it tips, then reach up to catch the lower body.
        const wait = pulse(t, 0.24, 0.392, 0.628, 0.803)
        hand.lerp(new Vector3(-0.29, 0.901 + 0.011 * Math.cos(18 * t), 0.414), wait)
      }
      const q = new Quaternion().setFromUnitVectors(up, axis.clone().applyQuaternion(root.quaternion.clone().invert()))
      // The cylinder can swivel within the fingers. Approach from our
      // own shoulder, not from the same world direction at every seat.
      const swivel = Math.atan2(hand.x + 0.218, Math.max(0.2, hand.z - 0.066))
      q.multiply(new Quaternion().setFromAxisAngle(up, (0.88 * swivel - 0.126) * (handing ? 1 : 1 - tip)))
      const pose = gripPose(hand, q, reach, grip, handing ? 0.047 : 0.016)
      pose.stand = stand
      wrists.set(j, pose)
    }
    const a = aisle ? 0.23 : 0.18
    hold(i, pulse(t, aisle ? 0.079 : 0, a, 0.805, aisle ? 0.941 : 1), pulse(t, a - 0.083, a, 0.81, 0.899), 0.257,
      pourRise(t, aisle))
    if (aisle) {
      hold(
        helper,
        pulse(t, 0, 0.097, 0.913, 1),
        pulse(t, 0.025, 0.095, 0.236, 0.307) + pulse(t, 0.724, 0.8, 0.913, 0.974),
        0.114,
        pulse(t, 0, 0.077, 0.913, 1) * (1 - 0.36 * pulse(t, 0.235, 0.44, 0.563, 0.8))
      )
    }
  }
  function frame(
    players: Player[],
    read: (id: string) => SeatGesture | undefined,
    now: number,
    enabled: boolean,
    remaining = VODKA_SHOTS
  ) {
    wrists.clear()
    bottle.root.position.copy(rest)
    bottle.root.rotation.set(0, 0, 0)
    stream.visible = false
    const clinking: number[] = []
    let clink: number | undefined
    if (enabled)
      players.forEach(({ id }, i) => {
        const e = read(id),
          v = e?.vodka
        if (!v || e?.cancelled || now >= v.endAt) return
        // The server reserves each shot once. Visually it leaves the
        // bottle only as the stream reaches the glass, including in a queue.
        const t = pourPhase(v, now)
        remaining += 1 - step(0.425, 0.624, t)
        if (t > 0 && t < 1)
          pour(
            i,
            t,
            players.findIndex((p) => p.id === v.helperId)
          )
        if (v.clinkAt !== undefined && now >= v.clinkAt && now < v.clinkAt + TOAST_CLINK_MS) {
          clinking.push(i)
          clink = v.clinkAt
        }
      })
    bottle.fill(clamp(remaining / VODKA_SHOTS, 0, 1))
    if (clinking.length) {
      const center = new Vector3()
      for (const i of clinking) center.add(seats[i].root.position)
      center.divideScalar(clinking.length)
      // The four torsos lean toward the middle, even for a two-person toast.
      // Keep the contact within both forearms' reach on either diagonal.
      center.x *= clinking.length === 2 ? 0.46 : 0.22
      center.z *= clinking.length === 2 ? 0.28 : 0.12
      center.y = 1.116
      // Only the rims meet. Tilting each glass inward shortens the
      // projected diameter along the line between neighbouring centres.
      const four = clinking.length === 4
      const pair = clinking.length === 2
      const sameBench = pair && seats[clinking[0]].root.position.z === seats[clinking[1]].root.position.z
      const clinkTilt = four ? fourTilt : pair ? (sameBench ? 0.49 : 0.45) : triangleTilt
      const bearing = four ? rimContact : pair ? Math.PI / 2 : triangleContact
      const gap = Math.sin(Math.PI / clinking.length)
      // Project the centreline of the lip. Its round cross section
      // contributes the same thickness in every direction.
      const slope = Math.asin(gap * Math.sin(clinkTilt))
      const extent = rimRadius * Math.cos(slope) + rimTube * Math.cos(slope - 2 * Math.PI / lipSegments)
      const radius = clinking.length < 2 ? 0 : extent / gap
      clinking.sort((a, b) => seats[a].root.rotation.y - seats[b].root.rotation.y)
      // Rotate the polygon as a whole to put each base on its own
      // passenger's side, including two people on the same bench.
      let x = 0, z = 0
      clinking.forEach((i, j) => {
        const seat = seats[i].root.position
        const a = Math.atan2(seat.x - center.x, seat.z - center.z) - (2 * Math.PI * j) / clinking.length
        x += Math.sin(a)
        z += Math.cos(a)
      })
      // With four right hands, rotate the square towards the thumb side.
      // This leaves room for the elbows without twisting the wrists back.
      const angle = Math.atan2(x, z) + (four ? 0.33 : pair ? 0.24 : 0.29)
      clinking.forEach((i, j) => {
        const a = angle + (2 * Math.PI * j) / clinking.length
        const shot = seats[i].shot!
        shot.contact.set(radius * Math.sin(a), 0, radius * Math.cos(a)).add(center)
        shot.clink.tilt = clinkTilt
        const { axis } = shot.clink
        axis.set(-Math.cos(a), 0, Math.sin(a)).applyQuaternion(seats[i].root.quaternion.clone().invert())
        // Align all four grips to their own radius, with the index fingers
        // just outside the next palm. Seat yaw alone puts two hands across
        // each other's path even when the rims themselves are tangent.
        shot.clink.swivel = four
          ? -Math.atan2(axis.z, axis.x) - gripOffset
          : clamp(-0.74 * axis.z, pair ? 0.11 : 0.08, 0.6)
        shot.clink.depth = four ? 0.033 : 0.04
        // Clock only the circular trim, independently of the grip. Its
        // actual vertices now hit the same spot even with different yaws.
        shot.lip.rotation.z = bearing + Math.atan2(axis.z, axis.x) + shot.clink.swivel
      })
    }
    return clinking.length >= 2 ? clink : undefined
  }
  return { frame, wrists, bottle: bottle.root }
}
