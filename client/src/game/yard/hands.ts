import {
  Box3,
  BufferAttribute,
  BufferGeometry,
  Color,
  DoubleSide,
  DynamicDrawUsage,
  Float32BufferAttribute,
  Group,
  MathUtils,
  Mesh,
  MeshPhongMaterial,
  Object3D,
  Quaternion,
  Sphere,
  Vector3,
} from 'three'
import { Shape } from './shape.js'
import { palmSeam } from './skin.js'
import { rad } from './mesh.js'
import type { WristPose } from './throw.js'

type Skin = { skin: number; tan: number; flush: number; shoulder: number; handBreadth?: number; handScale?: number }
const tone = (a: number, b: number, n: number) => new Color(a).lerp(new Color(b), n).getHex()
const nail = (p: Skin) => tone(tone(p.skin, 0xd68379, 0.29), 0xffe6d4, 0.45)
const breadth = (p: Skin) => p.handBreadth ?? 1 + (p.shoulder - 0.219) * 2.2
// Both views use the same proportions. Mio's fingers taper a little
// more than they shorten, without scaling the packet or the sleeve.
function gripProportions(p: Skin) {
  const length = p.handScale ?? 1
  const girth = length * length
  const flush = p.handScale ? tone(p.skin, p.flush, 0.32) : p.flush
  return { length, girth, flush, width: breadth(p) * length, padWidth: breadth(p) * girth }
}
const forward = new Vector3(0, 0, -1)
const axis = new Vector3(0, 0, 1)

function group(name: string, parent?: Object3D) {
  const part = new Group()
  part.name = name
  parent?.add(part)
  return part
}

// The rows follow the wrist, thenar, metacarpals and base of the fingers.
// Every gap between two digits shares vertices with the two adjoining webs.
const palmBands = [
  // z, half width, half height, centre height
  [0.054, 0.009, 0.005, 0.029],
  [0.051, 0.022, 0.013, 0.028],
  [0.043, 0.029, 0.017, 0.026],
  [0.028, 0.032, 0.018, 0.024],
  [0.013, 0.034, 0.018, 0.022],
  [0.001, 0.037, 0.018, 0.021],
  [-0.013, 0.039, 0.018, 0.021],
  [-0.027, 0.041, 0.018, 0.021],
  [-0.038, 0.042, 0.017, 0.0205],
  [-0.048, 0.042, 0.016, 0.0205],
  [-0.056, 0.041, 0.015, 0.0205],
]
const skinProfile = [
  // bone, distance along it, transverse radius, dorsoventral radius
  [0, 0.27, 1.095, 1.15],
  [0, 0.49, 1, 1.05],
  [0, 0.74, 0.962, 1],
  [0, 0.91, 1.01, 1.023],
  [0, 1, 1.045, 1.05],
  [1, 0.14, 0.99, 0.98],
  [1, 0.34, 0.934, 0.94],
  [1, 0.6, 0.881, 0.934],
  [1, 0.82, 0.884, 0.9],
  [1, 1, 0.93, 0.93],
  [2, 0.15, 0.878, 0.878],
  [2, 0.34, 0.856, 0.85],
  [2, 0.55, 0.837, 0.84],
  [2, 0.7, 0.802, 0.796],
  [2, 0.8, 0.755, 0.718],
  [2, 0.89, 0.634, 0.606],
  [2, 0.958, 0.437, 0.389],
  [2, 0.991, 0.223, 0.19],
  [2, 1, 0.012, 0.012],
]
const bell = (v: number) => Math.exp(-v * v)
const nails = (p: Skin, v: number) => {
  const bed = nail(p)
  return v >= 0.95
    ? tone(bed, 0xfff3db, 0.59)
    : v < 0.16
      ? tone(bed, 0xffe7d2, 0.34)
      : tone(bed, p.flush, 0.14 * Math.sin(Math.PI * v))
}

function handSurface(parent: Group, p: Skin, lite: boolean) {
  const n = lite ? 8 : 16,
    quarter = n / 4
  const indices: number[] = [],
    colors: number[] = []
  const fixed: Vector3[] = []
  const baseColor = new Color(p.skin),
    pink = new Color(p.flush),
    c = new Color()
  function vertex(blush: number, xyz?: Vector3) {
    if (xyz) fixed.push(xyz)
    c.copy(baseColor).lerp(pink, blush)
    return colors.push(c.r, c.g, c.b) / 3 - 1
  }
  function bridge(a: number[], b: number[], thumb = false) {
    for (let j = 0; j < a.length; j++) {
      if (thumb && j >= 9 * quarter) continue
      const k = (j + 1) % a.length
      indices.push(a[j], a[k], b[j], a[k], b[k], b[j])
    }
  }
  const span = 10 * quarter
  const { length: size, width, padWidth } = gripProportions(p)
  const round = 0.009 * size
  const bands = lite ? palmBands.filter((_, i) => i !== 5 && i !== 7) : palmBands
  const palm = bands.map(([z, rx, ry, y]) =>
    Array.from({ length: span }, (_, j) => {
      // Half of the palm is made up of four flat arcs. The two shorter
      // side arcs turn through the heel of the hand to the palmar surface.
      const u = j / quarter
      const a = u <= 4 ? u / 2 - 1 : u <= 5 ? 1 : u <= 9 ? 1 - (u - 5) / 2 : -1
      const side = u > 4 && u < 5 ? u - 4 : u > 9 ? 10 - u : u <= 4 ? 0 : 1
      const edge = Math.abs(a) ** 4
      const x = a * rx * (0.976 - 0.057 * edge + 0.135 * Math.sin(Math.PI * side))
      const mound = bell((z + 0.009) / 0.025) * bell((x + 0.027) / 0.017)
      const hollow = bell((z + 0.024) / 0.034) * bell(x / 0.019)
      const ridge = Math.sin((a + 1) * Math.PI * 2) ** 4
      const knuckle = ridge * bell((z + 0.054) / 0.011)
      const tendon = ridge * bell((z + 0.024) / 0.026)
      const lateral = Math.max(0, Math.min(1, (-z - 0.019) / 0.037))
      const at = z + lateral * (0.011 * a * a + 0.004 * a - 0.003)
      const center = y + ry * (1 - 0.41 * edge) * Math.cos(Math.PI * side)
      const v = center + (0.003 * knuckle + 0.0013 * tendon) * (1 - side) + (0.006 * hollow - 0.005 * mound) * side
      const color = 0.33 * knuckle + 0.18 * mound + 0.063 * tendon + 0.085 * side
      return vertex(
        p.handScale ? color * 0.32 : color,
        new Vector3((x - 0.0036 * mound) * width, 0.0205 + (Math.max(0, v) - 0.0205) * size, at * size)
      )
    })
  )
  for (let i = 1; i < palm.length; i++) bridge(palm[i - 1], palm[i], i > 4 && i <= 4 + quarter)
  const end = palm[palm.length - 1]
  const webs = Array.from({ length: 5 }, (_, i) =>
    Array.from({ length: quarter - 1 }, (_, j) => {
      if (!i) return end[span - 1 - j]
      if (i === 4) return end[4 * quarter + 1 + j]
      const x = (i - 2) * 0.0205
      return vertex(
        p.handScale ? 0.054 : 0.17,
        new Vector3(x * width, 0.0205 + 0.012 * size * Math.cos((Math.PI * (j + 1)) / quarter), (-0.056 + 0.002 * (i - 1)) * size)
      )
    })
  )
  const row = (a: number[], j: number) => Array.from({ length: quarter + 1 }, (_, i) => a[(j * quarter + i) % a.length])
  const saddle = Array.from({ length: quarter + 1 }, (_, i) => i + 4)
  const thumb = [
    ...row(palm[4], 9),
    ...saddle.slice(1, -1).map((i) => palm[i][0]),
    ...row(palm[4 + quarter], 9).reverse(),
    ...saddle
      .slice(1, -1)
      .reverse()
      .map((i) => palm[i][9 * quarter]),
  ]
  const profile = lite ? skinProfile.filter((_, n) => ![1, 3, 5, 7, 8, 11, 13, 15, 17].includes(n)) : skinProfile
  const blends = new Set<number>([...thumb, ...end, ...webs.flat()])
  const fingers = radii.map((radius, i) => {
    const index = i - 1
    let ring =
      i === 0
        ? thumb
        : [...row(end, index), ...webs[index + 1], ...row(end, 8 - index), ...webs[index].slice().reverse()]
    const rings = profile.map(([bone, at, rx, ry]) => {
      const t = !i && !bone ? 0.56 + 0.44 * at : at
      // Shade both sides of each joint with one continuous gradient, even
      // when the lower detail mesh skips the neighbouring rings.
      const u = bone + t
      const blush = p.handScale
        ? 0.045 + 0.065 * (bell((u - 1) / 0.36) + bell((u - 2) / 0.36)) + 0.07 * MathUtils.smoothstep(u, 2, 2.8)
        : bone === 2 ? 0.23 : 0.046 + 0.41 * bell((t - 1) * 9)
      const r = radius * padWidth * (i === 0 && !bone ? 1.37 - 0.32 * t : 1)
      const points = ring.map((_, j) => {
        const a = (j / n - 0.125) * 2 * Math.PI
        const pad = Math.max(0, -Math.cos(a))
        const nailBed = bone === 2 ? 0.069 * pad * bell((t - 0.61) / 0.25) : 0
        return new Vector3(Math.sin(a) * rx * r, Math.cos(a) * (ry + nailBed) * r, 0)
      })
      const shell = ring.map(() => vertex(blush))
      if (!bone && at < (p.handScale && !lite ? 0.52 : 0.45)) for (const id of shell) blends.add(id)
      bridge(ring, shell)
      ring = shell
      return { bone, t, points }
    })
    for (let j = 2; j < n; j++) indices.push(ring[0], ring[j - 1], ring[j])
    const plate = new Shape(lite)
    // An arched nail, with a round cuticle and a narrow ivory free edge.
    plate.surface(
      lite ? 6 : 12,
      lite ? 6 : 12,
      (u, v) => {
        const x = (u - 0.5) * (1.36 - 0.33 * Math.abs(2 * v - 1) ** 3)
        const z = 0.21 + v * 0.56 + x * x * (0.24 - 0.46 * v)
        const h = Math.sqrt((0.87 - 0.071 * z * z - 0.74 * Math.max(0, z - 0.53) ** 2) ** 2 - x * x) + 0.032
        return [x * radius * padWidth, h * radius * padWidth, -z, nails(p, v)]
      },
      false
    )
    const tip = plate.mesh('Fingertip ' + i)
    parent.add(tip)
    const bones = [group('Knuckle ' + i, parent), group('Middle joint ' + i, parent), tip]
    return { rings, bones }
  })
  // Local relaxation passes round off the saddle and the four web
  // junctions. Only these rings move, keeping the fingertips at contact.
  const neighbors = new Map<number, Set<number>>()
  for (const id of blends) neighbors.set(id, new Set())
  for (let i = 0; i < indices.length; i += 3) {
    for (let j = 0; j < 3; j++) neighbors.get(indices[i + j])?.add(indices[i + ((j + 1) % 3)])
  }
  const joins = [...neighbors].map(([id, ids]) => ({ id, ids: [...ids], mean: new Vector3() }))
  const geometry = new BufferGeometry()
  geometry.setIndex(indices)
  geometry.setAttribute('color', new Float32BufferAttribute(colors, 3))
  const pos = new BufferAttribute(new Float32Array(colors.length), 3).setUsage(DynamicDrawUsage)
  geometry.setAttribute('position', pos)
  geometry.setAttribute('normal', new BufferAttribute(new Float32Array(colors.length), 3).setUsage(DynamicDrawUsage))
  geometry.boundingSphere = new Sphere(new Vector3(0, 0.02, -0.04), 0.19)
  const skin = new Mesh(
    geometry,
    new MeshPhongMaterial({ vertexColors: true, side: DoubleSide, specular: 0x171310, shininess: 22 })
  )
  skin.name = 'Palm'
  parent.add(skin)
  const v = new Vector3(),
    q = new Quaternion(),
    start = new Vector3()
  const saddleFrame = new Quaternion(), twist = new Quaternion()
  function update(hand: Object3D) {
    let k = 0
    for (const point of fixed) {
      v.copy(point).applyQuaternion(hand.quaternion).add(hand.position)
      pos.setXYZ(k++, v.x, v.y, v.z)
    }
    // At the thumb opening the cross section runs from palm to back,
    // then towards the wrist. Ease that frame into the metacarpal so
    // turning the thumb doesn't twist the web at its attachment.
    let twistAngle = 0
    if (p.handScale) {
      saddleFrame.set(0.5, 0.5, 0.5, 0.5).premultiply(hand.quaternion)
      twist.copy(fingers[0].bones[0].quaternion).invert().multiply(saddleFrame)
      twistAngle = 2 * Math.atan2(twist.z * Math.sign(twist.w), Math.abs(twist.w))
    }
    for (const digit of fingers) {
      const { bones, rings } = digit
      for (const ring of rings) {
        const b = bones[ring.bone]
        start
          .copy(forward)
          .multiplyScalar(ring.t * b.scale.z)
          .applyQuaternion(b.quaternion)
          .add(b.position)
        q.copy(b.quaternion)
        // The middle of a knuckle follows the bisector. Round off the
        // centre line over 9 mm on either side of the joint as it closes.
        const sign = ring.t < 0.5 ? -1 : 1
        const neighbor = bones[ring.bone + sign]
        const d = Math.min(ring.t, 1 - ring.t) * b.scale.z
        if (neighbor && d < round) {
          const amount = 1 - d / round
          q.slerp(neighbor.quaternion, 0.5 * amount)
          const arc = 0.25 * round * amount * amount * sign
          start
            .addScaledVector(v.copy(forward).applyQuaternion(neighbor.quaternion), arc)
            .addScaledVector(v.copy(forward).applyQuaternion(b.quaternion), -arc)
        }
        if (p.handScale && digit === fingers[0] && ring.bone < 2) {
          const weight = 1 - MathUtils.smoothstep(ring.bone + ring.t, 0.8, 2)
          q.multiply(twist.setFromAxisAngle(axis, twistAngle * weight * 0.82))
        }
        for (const point of ring.points) {
          v.copy(point).applyQuaternion(q).add(start)
          pos.setXYZ(k++, v.x, v.y, v.z)
        }
      }
    }
    const passes = p.handScale ? (lite ? 4 : 7) : 2
    for (let pass = 0; pass < passes; pass++) {
      for (const { ids, mean } of joins) {
        mean.set(0, 0, 0)
        for (const id of ids) mean.add(v.fromBufferAttribute(pos, id))
        mean.multiplyScalar(1 / ids.length)
      }
      for (const { id, mean } of joins) {
        v.fromBufferAttribute(pos, id).lerp(mean, 0.56)
        pos.setXYZ(id, v.x, v.y, v.z)
      }
    }
    pos.needsUpdate = true
    geometry.computeVertexNormals()
    if (geometry.boundingBox) geometry.computeBoundingBox()
  }
  return { fingers, update, fitSleeve: palmSeam(skin, span) }
}

// Lengths are in metres. The thumb's first bone is its mobile metacarpal.
// All flexion angles below are cumulative, measured from the extended digit.
const lengths = [[], [0.036, 0.025, 0.02], [0.041, 0.028, 0.021], [0.037, 0.026, 0.02], [0.03, 0.019, 0.0185]]
const radii = [0.0112, 0.0095, 0.00965, 0.0091, 0.00805]
const flexed = {
  rest: [2, 10, 18],
  closed: [81, 169, 236],
  handle: [[], [48, 102, 158], [52, 105, 157], [46, 87, 144], [57, 97, 171]],
  filter: [[], [10, 22, 30], [14, 25, 34], [36, 90, 133], [42, 105, 149]],
  straight: [-3, 0, 5],
}

function fingerTarget(kind: WristPose['gesture'], i: number) {
  switch (kind) {
    case 'middle':
      return i === 2 ? flexed.straight : flexed.closed
    case 'like':
      return flexed.closed
    case 'tea':
      return flexed.handle[i]
    case 'smoke':
      return flexed.filter[i]
    default:
      return flexed.rest
  }
}

// Opposable thumb. Interpolate each *bone* in orientation space, not its
// fingertip in a straight line. The thumb never collapses while folding over.
const thumbPose = {
  rest: [
    [-0.05, 0.016, -0.037],
    [-0.059, 0.013, -0.063],
    [-0.063, 0.011, -0.086],
  ],
  up: [
    [-0.015, 0.075, -0.025],
    [-0.014, 0.099, -0.031],
    [-0.014, 0.123, -0.033],
  ],
  folded: [
    [-0.05, -0.006, -0.041],
    [-0.045, -0.035, -0.057],
    [-0.019, -0.048, -0.056],
  ],
  handle: [
    [-0.021, 0.065, -0.018],
    [-0.049, 0.073, -0.024],
    [-0.071, 0.067, -0.039],
  ],
  smoke: [
    [-0.025, 0.054, -0.024],
    [-0.048, 0.042, -0.042],
    [-0.061, 0.023, -0.059],
  ],
  bottle: [
    [-0.026, 0.055, -0.012],
    [-0.051, 0.043, -0.017],
    [-0.073, 0.033, -0.031],
  ],
}
function thumbBones(pose: keyof typeof thumbPose, size: number, contact?: number[][]) {
  const turn = pose === 'rest' || pose === 'folded' ? 0 : -Math.PI / 2
  const start = new Vector3(-0.027 * size, 0.0205 - 0.022, -0.017 * size).applyAxisAngle(axis, turn)
  start.y += 0.022
  const path = contact ?? thumbPose[pose].map(([x, y, z]) => [x * size, 0.022 + (y - 0.022) * size, z * size])
  return path.map((v) => {
    const d = new Vector3().fromArray(v).sub(start)
    start.fromArray(v)
    return { length: d.length(), q: new Quaternion().setFromUnitVectors(forward, d.normalize()) }
  })
}

const roots = [-0.017, -0.056, -0.06, -0.056, -0.05]
// Each phalanx spans a chord of the cylinder plus the thickness of the
// finger pads. Solve at each joint instead of scaling a closed fist.
function wrap(radius: number, size = 1, padWidth = 1, drop = 0, handleAxis?: Vector3) {
  const fitted = size !== 1
  const beer = fitted && radius === 0.033
  const shot = fitted && radius === 0.029
  const knife = fitted && radius === 0.014
  const neck = fitted && radius === 0.016
  const depth = beer ? 0.053 : 0.059
  const offset = depth * (1 - size)
  // The glass tapers 5 mm over 74 mm. At a toast the palm slides down,
  // and the little finger is already below the foot of the glass.
  const taper = 5 / 74
  const rim = 0.031 - (0.011 + drop) * taper
  // The rounded handle is 30 × 24 mm with 9 mm corners. Project the
  // two pad normals into its cross section as it turns in the hand.
  let thumbSpan = 0.0152, indexSpan = 0.0152
  if (handleAxis) {
    const { x, z } = handleAxis
    thumbSpan = 0.009 + 0.006 * Math.abs(-0.309 * x + 0.951 * z) + 0.003 * Math.abs(0.951 * x + 0.309 * z)
    // The point of contact rolls from the tip towards the wider joint.
    thumbSpan += 0.0004 - 0.0008 * x ** 4
    // Only the flat face lets the index pad settle deeper.
    indexSpan -= 0.0012 * (0.8660254 * x - 0.5 * z) ** 8
  }
  // Effective contact radii allow for the contour of each finger pad.
  function fingerRadius(i: number) {
    if (!fitted) return radius
    if (shot) return Math.max(0.0257, rim - (i - 1) * 0.00115 - 0.001)
    if (beer) return [0, 0.032, 0.0329, 0.0331, 0.034][i]
    if (knife) return i === 1 ? indexSpan : 0.0152
    if (neck) return 0.0149
    return radius - 0.001
  }
  const flex = lengths.map((bones, i) => {
    const surface = fingerRadius(i)
    let x = radius + (beer ? 0.0195 : 0.0205),
      z = (-roots[i] - depth) * size
    return bones.map((length, j) => {
      length *= size
      const r = surface + radii[i] * padWidth + [0.005, 0.0025, 0.0005][j]
      const d = Math.hypot(x, z)
      const theta = Math.atan2(z, x) + Math.acos((d * d + r * r - length * length) / (2 * d * r))
      const nextX = r * Math.cos(theta),
        nextZ = r * Math.sin(theta)
      const flexion = Math.atan2(x - nextX, nextZ - z) / rad
      x = nextX
      z = nextZ
      return flexion
    })
  })
  function thumbRadius() {
    if (shot) return rim - 0.0009
    if (beer) return 0.0335
    if (knife) return thumbSpan - 0.00275
    if (neck) return 0.0126
    return radius - 0.0004
  }
  const thumbZ = -depth + offset + thumbRadius()
  const contact = fitted
    ? [
        [-0.021, 0.062, -0.016 + 0.25 * (radius - 0.029)],
        [-0.042, 0.047, thumbZ + 0.009],
        [-0.064 - 0.35 * (radius - 0.029), 0.034, thumbZ + 0.006],
      ]
    : [
        [-0.024, 0.053, -0.013 + 0.25 * (radius - 0.029)],
        [-0.044, 0.049, -0.048 + radius],
        [-0.067 - 0.35 * (radius - 0.029), 0.035, -0.05 + radius],
      ]
  return { flex, thumb: thumbBones('bottle', size, contact), offset }
}

export function playingHand(p: Skin, lite: boolean) {
  const wrist = group('RightWrist')
  const fingers = group('Fingers', wrist)
  const hand = new Object3D()
  const { length: size, width, padWidth } = gripProportions(p)
  const holds = new Map<number, ReturnType<typeof wrap>>()
  function vesselGrip(radius: number, drop = 0, handleAxis?: Vector3) {
    // Keep only fixed grips in the cache. Glass depth and knife roll vary continuously.
    if (p.handScale && (drop || handleAxis)) return wrap(radius, size, padWidth, drop, handleAxis)
    if (!holds.has(radius)) holds.set(radius, wrap(radius, size, p.handScale ? padWidth : 1))
    return holds.get(radius)!
  }
  const { fingers: joints, update, fitSleeve } = handSurface(fingers, p, lite)
  const point = new Vector3()
  const delta = new Vector3()
  const roll = new Quaternion()
  const previous = new Vector3()
  const curlAxis = new Vector3(1, 0, 0)
  const fanAxis = new Vector3(0, 1, 0)
  // Keep the pads astride the 9 mm shaft. Open at the base knuckles,
  // then let the fingertips converge slightly beyond the contact.
  const smoking = [
    [-4.25 + (breadth(p) - 1) * 35, -1.15, 3.8],
    [5.39 + (breadth(p) - 1) * 28, -3.2, -2.4],
    [3, 3, 3],
    [5, 5, 5],
  ]
  const teaIndex = p.handScale ? [43, 88, 119] : flexed.handle[1]
  const teaSpread = [p.handScale ? (lite ? -5.27 : -5.95) : -7, 1, 1, 3]
  const thumb = {
    rest: thumbBones('rest', size),
    up: thumbBones('up', size),
    folded: thumbBones('folded', size),
    handle: thumbBones('handle', size, p.handScale ? [
      [-0.022, 0.061, -0.022], [-0.045, 0.067, -0.041], [-0.068, lite ? 0.051 : 0.05175, -0.061],
    ] : undefined),
    smoke: thumbBones('smoke', size, p.handScale ? [
      [-0.023, 0.064, -0.022], [-0.045, 0.045, -0.039], [-0.057, 0.023, -0.055],
    ] : undefined),
    bottle: thumbBones('bottle', size),
  }
  let restY = 0

  function bend(motion?: WristPose) {
    const grip = motion?.grip ?? 0
    const curl = motion?.curl ?? 0
    const gap = motion?.opening ?? 0
    const kind = motion?.gesture
    const hold = kind === 'beer' || kind === 'knife'
      ? vesselGrip(motion?.gripRadius ?? 0.033, motion?.gripDrop, motion?.handleAxis)
      : undefined
    const turn = kind === 'middle' ? 0 : grip
    hand.rotation.z = 0.78 * curl - (turn * Math.PI) / 2
    hand.position.set(0.022 * Math.sin(hand.rotation.z), 0.022 * (1 - Math.cos(hand.rotation.z)), 0)
    // Shrink about the contact, keeping the props and the card packet in
    // their own frame. Only the skin moves relative to the cuff.
    const depth = kind === 'smoke' ? 0.114 : kind === 'tea' ? 0.069 : 0
    hand.position.z -= (hold?.offset ?? depth * (1 - size)) * grip + 0.108 * (1 - size) * curl
    if (kind === 'smoke') hand.position.y += 0.021 * (1 - size) * grip
    fingers.position.y = restY * (1 - grip - curl)
    for (let i = 0; i < 5; i++) {
      const { bones } = joints[i]
      const x = (i - 2.5) * 0.0205
      // As the ulnar side of the palm cups, the two outside knuckles
      // advance a few millimetres before the fingertips fold underneath.
      const fold = p.handScale && (kind === 'middle' || kind === 'like') && i >= 3
        ? (i === 3 ? 0.0065 : 0.0035) * grip : 0
      const root = point
        .set(i ? x * width : -0.027 * size, 0.0205, roots[i] * size - fold)
        .applyQuaternion(hand.quaternion)
        .add(hand.position)
      previous.copy(root)
      const target = kind === 'tea' && i === 1 ? teaIndex : hold?.flex[i] ?? fingerTarget(kind, i)
      for (let j = 0; j < bones.length; j++) {
        const bone = bones[j]
        bone.position.copy(previous)
        const q = bone.quaternion
        if (!i) {
          // Opposition starts at the saddle joint, not at the fingertip.
          const rest = thumb.rest[j]
          const goal = (
            kind === 'like'
              ? thumb.up
              : kind === 'middle'
                ? thumb.folded
                : kind === 'tea'
                  ? thumb.handle
                  : kind === 'smoke' ? thumb.smoke : (hold?.thumb ?? thumb.bottle)
          )[j]
          // Close the index before the thumb crosses over it.
          const opposition = p.handScale && kind === 'middle' ? grip * grip * grip : grip
          q.slerpQuaternions(rest.q, goal.q, opposition).multiply(roll.setFromAxisAngle(axis, 1.09 - 0.82 * turn))
          point
            .copy(forward)
            .multiplyScalar(rest.length + opposition * (goal.length - rest.length))
            .applyQuaternion(q)
            .add(previous)
        } else {
          const splay =
            [-5, -1, 3, 8][i - 1] * (1 - grip) +
            (kind === 'tea' ? teaSpread[i - 1] : kind === 'smoke' ? smoking[i - 1][j] : 0) * grip
          const flex = flexed.rest[j] + grip * (target[j] - flexed.rest[j])
          q.setFromAxisAngle(curlAxis, -flex * rad).multiply(roll.setFromAxisAngle(fanAxis, -splay * rad))
          q.premultiply(hand.quaternion)
          point.copy(forward).multiplyScalar(lengths[i][j] * size).applyQuaternion(q).add(previous)
        }
        if (curl > 0) {
          // The paper occupies x = -18 mm in the rotated pickup frame.
          // Keep the thumb and index pads parallel on opposite faces.
          if (i < 2) {
            const edge = -0.018 + (i ? 1 : -1) * (gap + radii[i] * padWidth * 1.02)
            const z = i ? [-0.091, -0.114, -0.136][j] : [-0.056, -0.095, -0.133][j]
            delta.set(!i && !j ? edge - 0.006 * size : edge, 0.022, (z + 0.108) * size - 0.108)
            if (p.handScale && !j) {
              delta.y = i ? 0.005 - Math.min(0.014, gap * 0.65) : -0.012
            }
          } else if (p.handScale) {
            const k = i - 2
            delta.set(
              [0.012, 0.026, 0.024][j] + 0.015 * k,
              [0.028, 0.012, -0.005][j] + 0.006 * k,
              [-0.086, -0.088, -0.075][j] + 0.007 * k
            )
          } else {
            const k = i - 2
            delta.set(
              x + [0.014, 0.022, 0.022][j],
              [0.022, 0.006, -0.011][j] - 0.003 * k,
              [-0.08, -0.087, -0.079][j] + 0.006 * k
            )
          }
          point.lerp(delta, curl)
          q.setFromUnitVectors(forward, delta.subVectors(point, previous).normalize())
          q.multiply(roll.setFromAxisAngle(axis, i ? 1.45 * curl : 1.09 + 0.48 * curl))
        }
        bone.scale.z = point.distanceTo(previous)
        previous.copy(point)
      }
    }
    update(hand)
  }
  bend()
  // Align the soft pads with the tabletop once per character. This is
  // invariant under camera and seat rotation.
  restY = -new Box3().setFromObject(fingers, true).min.y
  fingers.position.y = restY
  return { wrist, fingers, bend, fitSleeve }
}

// Reflect the whole articulated surface, including the thumb saddle and
// nail contours. The left palm meets the right at y = 0 during applause.
export function openHand(p: Skin, side: number, lite: boolean) {
  const wrist = group(side === 1 ? 'LeftWrist' : 'RightWrist')
  const fingers = group('Fingers', wrist)
  const { wrist: hand, fitSleeve } = playingHand(p, lite)
  hand.name = 'Left palm'
  hand.rotation.y = Math.PI
  hand.scale.x = -side
  hand.position.y = -0.026
  fingers.add(hand)
  return { wrist, fingers, fitSleeve }
}

// Across the table the packet stays between z = ±6 mm. Each fingertip
// hooks under the bottom edge before curving back towards a card back.
export function opponentGrip(p: Skin, lite: boolean) {
  const b = new Shape(lite)
  const n = lite ? 8 : 16,
    quarter = n / 4
  const spread = breadth(p)
  const { length, girth, flush } = gripProportions(p)
  // Trace the dorsal skin from the cuff towards the low edge of the
  // packet. The knuckles fan out with the slope of the card corners.
  const path = [
    // x, y, z, transverse and depth radii in millimetres
    [26, -55, -123, 13, 9],
    [26, -56, -113, 24, 16],
    [25, -56, -102, 29, 19],
    [24, -56, -87, 32, 20],
    [23, -56, -69, 37, 22],
    [22, -58, -52, 40, 23],
    [20, -63, -37, 42, 21],
    [18, -69, -25, 42, 17],
    [16, -74, -17, 41, 13.5],
  ]
  function surface(i: number, j: number): [number, number, number, number] {
    const [x, y, z, rx, ry] = path[i]
    const u = (j % (10 * quarter)) / quarter
    const a = u <= 4 ? u / 2 - 1 : u <= 5 ? 1 : u <= 9 ? 1 - (u - 5) / 2 : -1
    const side = u > 4 && u < 5 ? u - 4 : u > 9 ? 10 - u : u <= 4 ? 0 : 1
    const pad = bell((z + 49) / 18) * bell((a + 0.5) / 0.43)
    const tendons = Math.sin((a + 1) * Math.PI * 2) ** 4 * bell((z + 28) / 29)
    const depth = ry * (1 - 0.38 * a ** 4) * Math.cos(Math.PI * side)
    return [
      (x + a * rx * spread * (0.967 - 0.061 * a ** 4 + 0.142 * Math.sin(Math.PI * side))) * 0.001,
      (y - depth - 2.2 * tendons * (1 - side) + pad * 6 * side) * 0.001,
      z * 0.001,
      tone(p.skin, flush, 0.19 * tendons + 0.18 * pad),
    ]
  }
  b.surface(10 * quarter, path.length, (u, v) =>
    surface(Math.round(v * (path.length - 1)), Math.round(10 * quarter * u))
  )
  // Thumb opposes the index behind the packet.
  b.tube(
    [
      [0.017, -0.052, -0.066],
      [0.002, -0.033, -0.048],
      [-0.008, -0.017, -0.029],
      [-0.022, 0.004, -0.02],
      [-0.025, 0.012, -0.019],
      [-0.027, 0.017, -0.019],
      [-0.028, 0.019, -0.019],
    ],
    [0.021, 0.018, 0.014, 0.0117, 0.0101, 0.007, 0.001],
    p.skin,
    n,
    21
  )
  const edge = (j: number) => surface(path.length - 1, j)
  const webs = Array.from({ length: 5 }, (_, i) =>
    Array.from({ length: quarter - 1 }, (_, j) => {
      if (!i) return edge(10 * quarter - 1 - j)
      if (i === 4) return edge(4 * quarter + 1 + j)
      return [
        0.016 + (i - 2) * 0.0205 * spread,
        -0.074 - 0.0105 * Math.cos((Math.PI * (j + 1)) / quarter),
        -0.013,
        p.skin,
      ] as [number, number, number, number]
    })
  )
  const row = (start: number) => Array.from({ length: quarter + 1 }, (_, j) => edge(start * quarter + j))
  for (let i = 0; i < 4; i++) {
    const root = [...row(i), ...webs[i + 1], ...row(8 - i), ...webs[i].slice().reverse()]
    const base = 16 + (i - 1.5) * 20.5 * spread
    const x = [-38, -13, 11, 34][i] * spread
    const y = [8, 6, -8, -25][i]
    const h = [-1, 0, 1.8, 4.7][i]
    const depth = [16.4, 16.9, 17.4, 18.1][i]
    const r = radii[i + 1] * 1000 * spread
    // Each digit curls under the paper, then opens towards its own
    // contact point. The little finger flexes a full joint earlier.
    const lane = (s: number) => x + (base - x) * (1 - s) * (1 - 0.18 * s)
    const height = (s: number) => (-64 + h) * (1 - s) + (y - 12) * s
    const joints = [
      // centre, width, angle of the cross-section, blush
      [base, -76 + h * 0.38, -6, 11.3, -91, 0.14],
      [lane(0.04), -76 + h * 0.45, 6, 11.1, -74, 0.15],
      [lane(0.1), -70 + h * 0.69, 17, 10.85, -49, 0.22],
      [lane(0.145), -64 + h, 22, 10.8, -23, 0.42],
      [lane(0.26), height(0.17), 24.5 + i * 0.48, r * 1.073, -6, 0.16],
      [lane(0.4), height(0.34), 24.5 + i * 0.65, r * 0.997, 1, 0.05],
      [lane(0.51), height(0.48), 24.3 + i * 0.69, r * 1.05, 6, 0.37],
      [lane(0.61), height(0.59), 23.1 + i * 0.7, r * 1.026, 9, 0.21],
      [lane(0.74), height(0.77), depth + 4.4, r * 0.928, 12, 0.06],
      [lane(0.84), height(0.9), depth + 3.1, r * 0.965, 12, 0.31],
      [lane(0.91), y - 12, depth + 2.25, r * 0.9, 11, 0.17],
      [lane(0.963), y - 6, depth + 1.12, r * 0.878, 11, 0.18],
      [x, y, depth, r * 0.862, 11, 0.19],
      [x - 0.7, y + 3, depth - 0.5, r * 0.797, 11, 0.22],
      [x - 1.1, y + 5.4, depth - 0.86, r * 0.636, 10, 0.26],
      [x - 1.5, y + 7.25, depth - 1.1, r * 0.369, 10, 0.32],
      [x - 1.7, y + 7.9, depth - 1.2, r * 0.018, 10, 0.33],
    ]
    b.surface(n, joints.length + 1, (u, v) => {
      if (!v) return root[Math.round(u * n)]
      const row = Math.round(v * joints.length) - 1
      const [cx, cy, cz, rx, a, blush] = joints[row]
      const tint = p.handScale && row && row + 1 < joints.length
        ? (joints[row - 1][5] + 2 * blush + joints[row + 1][5]) / 4
        : blush
      const theta = (u - 0.125) * Math.PI * 2
      const w = Math.sin(theta) * rx
      const z = rx * Math.cos(theta)
      return [
        0.001 * (cx + w),
        0.001 * (cy + z * Math.sin(a * rad) + 0.17 * w * v),
        0.001 * (cz + z * Math.cos(a * rad)),
        tone(p.skin, flush, tint),
      ]
    }).surface(
      lite ? 6 : 11,
      lite ? 6 : 11,
      (u, v) => {
        const w = (u - 0.5) * r * (1.29 - 0.35 * Math.abs(2 * v - 1) ** 3)
        const h = -10.6 + v * 13.2 + w * w * 0.041 * (1 - 2 * v)
        const z = Math.sqrt((r * (0.895 - 0.003 * h)) ** 2 - w * w)
        return [
          0.001 * (x + w - 0.163 * h),
          0.001 * (y + h + 0.17 * w),
          0.001 * (depth + 0.25 + z - h * 0.18),
          nails(p, v),
        ]
      },
      false
    )
  }
  // Reuse the shared perimeter of each finger root and web so lighting
  // flows across the palm even from underneath the cards.
  const hand = b.mesh('Curled fingers')
  // The cards descend farther on the outside of the fan. Support their
  // lower edge with the first knuckles and bring both pads in to the two
  // faces of the packet, leaving clearance for its widest legal thickness.
  const pos = hand.geometry.attributes.position
  const ease = MathUtils.smoothstep
  for (let i = 0; i < pos.count; i++) {
    // Scale along the palm behind the fold and across the fingers in
    // front. Apply the paper clearance afterwards in unscaled metres.
    const x = pos.getX(i) * girth + 0.016 * (1 - girth)
    // Keep the low knuckles planted at table height as the palm shortens.
    const y = pos.getY(i) * length - 0.084 * (1 - length)
    const depth = pos.getZ(i)
    const z = depth * (girth + (length - girth) * ease(-depth, 0.01, 0.065))
    const edge = 0.024 - 0.011 * ease(Math.abs(x), 0.009, 0.055)
    const support = ease(z, -0.066, -0.018) * ease(-y, 0.003, 0.055)
    const close = ease(y, -0.067, -0.026)
    const pad = z > 0 ? Math.max(0.0058, z - 0.0048) : Math.min(-0.0058, z + 0.0025)
    pos.setXYZ(i, x, y + edge * support, z + (pad - z) * close)
  }
  weld(hand)
  return { hand, fitSleeve: palmSeam(hand, 10 * quarter) }
}

function weld(hand: Mesh) {
  const geometry = hand.geometry,
    pos = geometry.attributes.position
  const ids = new Map<string, number>(),
    index = geometry.index!
  const remap = Array.from({ length: pos.count }, (_, i) => {
    const key = [pos.getX(i), pos.getY(i), pos.getZ(i)].join(',')
    if (!ids.has(key)) ids.set(key, i)
    return ids.get(key)!
  })
  for (let i = 0; i < index.count; i++) index.setX(i, remap[index.getX(i)])
  geometry.computeVertexNormals()
}

// First-person hand geometry is in card widths. The bottom fold stretches
// with packet thickness while both sides of the pinch stay rigid.
export function firstGrip(p: Skin, lite: boolean) {
  const grip = group('Card grip')
  const rear = group('Behind the cards', grip)
  const front = group('Across the cards', grip)
  const { length, girth, flush } = gripProportions(p)
  const span = lite ? 20 : 40
  const back = new Shape()
  back.loft(
    [
      [-0.535, 0.195, 0.164, -0.36, -0.345],
      [-0.46, 0.29, 0.208, -0.32, -0.37],
      [-0.31, 0.383, 0.219, -0.234, -0.379],
      [-0.08, 0.407, 0.186, -0.095, -0.274],
      [0.036, 0.366, 0.135, -0.035, -0.214],
      [0.117, 0.26, 0.084, -0.04, -0.201],
    ],
    p.skin,
    span,
    1,
    'bottom'
  )
  for (let i = 0; i < 4; i++) {
    const x = i * 0.176 - 0.28
    const y = [0.35, 0.423, 0.35, 0.234][i]
    back.tube(
      [
        [x - 0.06, -0.083, -0.254],
        [x, 0.068, -0.193],
        [x + 0.025, y * 0.74, -0.121],
        [x + 0.034, y, -0.091],
        [x + 0.036, y + 0.038, -0.091],
        [x + 0.037, y + 0.062, -0.093],
        [x + 0.038, y + 0.076, -0.096],
      ],
      [0.099, 0.093, 0.086, 0.079, 0.071, 0.046, 0.006],
      p.skin,
      14,
      17
    )
  }
  const palm = back.mesh('Holding palm')
  rear.add(palm)
  // From the heel of the hand to the thumb tip. Tilt each section along
  // the metacarpal and bend the skin continuously over the IP joint.
  // x, y, z, transverse and depth radii, direction in the card plane.
  const path = [
    [-0.39, -0.535, 0.144, 0.202, 0.132, 85],
    [-0.386, -0.513, 0.146, 0.209, 0.134, 83],
    [-0.363, -0.433, 0.156, 0.207, 0.141, 77],
    [-0.326, -0.354, 0.152, 0.189, 0.139, 69],
    [-0.272, -0.268, 0.144, 0.162, 0.129, 58],
    [-0.212, -0.194, 0.139, 0.142, 0.121, 51],
    [-0.16, -0.137, 0.131, 0.121, 0.114, 46],
    [-0.112, -0.092, 0.126, 0.114, 0.108, 40],
    [-0.071, -0.062, 0.119, 0.108, 0.104, 35],
    [-0.038, -0.044, 0.111, 0.109, 0.101, 28],
    [-0.011, -0.032, 0.108, 0.108, 0.098, 24],
    [0.023, -0.018, 0.107, 0.103, 0.096, 22],
    [0.061, -0.003, 0.106, 0.103, 0.096, 22],
    [0.101, 0.013, 0.105, 0.104, 0.095, 22],
    [0.14, 0.029, 0.104, 0.102, 0.093, 22],
    [0.17, 0.041, 0.103, 0.094, 0.087, 22],
    [0.197, 0.052, 0.102, 0.077, 0.073, 22],
    [0.219, 0.06, 0.102, 0.052, 0.05, 22],
    [0.23, 0.065, 0.102, 0.031, 0.031, 22],
    [0.235, 0.067, 0.102, 0.001, 0.001, 22],
  ]
  const thumbShape = new Shape()
  thumbShape.surface(span, path.length, (u, v) => {
    const [x, y, z, rx, rz, a] = path[Math.round(v * (path.length - 1))]
    const theta = 2 * Math.PI * u
    const cross = Math.sin(theta) * rx
    const crease = bell((x + 0.041) / (p.handScale ? 0.046 : 0.019))
    const tint = 0.22 * bell((x - 0.15) / 0.086) + 0.36 * crease + 0.11 * bell((x + 0.187) / 0.037)
    return [
      x + cross * Math.sin(a * rad),
      y - cross * Math.cos(a * rad),
      z + Math.cos(theta) * rz,
      tone(p.skin, flush, tint),
    ]
  })
  thumbShape.surface(
    17,
    15,
    (u, v) => {
      const w = (u - 0.5) * (0.145 - 0.039 * Math.abs(2 * v - 1) ** 3)
      const d = 0.139 * v + w * w * (5.8 - 10.1 * v)
      const h = Math.sqrt((0.1 - 0.41 * d * d) ** 2 - 0.83 * w * w) + 0.111 - 0.019 * d
      return [
        0.048 + Math.cos(22 * rad) * d + w * Math.sin(22 * rad),
        -0.008 + Math.sin(22 * rad) * d - w * Math.cos(22 * rad),
        h,
        nails(p, v),
      ]
    },
    false
  )
  const thumb = thumbShape.mesh('Thumb pad')
  front.add(thumb)
  // One common contour divides under the fan. The front arc flows
  // into the thenar pad and the rear arc into the four metacarpals.
  // Both share the short web below the packet's bottom edge.
  const heel = new Shape()
  const spread: number[] = []
  function base(a: number, inner: boolean, t: number) {
    const s = Math.sin(a),
      c = inner ? 0 : Math.cos(a)
    return new Vector3(
      -0.385 + 0.206 * s,
      -0.675 + (inner ? 0.077 * (1 - s * s) : 0) - 0.27 * (1 - t),
      -0.1 + 0.264 * c
    )
  }
  heel.surface(span, 5, (u, t) => {
    const a = 2 * Math.PI * (u - 0.2)
    const v = base(a, false, t)
    spread.push(Math.cos(a))
    return [v.x, v.y, v.z, p.skin]
  })
  const end = new Vector3(),
    steps = 4
  for (const [part, sign] of [
    [thumb, 1],
    [palm, -1],
  ] as const) {
    heel.surface(span, steps, (u, t) => {
      const a = 2 * Math.PI * u
      const inner = sign * Math.cos(a) < 0
      const v = base(a, inner, 1)
      end.fromBufferAttribute(part.geometry.attributes.position, Math.round(u * span))
      v.lerp(end, t)
      v.z += sign * 0.034 * Math.sin(Math.PI * t) * (inner ? -0.6 : 1)
      spread.push((inner ? 0 : Math.cos(a)) * (1 - t) + sign * t)
      return [v.x, v.y, v.z, p.skin]
    })
  }
  const bridge = heel.mesh('Heel of the hand')
  grip.add(bridge)
  // Contract the three surfaces about the same wrist ring. Keep the
  // packet and its lift in card widths, independent of the palm size.
  if (p.handScale) {
    for (const part of [palm, thumb, bridge]) {
      part.scale.set(girth, length, girth)
      part.position.set(-0.385 * (1 - girth), -0.675 * (1 - length), 0)
    }
  }
  weld(bridge)
  const fitSleeve = palmSeam(bridge, span)
  const shell = bridge.geometry.attributes
  const restHeel = shell.position.array.slice()
  let previousBack = -1,
    previousFront = -1
  const geometry = thumb.geometry
  const pos = geometry.getAttribute('position') as BufferAttribute
  pos.setUsage(DynamicDrawUsage)
  const rest = pos.clone()
  // Keep the pivot in the proximal phalanx. When a card is highlighted
  // the tip moves aside, while the palm and rear fingers stay in contact.
  let angle = 0.37
  function bendThumb(target: number, dt: number) {
    if (angle === target) return
    angle = dt ? target + (angle - target) * Math.exp(-dt / 60) : target
    if (Math.abs(angle - target) < 0.0001) angle = target
    for (let i = 0; i < rest.count; i++) {
      const x = rest.getX(i) + 0.11,
        y = rest.getY(i) + 0.091
      const t = Math.max(0, Math.min(1, (x + 0.048) / 0.141))
      const a = (angle - 0.37) * t * t * (3 - 2 * t)
      pos.setXY(i, x * Math.cos(a) - y * Math.sin(a) - 0.11, x * Math.sin(a) + y * Math.cos(a) - 0.091)
    }
    pos.needsUpdate = true
    geometry.computeVertexNormals()
    if (geometry.boundingBox) geometry.computeBoundingBox()
  }
  function pinch(backDepth: number, frontDepth: number) {
    rear.position.z = -backDepth
    front.position.z = frontDepth
    if (previousBack === backDepth && previousFront === frontDepth) return
    previousBack = backDepth
    previousFront = frontDepth
    // Give the stationary ring a reproducible neighbour when computing
    // its normals, regardless of the previous forearm pose.
    shell.position.array.set(restHeel.subarray(9 * span, 12 * span), 9 * span)
    for (let i = 4 * span; i < spread.length; i++) {
      const dz = (frontDepth - backDepth + spread[i] * (frontDepth + backDepth)) / 2
      shell.position.setZ(i, restHeel[3 * i + 2] + dz / girth)
    }
    shell.position.needsUpdate = true
    bridge.geometry.computeVertexNormals()
    // Share the lighting across both sides of the pinch.
    for (const [i, part] of [thumb, palm].entries()) {
      const n = part.geometry.attributes.normal
      const first = (4 + (i + 1) * steps) * span
      for (let j = 0; j < span; j++) {
        end.fromBufferAttribute(n, j)
        shell.normal.setXYZ(first + j, end.x, end.y, end.z)
      }
    }
  }
  return { grip, bendThumb, pinch, fitSleeve }
}

export function contactShadow(lite: boolean) {
  const b = new Shape(lite)
  b.oval(0, 0, -0.033, 0.047, 0.0002, 0.07, 0x1e3b51)
  for (let i = 0; i < 4; i++) {
    const d = [0.079, 0.09, 0.084, 0.063][i]
    b.oval((i - 1.5) * 0.024, 0, -0.054 - d / 2, 0.012, 0.0002, d * 0.57, 0x1e3b51)
  }
  return b.mesh('Contact shadow')
}
