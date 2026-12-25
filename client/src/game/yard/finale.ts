import { Group, Vector3, type PerspectiveCamera } from 'three'
import { Blocks, clamp, rad } from './mesh.js'
import { man, neutral } from './men.js'
import { finaleTime } from './seats.js'

const ease = (a: number, b: number, t: number) => {
  const x = clamp((t - a) / (b - a), 0, 1)
  return x * x * (3 - 2 * x)
}

const dropStart = 0.365
const contact = 0.655

export function jesterHat(fur: boolean) {
  const root = new Group()
  root.name = 'Jester hat'
  const red = 0xcb2639,
    blue = 0x304692,
    gold = 0xffb835
  const rim = new Blocks()
  // Wrap the forehead with a stepped velvet band and gold piping.
  for (let i = 0; i < 32; i++) {
    const a = (2 * Math.PI * i) / 32
    rim.frame(0.11 * Math.sin(a), 0.118 * Math.cos(a) - 0.006, a)
    rim.box(0, 0.01, 0, 0.024, 0.044, 0.023, i % 8 < 4 ? red : blue)
    for (const y of [-0.012, 0.03]) rim.box(0, y, 0, 0.025, 0.009, 0.029, gold)
    if (i % 2 === 0) {
      rim.box(0, 0.009, 0.013, 0.012, 0.012, 0.008, 0xffcb49)
      rim.box(0, 0.009, 0.015, 0.006, 0.02, 0.006, 0xffe691)
    }
  }
  rim.frame(0, -0.006)
  for (let i = 0; i < 6; i++) {
    const w = 0.211 - i * 0.022
    rim.box(0, 0.031 + i * 0.011, 0, w, 0.014, w * 0.63, blue)
    rim.box(0, 0.031 + i * 0.011, 0, w * 0.64, 0.0141, w * 1.04, red)
  }
  root.add(rim.mesh('Velvet band'))
  const tails = [-1, 0, 1].map((side) => {
    const tail = new Blocks()
    for (let i = 0; i <= 17; i++) {
      const u = i / 17,
        w = 0.099 - 0.08 * u
      const x = side ? side * (0.053 + 0.149 * u) : 0.055 * u
      const y = side ? 0.048 + 0.315 * u - 0.314 * u * u : 0.055 + 0.268 * u - 0.202 * u * u
      const z = side ? -0.014 + 0.038 * u : -0.021 + 0.102 * u
      tail.box(x, y, z, w, w * 0.9, w, side === 0 ? 0xe99d22 : side < 0 ? red : blue)
      if (i === 17) {
        tail.box(x, y - 0.012, z, 0.012, 0.027, 0.012, 0xaf6921)
        tail.box(x, y - 0.031, z, 0.036, 0.027, 0.035, gold)
        tail.box(x, y - 0.031, z, 0.027, 0.039, 0.025, gold)
        tail.box(x - 0.006, y - 0.026, z + 0.018, 0.011, 0.01, 0.004, 0xfff29f)
        tail.box(x, y - 0.043, z + 0.015, 0.004, 0.012, 0.005, 0x96511b)
      }
    }
    const mesh = tail.mesh('Bell')
    root.add(mesh)
    return mesh
  })
  if (fur) root.scale.set(1.23, 1.03, 1.23)
  function pose(t: number) {
    const fall = clamp((t - dropStart) / (contact - dropStart), 0, 1)
    const impact = Math.max(0, t - contact)
    const bounce = Math.exp(-impact * 15) * Math.sin(impact * 55)
    root.visible = fall > 0
    root.position.y = (fur ? 0.132 : 0.079) + 0.355 * (1 - fall * (0.5 + 0.5 * fall)) + Math.abs(bounce) * 0.034
    root.rotation.z = 0.36 * (1 - fall) - 0.108 * bounce
    root.rotation.y = -0.45 * (1 - fall)
    tails.forEach((tail, i) => (tail.rotation.z = bounce * (i === 0 ? -0.2 : 0.2)))
  }
  pose(0)
  return { root, pose }
}

// Track the actual seat, including the player's own seat and diagonal benches.
// The local full actor is hidden until the camera is clear of its head.
export function finale(
  camera: PerspectiveCamera,
  actor: ReturnType<typeof man>,
  self: boolean,
  start: number,
  speed: number
) {
  const hat = jesterHat(actor.root.name === 'M03')
  actor.head.add(hat.root)
  const from = camera.position.clone(),
    orientation = camera.quaternion.clone(),
    fov = camera.fov
  const front = new Vector3(0, 0, 1).applyQuaternion(actor.root.quaternion)
  const side = new Vector3(1, 0, 0).applyQuaternion(actor.root.quaternion)
  const focus = actor.root.position.clone().addScaledVector(front, 0.053)
  focus.y = actor.height + (actor.root.name === 'M03' ? 0.073 : 0.052)
  const length = finaleTime(speed)
  function frame(now: number, settled = false) {
    const t = settled ? 1 : clamp((now - start) / length, 0, 1)
    const travel = ease(0.1, 0.53, t)
    const turn = ease(self ? 0.19 : 0.1, 0.49, t)
    const approach = ease(0.43, 1, t)
    // Leave the lower 40% of the very same viewport for the results.
    // Reframe gradually after the bells have settled, even on a portrait screen.
    const reframe = ease(0.76, 1, t)
    const span = Math.max(0.65 + 0.405 * reframe, 0.62 / camera.aspect)
    const distance = span / (2 * Math.tan(21 * rad))
    const end = focus
      .clone()
      .addScaledVector(front, Math.min(0.95, distance) + 0.043 * (1 - approach))
      .addScaledVector(side, 0.091 - 0.07 * approach)
    end.y -= 0.036
    const lift = Math.sin(travel * Math.PI)
    camera.position.lerpVectors(from, end, travel).addScaledVector(side, lift * (self ? 0.294 : 0.12))
    camera.position.y += lift * (self ? 0.45 : 0.185)
    const finalFov = (2 * Math.atan(span / (2 * Math.min(0.95, distance)))) / rad
    camera.fov = fov + (finalFov - fov) * travel
    camera.setViewOffset(camera.aspect, 1, 0, 0.175 * reframe, camera.aspect, 1)
    camera.lookAt(focus)
    camera.quaternion.slerp(orientation, 1 - turn)
    camera.updateMatrixWorld()
    actor.root.visible = !self || travel > 0.255
    if (t > 0.1) {
      const nod = Math.max(0, t - contact)
      const dip = Math.sin(nod * 40) * Math.exp(-nod * 13)
      const head = { ...neutral, pitch: -17 + 19 * ease(0.1, 0.45, t) - 12 * dip - 6 * approach, roll: 4 * approach }
      actor.pose(head, head, 0, settled ? 0 : now / 1000, 0, true)
      if (nod > 0 && nod < 0.041) actor.eyes.visible = false
    }
    hat.pose(t)
    return t
  }
  return { frame }
}
