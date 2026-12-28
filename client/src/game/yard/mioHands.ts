import {
  Box3,
  BufferAttribute,
  BufferGeometry,
  Color,
  DataTexture,
  DoubleSide,
  DynamicDrawUsage,
  Group,
  LinearFilter,
  MathUtils,
  Mesh,
  MeshBasicMaterial,
  MeshPhongMaterial,
  PlaneGeometry,
  Quaternion,
  Sphere,
  Vector3,
} from 'three'
import { unzlibSync } from 'three/addons/libs/fflate.module.js'
import { milltinaHand } from './mioHandData.js'
import { palmSeam } from './skin.js'
import type { WristPose } from './throw.js'

const { smoothstep, lerp, clamp } = MathUtils
const X = new Vector3(1, 0, 0),
  Y = new Vector3(0, 1, 0),
  Z = new Vector3(0, 0, 1)
const forward = new Vector3(0, 0, -1)
const radians = Math.PI / 180
type Colour = { skin: number; flush: number }
type Point = [number, number, number]
const span = 40
const mm = (x: number, y: number, z: number) => new Vector3(x, y, z).multiplyScalar(0.001)

// Milltina_Body is a static T-pose. Locate each knuckle, PIP, DIP and tip
// in the GLB's millimetre coordinates. The thumb has a mobile metacarpal.
const paths: Point[][] = [
  [
    [735, 1551, 20],
    [769, 1542, 33],
    [793, 1534, 50],
    [811, 1530, 61],
  ],
  [
    [793, 1565, 14],
    [828, 1562, 20],
    [853, 1560, 25],
    [872, 1560, 27],
  ],
  [
    [796, 1570, -7],
    [835, 1567, -6],
    [862, 1566, -6],
    [885, 1565, -6],
  ],
  [
    [792, 1565, -24],
    [829, 1562, -29],
    [853, 1560, -32],
    [873, 1560, -34],
  ],
  [
    [784, 1556, -41],
    [813, 1551, -46],
    [832, 1548, -51],
    [848, 1547, -53],
  ],
]
const ref = paths.map((path) => path.map(([x, y, z]) => new Vector3(-z - 11, y - 1562, 728 - x)))
const lengths = ref.map((path) => path.slice(1).map((p, j) => p.distanceTo(path[j]) * 0.00081))
const roots = [mm(-21, 14, -13), mm(-23.4, 19, -52), mm(-7.6, 20, -55), mm(8.7, 19, -51), mm(23, 19, -44)]
const widths = [7.6, 6.7, 7.1, 6.6, 5.4]

function readHand() {
  const packed = unzlibSync(Uint8Array.from(atob(milltinaHand), (c) => c.charCodeAt(0)))
  const data = new DataView(packed.buffer, packed.byteOffset, packed.byteLength)
  const count = data.getUint16(0, true)
  let offset = 2
  // Keep the five proximal rings in the order expected by the common
  // Hermite cuff solver. Their distal rim is stitched to the GLB cut.
  const points = Array.from({ length: 5 * span }, (_, i) => {
    const a = 2 * Math.PI * (i / span - 0.2)
    return {
      rest: mm(25 * Math.sin(a), 20 + 15 * Math.cos(a), 45 - 9 * Math.floor(i / span)),
      id: -1,
      u: 0,
      v: 0,
      at: 0,
      weight: 0,
      nail: false,
    }
  })
  for (let k = 0; k < count; k++, offset += 7) {
    const x = data.getInt16(offset, true) / 20,
      y = data.getInt16(offset + 2, true) / 20
    const z = data.getInt16(offset + 4, true) / 20,
      nail = !!data.getUint8(offset + 6)
    const p = new Vector3(-z - 11, y - 1562, 728 - x)
    const rest = mm(p.x * 0.773, 20 + p.y * 0.7, p.z * 0.8)
    // Closest point on a bone, with signed transverse offsets. Use the
    // finger axis for projection so the nail and pad stay on one link.
    let id = 0,
      at = 0,
      u = 0,
      v = 0,
      best = Infinity
    for (const [i, path] of ref.entries()) {
      if (i === 0 && (z < 10 || y > 1560)) continue
      for (let j = 0; j < 3; j++) {
        const axis = path[j + 1].clone().sub(path[j])
        const d = p.clone().sub(path[j])
        const t = d.dot(axis) / axis.lengthSq()
        const distance = d
          .clone()
          .addScaledVector(axis, -clamp(t, 0, 1))
          .lengthSq()
        if (distance >= best) continue
        best = distance
        id = i
        at = j + (j === 0 ? Math.min(t, 1) : j === 2 ? Math.max(t, 0) : clamp(t, 0, 1))
        const inv = new Quaternion().setFromUnitVectors(axis.normalize(), forward)
        d.applyQuaternion(inv)
        u = d.x * 0.000755
        v = d.y * 0.00075
      }
    }
    const weight = id ? smoothstep(at, -0.52, 0.38) : smoothstep(at, 0.08, 1.08) * smoothstep(z, 11, 26)
    points.push({ rest, id, u, v, at, weight, nail })
  }
  const indices = new Uint16Array((data.byteLength - offset) / 2)
  for (let i = 0; i < indices.length; i++) indices[i] = data.getUint16(offset + 2 * i, true)
  const neighbours = points.map(() => new Set<number>())
  for (let i = 0; i < indices.length; i += 3) {
    const a = indices[i],
      b = indices[i + 1],
      c = indices[i + 2]
    neighbours[a].add(b).add(c)
    neighbours[b].add(a).add(c)
    neighbours[c].add(a).add(b)
  }
  // Soften the transition from the thumb metacarpal into the palm.
  // Cache only the small patch around the joint and leave the nail,
  // fingertip and sleeve boundary under direct control of their bones.
  const saddle = points.flatMap(({ id, rest, at }, i) => {
    const strength =
      id < 0
        ? 0
        : smoothstep(-rest.x, 0.011, 0.026) *
          smoothstep(-rest.z, 0.003, 0.016) *
          (id === 0 ? 1 - smoothstep(at, 1.28, 1.91) : 1 - smoothstep(at, -0.16, 0.32))
    return strength > 0 && neighbours[i].size ? [{ i, strength, ring: [...neighbours[i]] }] : []
  })
  return { points, indices, neighbours, saddle }
}
let source: ReturnType<typeof readHand> | undefined
function group(name: string, parent?: Group) {
  const g = new Group()
  g.name = name
  parent?.add(g)
  return g
}

function handMesh(p: Colour, name: string, parent?: Group) {
  const { points, indices, neighbours, saddle } = (source ??= readHand())
  const geo = new BufferGeometry()
  geo.setIndex(new BufferAttribute(indices, 1))
  const pos = new BufferAttribute(new Float32Array(3 * points.length), 3).setUsage(DynamicDrawUsage)
  const rgb = new BufferAttribute(new Float32Array(3 * points.length), 3)
  const base = new Color(p.skin),
    blush = new Color(p.flush),
    c = new Color(),
    nailTip = new Color(0xffede6)
  for (const [i, pt] of points.entries()) {
    const t = Math.max(0, pt.at)
    const joint = Math.exp(-((Math.sin(Math.PI * t) * 2.1) ** 2))
    if (pt.nail) c.setHex(0xf4b9bf).lerp(nailTip, smoothstep(t, 2.77, 3))
    else c.copy(base).lerp(blush, pt.id < 0 ? 0 : 0.04 + pt.weight * (0.09 * joint + 0.19 * smoothstep(t, 1.9, 3)))
    rgb.setXYZ(i, c.r, c.g, c.b)
  }
  geo.setAttribute('position', pos)
  geo.setAttribute('color', rgb)
  geo.boundingSphere = new Sphere(mm(0, 18, -38), 0.21)
  const skin = new Mesh(
    geo,
    new MeshPhongMaterial({ vertexColors: true, side: DoubleSide, specular: 0x1b1115, shininess: 27 })
  )
  skin.name = name
  parent?.add(skin)
  const palm = new Group()
  const digits = roots.map((_, i) => ['Knuckle ', 'Middle joint ', 'Fingertip '].map((key) => group(key + i, parent)))
  const target = new Vector3(),
    v = new Vector3(),
    q = new Quaternion()
  const patch = new Float32Array(3 * saddle.length)
  // Rotate each cross section around the bisector near a joint. This
  // keeps fingers round even when the last two links fold into the palm.
  function skinPose() {
    for (let i = 0; i < points.length; i++) {
      const pt = points[i]
      v.copy(pt.rest).applyQuaternion(palm.quaternion).add(palm.position)
      if (pt.weight) {
        const chain = digits[pt.id]
        const j = clamp(Math.floor(pt.at), 0, 2)
        const bone = chain[j],
          t = pt.at - j
        q.copy(bone.quaternion)
        const sign = t < 0.5 ? -1 : 1
        const adjacent = chain[j + sign]
        if (adjacent) {
          const d = Math.min(t, 1 - t) * bone.scale.z
          q.slerp(adjacent.quaternion, 0.5 * (1 - smoothstep(d, 0, 0.008)))
        }
        target.set(pt.u, pt.v, 0).applyQuaternion(q).add(bone.position)
        target.addScaledVector(forwardVector(bone.quaternion), t * bone.scale.z)
        v.lerp(target, pt.weight)
      }
      pos.setXYZ(i, v.x, v.y, v.z)
    }
    for (let pass = 0; pass < 5; pass++) {
      for (let k = 0; k < saddle.length; k++) {
        const { i, ring, strength } = saddle[k]
        target.set(0, 0, 0)
        for (const j of ring) target.add(v.fromBufferAttribute(pos, j))
        v.fromBufferAttribute(pos, i).lerp(target.multiplyScalar(1 / ring.length), 0.54 * strength)
        v.toArray(patch, k * 3)
      }
      for (let k = 0; k < saddle.length; k++) {
        pos.setXYZ(saddle[k].i, patch[3 * k], patch[3 * k + 1], patch[3 * k + 2])
      }
    }
  }
  const direction = new Vector3()
  function forwardVector(q: Quaternion) {
    return direction.copy(forward).applyQuaternion(q)
  }
  function finish() {
    pos.needsUpdate = true
    geo.computeVertexNormals()
    if (geo.boundingBox) geo.computeBoundingBox()
  }
  return { skin, digits, pos, palm, points, neighbours, skinPose, finish }
}

// A free hand turns around the centre of the palm. A grasp turns around
// the prop instead. All anchors below are in millimetres in wrist space.
const thumb = {
  rest: [
    [-35, 10, -34],
    [-46, 10, -54],
    [-52, 10, -70],
  ],
  like: [
    [-12, 65, -20],
    [-13, 85, -24],
    [-14, 104, -25],
  ],
  middle: [
    [-36, -6, -29],
    [-27, -27, -37],
    [-8, -37, -39],
  ],
  smoke: [
    [-26, 54, -38],
    [-46, 44, -49],
    [-55, 28, -61],
  ],
  tea: [
    [-31, 61, -37],
    [-48, 60, -53],
    [-57, 55.25, -69],
  ],
}
const relax = [
  [2, 9, 16],
  [3, 9, 17],
  [2, 9, 18],
  [1, 8, 17],
]
const fold = [79, 167, 229]
// Pass the first two fingers through the metal loop. The other
// two support its lower return instead of passing through the wire.
const tea: Point[][] = [
  [
    [-31, 41, -85],
    [-53, 41.8, -83],
    [-66, 42.8, -69],
  ],
  [
    [-32, 24, -82],
    [-53, 22, -76.2],
    [-65, 22, -65],
  ],
  [
    [-30, 8, -83],
    [-52, 8, -81],
    [-62, 8, -68],
  ],
  [
    [-25, -8, -72],
    [-40, -9, -78],
    [-53, -9, -74],
  ],
]
const filter = [
  [6, 17, 26],
  [8, 20, 29],
  [34, 83, 128],
  [44, 102, 141],
]

function wrapAngles(i: number, x: number, z: number, radius: number) {
  // For each phalanx solve the chord outside the cylinder. Allow for
  // pad thickness and the extra clearance needed across the first joint.
  return lengths[i].map((length, j) => {
    const d = Math.hypot(x, z)
    const r = radius + widths[i] * [1, 0.93, 0.68][j] + [4, 1.4, 0.4][j]
    const theta = Math.atan2(z, x) + Math.acos(clamp((d * d + r * r - length * length * 1e6) / (2 * d * r), -1, 1))
    const dx = r * Math.cos(theta),
      dz = r * Math.sin(theta)
    const angle = Math.atan2(x - dx, dz - z) / radians
    x = dx
    z = dz
    return angle
  })
}

export function mioPlayingHand(p: Colour) {
  const wrist = group('RightWrist')
  const fingers = group('Fingers', wrist)
  const { skin, digits, palm, pos, points, skinPose, finish } = handMesh(p, 'Palm', fingers)
  const previous = new Vector3(),
    next = new Vector3(),
    delta = new Vector3()
  const twist = new Quaternion(),
    turn = new Quaternion()
  let restY = 0

  function bend(motion?: WristPose) {
    const g = motion?.grip ?? 0,
      c = motion?.curl ?? 0
    const kind = motion?.gesture,
      opening = (motion?.opening ?? 0) * 1000
    const smoke = kind === 'smoke',
      mug = kind === 'tea'
    const cylinder = kind === 'beer' || kind === 'knife'
    const radius = (motion?.gripRadius ?? 0.033) * 1000
    const taper = (motion?.rimDrop ?? 0) * 66
    const cx = motion?.gripRadius ? -radius - 22 : -54
    const cz = motion?.gripRadius ? -59 : -53
    const angle = kind === 'middle' ? 0 : (-Math.PI / 2) * g
    palm.rotation.z = angle + 0.78 * c
    const advance = smoke ? 15 : mug ? 10 : cylinder ? 6 : 0
    const side = cylinder ? -7 : mug ? -8 : smoke ? -4 : 0
    palm.position.set(
      0.02 * Math.sin(palm.rotation.z) + side * 0.001 * g + 0.011 * c,
      0.02 * (1 - Math.cos(palm.rotation.z)) + 0.005 * g,
      -0.001 * advance * g - 0.02 * c
    )
    fingers.position.y = restY * (1 - g - c)
    for (let i = 0; i < 5; i++) {
      previous.copy(roots[i]).applyQuaternion(palm.quaternion).add(palm.position)
      const flexion = !i
        ? undefined
        : cylinder
          ? wrapAngles(i, roots[i].y * 1000 - 20 + side - cx, -roots[i].z * 1000 + advance + cz, radius - taper)
          : kind === 'middle' && i === 2
            ? [-2, 1, 4]
            : smoke
              ? filter[i - 1]
              : fold
      for (let j = 0; j < 3; j++) {
        const bone = digits[i][j]
        bone.position.copy(previous)
        const q = bone.quaternion
        if (!i) {
          const rest = thumb.rest[j]
          const goal = cylinder
            ? [
                [-28, 51, -24],
                [cx * 0.68, 48, cz + radius + 7],
                [cx - 10, 37, cz + radius + 5],
              ][j]
            : thumb[kind === 'like' || kind === 'middle' || kind === 'tea' || kind === 'smoke' ? kind : 'rest'][j]
          next.fromArray(rest).lerp(delta.fromArray(goal), g).multiplyScalar(0.001)
        } else {
          const splay = lerp([-5, -1, 3, 7][i - 1], smoke ? [-3, -3, 2, 6][i - 1] : 0, g)
          const flex = lerp(relax[i - 1][j], flexion![j], g)
          q.setFromAxisAngle(X, -flex * radians).multiply(twist.setFromAxisAngle(Y, -splay * radians))
          q.premultiply(palm.quaternion)
          next.copy(forward).multiplyScalar(lengths[i][j]).applyQuaternion(q).add(previous)
          if (mug) next.lerp(delta.fromArray(tea[i - 1][j]).multiplyScalar(0.001), g)
          if (smoke && i < 3) {
            next.y = lerp(next.y, (i === 1 ? [52.6, 51.9, 47.5] : [32, 32.9, 35.6])[j] * 0.001, g)
          }
        }
        if (c) {
          // The selected packet has a fixed plane at x = -18. Follow its
          // thickness on both sides, including the opening before release.
          if (i < 2) {
            const edge = -18 + (i ? 1 : -1) * (opening + (i ? 6.5 : 6.9))
            delta.set(!i && !j ? edge - 5 : edge, 22, (i ? [-98, -117, -132] : [-69, -98, -126])[j])
          } else {
            delta.set([12, 20, 20][j] + (i - 2) * 10, [22, 6, -6][j] - (i - 2) * 3, [-91, -96, -85][j] + (i - 2) * 6)
          }
          next.lerp(delta.multiplyScalar(0.001), c)
        }
        bone.scale.z = next.distanceTo(previous)
        if (mug && i && g) {
          turn.setFromUnitVectors(forward, delta.subVectors(next, previous).normalize())
          q.copy(turn).multiply(twist.setFromAxisAngle(Z, angle))
        } else if (!i || c) {
          q.setFromUnitVectors(forward, delta.subVectors(next, previous).normalize())
          q.multiply(turn.setFromAxisAngle(Z, i ? 1.45 * c : 0.06 + 0.98 * g + 1.43 * c + angle * 0.66))
        }
        previous.copy(next)
      }
    }
    skinPose()
    for (let k = 5 * span; k < points.length; k++) {
      const { id } = points[k]
      const x = pos.getX(k) * 1000,
        y = pos.getY(k) * 1000,
        z = pos.getZ(k) * 1000
      if (c && z < -88) {
        const front = id === 0
        const edge = -18 + (front ? -1 : 1) * opening
        const contact = smoothstep(-z, 88, 102) * smoothstep(c, 0.68, 1)
        const limit = front ? Math.min(x, edge) : Math.max(x, edge)
        pos.setX(k, lerp(x, limit, contact) * 0.001)
      } else if (cylinder && g > 0.55) {
        const d = Math.hypot(x - cx, z - cz)
        const r =
          radius === 29
            ? 28.0 + (y - 15) * 0.066 - (motion?.rimDrop ?? 0) * 66
            : radius === 16
              ? 15
              : radius === 14
                ? 15.7 + 2.6 * smoothstep(y, 44, 52)
                : radius === 33
                  ? 34
                  : radius
        if (d < r + 3.5 + taper) {
          const ratio = lerp(
            1,
            (r + Math.max(0, d - r) * 0.18) / Math.max(0.001, d),
            smoothstep(g, 0.55, 0.985) * (1 - smoothstep(d, r + 1.6 + taper, r + 3.5 + taper))
          )
          pos.setXYZ(k, (cx + (x - cx) * ratio) * 0.001, y * 0.001, (cz + (z - cz) * ratio) * 0.001)
        }
      }
    }
    finish()
  }
  bend()
  restY = -new Box3().setFromObject(fingers, true).min.y
  fingers.position.y = restY
  return { wrist, fingers, bend, fitSleeve: palmSeam(skin, span, 0.86) }
}

// Project the relaxed hand once in wrist space. A soft alpha mask keeps
// the train's wood grain and the yard's painted table visible between digits.
export function mioHandShadow(fingers: Group) {
  const width = 80,
    height = 112,
    pitch = 0.0015
  const cx = -0.009,
    cz = -0.054
  const pixels = new Uint8Array(width * height * 4)
  const pos = (fingers.getObjectByName('Palm') as Mesh).geometry.attributes.position
  for (let i = 5 * span; i < pos.count; i++) {
    const lift = pos.getY(i) + fingers.position.y
    const intensity = 93 * (1 - smoothstep(lift, 0, 0.026))
    if (!intensity) continue
    const x = (pos.getX(i) - cx) / pitch + (width - 1) / 2
    const y = (cz - pos.getZ(i)) / pitch + (height - 1) / 2
    const r = (0.008 + 0.28 * lift) / pitch
    for (let v = Math.max(0, Math.ceil(y - r)); v <= Math.min(height - 1, y + r); v++) {
      for (let u = Math.max(0, Math.ceil(x - r)); u <= Math.min(width - 1, x + r); u++) {
        const k = 4 * (v * width + u) + 3
        const weight = Math.max(0, 1 - ((x - u) ** 2 + (y - v) ** 2) / (r * r))
        pixels[k] = Math.max(pixels[k], intensity * weight * weight)
      }
    }
  }
  const map = new DataTexture(pixels, width, height)
  map.magFilter = map.minFilter = LinearFilter
  map.needsUpdate = true
  const plane = new PlaneGeometry(width * pitch, height * pitch).rotateX(-Math.PI / 2).translate(cx, 0, cz)
  const shadow = new Mesh(plane, new MeshBasicMaterial({ map, transparent: true, depthWrite: false }))
  shadow.name = 'Contact shadow'
  return shadow
}

// Parallel-transport the dorsal normal around the paper edge. Both grips
// use the same five digits and the same continuous web as the free hand.
function hook(chain: Group[], base: Quaternion, targets: Point[], roll = 0) {
  const turn = base.clone()
  for (const [j, link] of chain.entries()) {
    const start = mm(...targets[j]),
      delta = mm(...targets[j + 1]).sub(start)
    link.position.copy(start)
    link.scale.z = delta.length()
    const previous = forward.clone().applyQuaternion(turn)
    turn.premultiply(new Quaternion().setFromUnitVectors(previous, delta.normalize()))
    link.quaternion.copy(turn).multiply(new Quaternion().setFromAxisAngle(Z, (roll * (j + 1)) / 3))
  }
}

export function mioOpponentGrip(p: Colour) {
  const { skin: hand, digits, palm, pos, points, skinPose, finish } = handMesh(p, 'Curled fingers')
  hand.scale.x = -1
  palm.rotation.x = Math.PI
  palm.position.set(-0.015, -0.037, -0.067)
  hook(
    digits[0],
    palm.quaternion,
    [
      [-35, -48, -54],
      [-34, -31, -32],
      [-22, -15, -19],
      [-11, 1, -11],
    ],
    1.12
  )
  for (let i = 1; i <= 4; i++) {
    const start = roots[i].clone().applyQuaternion(palm.quaternion).add(palm.position).multiplyScalar(1000)
    const x = start.x,
      last = [-16, -8, -9, -18][i - 1]
    hook(digits[i], palm.quaternion, [
      [x, start.y, start.z],
      [x + 5, -50, 13],
      [x + 10, last - 16, 16],
      [x + 13, last, 10],
    ])
  }
  skinPose()
  // Follow the outer faces of the fan as cards leave it. Move only
  // the pads, leaving the sleeve seam and the web under the fan intact.
  const base = new Float32Array(pos.count),
    weights = new Float32Array(pos.count)
  for (let i = 5 * span; i < points.length; i++) {
    const z = pos.getZ(i),
      sign = points[i].id === 0 ? -1 : 1
    const contact = smoothstep(pos.getY(i), -0.053, -0.033)
    const pad = Math.max(0, sign * z - 0.0072) * 0.86
    weights[i] = sign * contact
    base[i] = lerp(z, sign * pad, contact)
  }
  let previous = -1
  function pinchFan(depth: number) {
    if (depth === previous) return
    previous = depth
    for (let i = 5 * span; i < points.length; i++) pos.setZ(i, base[i] + weights[i] * (depth + 0.00028))
    finish()
  }
  pinchFan(0.0056)
  return { hand, pinchFan, fitSleeve: palmSeam(hand, span, 0.86) }
}

// The near fan is drawn in card widths. Keep the web below the packet,
// with the thumb in front and the four distal pads behind. Split only
// along shared edges so bending the thumb cannot open a crack.
export function mioFirstGrip(p: Colour) {
  const grip = group('Card grip')
  const { skin, digits, palm, pos, points, neighbours, skinPose, finish } = handMesh(p, 'Holding palm')
  palm.rotation.set(Math.PI / 2, 0, -0.55, 'ZXY')
  palm.position.set(-0.038, -0.067, 0.01)
  hook(
    digits[0],
    palm.quaternion,
    [
      [-48, -59, 0.5],
      [-31, -44, -13],
      [-9, -12, -12],
      [17, 2, -7],
    ],
    1.2
  )
  for (let i = 1; i <= 4; i++) {
    const start = roots[i].clone().applyQuaternion(palm.quaternion).add(palm.position).multiplyScalar(1000)
    const x = start.x,
      y = [32, 38, 25, 11][i - 1]
    hook(digits[i], palm.quaternion, [
      [x, start.y, start.z],
      [x + 12, y - 32, 21],
      [x + 17, y - 15, 12],
      [x + 20, y, 6],
    ])
  }
  skinPose()
  const front: number[] = []
  const room = new Float32Array(pos.count)
  for (let i = 0; i < pos.count; i++) {
    const pt = points[i]
    const x = pos.getX(i) * 10,
      y = pos.getY(i) * 10,
      z = -pos.getZ(i) * 10
    const opposition = smoothstep(-pt.rest.x, 0.012, 0.034) * (1 - smoothstep(pt.rest.y, 0.014, 0.028))
    const fold = pt.id === 0 ? Math.max(pt.weight, opposition) : opposition
    const contact = smoothstep(y, -0.7, -0.34)
    const depth = z + 0.37 * fold * (1 - pt.weight)
    const side = depth > 0 ? 1 : -1
    pos.setXYZ(i, x, y, side * Math.max(0.01, Math.abs(depth) - 0.042 * contact))
    room[i] = side * smoothstep(y, -0.74, -0.55)
    if (pt.id === 0 && pt.at > 1) front.push(i)
  }
  // Draw the thumb web under the bottom of the cards. Work on the actual
  // triangles spanning the pinch and ease their neighbours into the fold.
  const indices = skin.geometry.index!.array
  const sets: number[][] = [[], [], []]
  const web = new Set<number>()
  for (let i = 0; i < indices.length; i += 3) {
    const a = indices[i],
      b = indices[i + 1],
      c = indices[i + 2]
    const signs = Number(pos.getZ(a) > 0) + Number(pos.getZ(b) > 0) + Number(pos.getZ(c) > 0)
    if (signs && signs < 3) web.add(a).add(b).add(c)
    const y = Math.max(pos.getY(a), pos.getY(b), pos.getY(c))
    const part = y < -0.54 ? 0 : signs === 3 ? 2 : signs === 0 ? 1 : 0
    sets[part].push(a, b, c)
  }
  for (const i of web) {
    const y = pos.getY(i)
    if (y > -0.62) pos.setY(i, -0.62 + 0.094 * Math.tanh((y + 0.62) / 0.12))
  }
  // Relax the thumb saddle and transport its packet weights through
  // the same neighbours. Keep the nail, distal pad and cuff fixed.
  const blend = new Vector3(),
    sum = new Vector3()
  const previous = pos.clone(),
    weights = room.slice()
  for (let pass = 0; pass < 10; pass++) {
    previous.copyArray(pos.array)
    weights.set(room)
    for (let i = 5 * span; i < points.length; i++) {
      const t = smoothstep(-pos.getX(i), 0.13, 0.37) * smoothstep(-pos.getY(i), 0.18, 0.4)
      if (!t || !neighbours[i].size) continue
      sum.set(0, 0, 0)
      let spread = 0
      for (const j of neighbours[i]) {
        sum.add(blend.fromBufferAttribute(previous, j))
        spread += weights[j]
      }
      const inv = 1 / neighbours[i].size
      blend.fromBufferAttribute(previous, i).lerp(sum.multiplyScalar(inv), 0.56 * t)
      const low = web.has(i) || previous.getY(i) < -0.54
      pos.setXYZ(i, blend.x, low ? Math.min(-0.506, blend.y) : blend.y, blend.z)
      room[i] = lerp(weights[i], spread * inv, 0.56 * t)
    }
  }
  for (const [j, set] of sets.entries()) {
    if (!j) continue
    for (const i of set) {
      room[i] = j === 1 ? -1 : 1
      pos.setZ(i, room[i] * Math.max(0.01, room[i] * pos.getZ(i)))
    }
  }
  // Spread the pinch into the heel without shifting either contact face.
  const pads = new Set([...sets[1], ...sets[2]])
  for (let pass = 0; pass < 8; pass++) {
    weights.set(room)
    for (let i = 5 * span; i < points.length; i++) {
      if (pads.has(i) || !neighbours[i].size) continue
      let spread = 0
      for (const j of neighbours[i]) spread += weights[j]
      room[i] = lerp(weights[i], spread / neighbours[i].size, 0.62)
    }
  }
  const base = pos.array.slice()
  const step = new Vector3()
  const parts = sets.map((set, j) => {
    const ids = [...new Set(set)].sort((a, b) => a - b)
    const index = new Map(ids.map((id, k) => [id, k]))
    const geo = new BufferGeometry()
    geo.setIndex(set.map((id) => index.get(id)!))
    const position = new BufferAttribute(new Float32Array(ids.length * 3), 3).setUsage(DynamicDrawUsage)
    const normal = new BufferAttribute(new Float32Array(ids.length * 3), 3).setUsage(DynamicDrawUsage)
    const color = new BufferAttribute(new Float32Array(ids.length * 3), 3)
    for (const [k, i] of ids.entries()) {
      step.fromBufferAttribute(skin.geometry.attributes.color, i)
      color.setXYZ(k, step.x, step.y, step.z)
    }
    geo.setAttribute('position', position)
    geo.setAttribute('normal', normal)
    geo.setAttribute('color', color)
    const mesh = new Mesh(geo, skin.material)
    mesh.name = ['Heel of the hand', 'Behind the cards', 'Across the cards'][j]
    mesh.scale.z = -1
    mesh.frustumCulled = false
    grip.add(mesh)
    return { mesh, position, normal, ids }
  })
  let backDepth = -1,
    frontDepth = -1,
    angle = 0.37
  function update() {
    pos.array.set(base)
    for (let i = 0; i < pos.count; i++) {
      pos.setZ(i, pos.getZ(i) + room[i] * (room[i] > 0 ? frontDepth : backDepth))
    }
    for (const i of front) {
      const a = (angle - 0.37) * smoothstep(points[i].at, 1, 2.2)
      const x = pos.getX(i) + 0.18,
        y = pos.getY(i) + 0.16
      pos.setXY(i, x * Math.cos(a) - y * Math.sin(a) - 0.18, x * Math.sin(a) + y * Math.cos(a) - 0.16)
    }
    for (let i = 0; i < pos.count; i++) pos.setZ(i, -pos.getZ(i))
    finish()
    const n = skin.geometry.attributes.normal
    for (const { mesh, position, normal, ids } of parts) {
      for (let j = 0; j < ids.length; j++) {
        const i = ids[j]
        position.setXYZ(j, pos.getX(i), pos.getY(i), pos.getZ(i))
        normal.setXYZ(j, n.getX(i), n.getY(i), n.getZ(i))
      }
      position.needsUpdate = normal.needsUpdate = true
      if (mesh.geometry.boundingBox) mesh.geometry.computeBoundingBox()
    }
  }
  function pinch(back: number, front: number) {
    if (back === backDepth && front === frontDepth) return
    backDepth = back
    frontDepth = front
    update()
  }
  function bendThumb(target: number, dt: number) {
    if (angle === target) return
    angle = dt ? target + (angle - target) * Math.exp(-dt / 60) : target
    if (Math.abs(angle - target) < 0.0001) angle = target
    update()
  }
  pinch(0, 0)
  return { grip, pinch, bendThumb, fitSleeve: palmSeam(parts[0].mesh, span, 0.86) }
}
