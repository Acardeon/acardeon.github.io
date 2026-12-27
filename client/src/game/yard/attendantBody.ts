import {
  BufferGeometry,
  CircleGeometry,
  Color,
  Float32BufferAttribute,
  Mesh,
  MeshBasicMaterial,
  MeshPhongMaterial,
  Vector3,
} from 'three'
import { Shape, type Band, type XYZ } from './shape.js'
import { step } from './throw.js'

const navy = 0x223861,
  seam = 0x17284b,
  midnight = 0x111b35,
  piping = 0x49b6cf
const silk = 0x98daf3,
  sky = 0x4a9ac9,
  azure = 0x2669a4,
  gold = 0xf1c071
const white = 0xfffcf4,
  shade = 0xd1dde9,
  skin = 0xf0b799,
  blush = 0xeb9f83
const tau = Math.PI * 2

// The waistcoat, its darts and the contrast binding use the same curved
// pattern. Distances are in metres, with the waist pivot just above the hips.
export function uniform(lite: boolean) {
  const b = new Shape(lite)
  const bands: Band[] = [
    [-0.026, 0.181, 0.137],
    [-0.013, 0.18, 0.135],
    [0.028, 0.17, 0.122],
    [0.082, 0.152, 0.108],
    [0.134, 0.14, 0.099],
    [0.18, 0.136, 0.096],
    [0.225, 0.141, 0.099, 0, 0.002],
    [0.276, 0.151, 0.108, 0, 0.008],
    [0.326, 0.162, 0.116, 0, 0.014],
    [0.366, 0.168, 0.117, 0, 0.014],
    [0.407, 0.167, 0.11, 0, 0.009],
    [0.449, 0.174, 0.098],
    [0.469, 0.176, 0.089],
    [0.485, 0.16, 0.084],
    [0.505, 0.114, 0.072],
    [0.521, 0.074, 0.06],
  ]
  b.loft(bands, navy, lite ? 20 : 36)
  function front(x: number, y: number, d = 0.003): XYZ {
    const i = bands.findIndex(([height]) => height >= y)
    const [y0, rx, rz, , z = 0] = bands[i - 1]
    const [y1, sx, sz, , w = 0] = bands[i]
    const t = (y - y0) / (y1 - y0)
    const a = x / (rx + (sx - rx) * t)
    return [x, y, z + (w - z) * t + (rz + (sz - rz) * t) * Math.sqrt(Math.max(0, 1 - a * a)) + d]
  }
  // White blouse between the lapels and a high double collar.
  b.surface(
    11,
    14,
    (u, t) => {
      const y = 0.325 + 0.194 * t
      const x = (2 * u - 1) * (0.001 + 0.074 * t)
      return [...front(x, y), white]
    },
    false
  )
  b.loft(
    [
      [0.488, 0.064, 0.06],
      [0.535, 0.055, 0.052, 0, 0.005],
      [0.6, 0.05, 0.05, 0, 0.013],
      [0.633, 0.055, 0.057, 0, 0.018],
    ],
    skin,
    18
  )
  b.loft(
    [
      [0.495, 0.079, 0.077, 0, 0.009],
      [0.514, 0.081, 0.078, 0, 0.01],
      [0.543, 0.07, 0.07, 0, 0.009],
      [0.55, 0.064, 0.066, 0, 0.008],
    ],
    shade,
    20
  )
  b.loft(
    [
      [0.508, 0.081, 0.079, 0, 0.01],
      [0.521, 0.082, 0.08, 0, 0.01],
      [0.546, 0.072, 0.072, 0, 0.009],
      [0.55, 0.069, 0.069, 0, 0.008],
    ],
    white,
    20
  )
  for (const s of [-1, 1]) {
    const p = (x: number, y: number, d?: number) => front(s * x, y, d)
    const collar: XYZ[][] = [
      [
        [s * 0.004, 0.503, 0.109],
        [s * 0.036, 0.492, 0.111],
        [s * 0.063, 0.434, 0.119],
      ],
      [
        [s * 0.018, 0.534, 0.095],
        [s * 0.064, 0.503, 0.096],
        [s * 0.079, 0.469, 0.099],
      ],
      [
        [s * 0.044, 0.547, 0.062],
        [s * 0.077, 0.529, 0.053],
        [s * 0.102, 0.499, 0.061],
      ],
    ]
    b.patch(collar, white, s > 0)
    b.tube([collar[0][0], collar[0][1], collar[0][2], collar[1][2], collar[2][2]], 0.0023, shade)
    b.tube([p(0.002, 0.326), p(0.019, 0.37), p(0.039, 0.421), p(0.06, 0.472), p(0.082, 0.509)], 0.004, piping)
    b.tube([p(0.012, 0.322), p(0.032, 0.37), p(0.056, 0.427), p(0.086, 0.489)], 0.002, seam)
    b.tube([p(0.067, 0.017), p(0.069, 0.162), p(0.08, 0.272), p(0.099, 0.38), p(0.117, 0.46)], 0.0018, seam)
    b.tube([p(0.002, -0.018), p(0.068, -0.014), p(0.117, 0.006), p(0.158, 0.04)], 0.0037, piping)
    b.tube([p(0.048, 0.112), p(0.087, 0.117), p(0.129, 0.128)], 0.006, seam)
    b.tube([p(0.048, 0.117), p(0.087, 0.122), p(0.129, 0.133)], 0.0028, piping)
    // Shoulder tabs, brass snaps and the tiny blue edge of the shoulder seam.
    b.tube(
      [
        [s * 0.086, 0.51, 0.027],
        [s * 0.126, 0.499, 0.031],
        [s * 0.159, 0.481, 0.024],
      ],
      0.008,
      seam
    )
    b.oval(s * 0.103, 0.512, 0.028, 0.007, 0.004, 0.008, gold)
  }
  b.tube(
    [
      front(-0.006, -0.018),
      front(-0.006, 0.095),
      front(-0.006, 0.165),
      front(-0.006, 0.231),
      front(-0.006, 0.29),
      front(0.002, 0.326),
    ],
    0.0026,
    piping
  )
  for (const y of [0.04, 0.103, 0.167, 0.232, 0.297]) {
    b.oval(...front(0.009, y, 0.006), 0.008, 0.008, 0.004, gold)
    b.oval(...front(0.009, y + 0.002, 0.009), 0.003, 0.003, 0.0015, white)
  }
  // The scarf folds round the standing collar. Each tail narrows and twists
  // independently so that it has a bright edge even when viewed from the side.
  for (const s of [-1, 1]) {
    b.tube(
      [
        [s * 0.049, 0.54, 0.04],
        [s * 0.05, 0.523, 0.076],
        [s * 0.026, 0.5, 0.1],
        [0, 0.476, 0.118],
      ],
      [0.015, 0.017, 0.02, 0.018],
      sky
    )
    b.tube(
      [
        [s * 0.048, 0.532, 0.067],
        [s * 0.032, 0.51, 0.094],
        [0, 0.481, 0.132],
      ],
      0.004,
      silk
    )
    b.surface(
      lite ? 7 : 13,
      10,
      (u, t) => {
        const w = (u - 0.5) * (0.034 + 0.011 * Math.sin(t * Math.PI))
        const x = 0.002 + s * (0.015 + 0.025 * t) + w
        const y = 0.477 - t * (s < 0 ? 0.117 : 0.088) - t * t * 0.014 * (u - 0.5) * s
        const fold = 0.005 * Math.sin(tau * u + 0.5 * t) - w * t * 0.28 * s
        return [...front(x, y, 0.019 + fold + (s > 0 ? 0.004 : 0)), u < 0.12 || u > 0.88 ? azure : s < 0 ? silk : sky]
      },
      false,
      true
    )
  }
  b.oval(0.002, 0.48, 0.123, 0.029, 0.022, 0.021, azure, [0, 0, 0.12])
  b.oval(-0.002, 0.482, 0.127, 0.024, 0.021, 0.02, sky, [0, 0, -0.27])
  b.tube(
    [
      [-0.023, 0.49, 0.136],
      [0, 0.489, 0.147],
      [0.019, 0.48, 0.14],
    ],
    0.0033,
    silk
  )
  // Enamel name badge and a pair of winged wheels.
  const plate = (x: number, y: number, w: number, h: number, d: number, col: number) => {
    b.patch(
      [
        [front(x, y, d), front(x + w, y, d)],
        [front(x, y + h, d), front(x + w, y + h, d)],
      ],
      col
    )
  }
  plate(0.06, 0.322, 0.082, 0.042, 0.008, gold)
  plate(0.063, 0.325, 0.076, 0.036, 0.01, white)
  plate(0.066, 0.328, 0.016, 0.03, 0.012, azure)
  for (let i = 0; i < 3; i++) plate(0.087, 0.333 + 0.009 * i, 0.031 + 0.007 * i, 0.003, 0.012, navy)
  b.oval(...front(-0.105, 0.368, 0.006), 0.014, 0.014, 0.006, gold)
  b.oval(...front(-0.105, 0.368, 0.011), 0.008, 0.008, 0.003, azure)
  for (const s of [-1, 1])
    for (let i = 0; i < 3; i++) {
      const y = 0.372 - 0.006 * i
      b.tube(
        [front(-0.105 + s * 0.01, y, 0.007), front(-0.105 + s * (0.036 - 0.005 * i), y + 0.008, 0.007)],
        [0.003, 0.001],
        gold
      )
    }
  return b.mesh('Waistcoat, scarf and badge')
}

export function servingTray(lite: boolean) {
  const b = new Shape(lite)
  const n = lite ? 32 : 48
  b.loft(
    [
      [-0.0185, 0.229, 0.15],
      [-0.016, 0.235, 0.155],
      [-0.005, 0.243, 0.161],
      [0.002, 0.245, 0.164],
    ],
    0x553126,
    n,
    0.32
  )
  b.loft(
    [
      [0.001, 0.239, 0.159],
      [0.003, 0.238, 0.158],
    ],
    0x89553a,
    n,
    0.32
  )
  // Continuous rounded brass rim around an open, flat serving surface.
  const superellipse = (a: number) => Math.sign(a) * Math.pow(Math.abs(a), 0.32)
  b.surface(n, 7, (u, t) => {
    const [x, y, z, color] = [
      [0.236, -0.014, 0.156, 0x71412c],
      [0.245, -0.007, 0.165, 0xb78045],
      [0.248, 0.021, 0.168, 0xa76831],
      [0.247, 0.025, 0.167, gold],
      [0.241, 0.025, 0.161, gold],
      [0.239, 0.021, 0.159, 0xab713f],
      [0.234, 0.002, 0.154, 0x81502d],
    ][Math.round(t * 6)]
    return [x * superellipse(Math.sin(u * tau)), y, z * superellipse(Math.cos(u * tau)), color]
  })
  const mesh = b.mesh('Serving tray')
  mesh.material.specular.setHex(0x463624)
  return mesh
}

// Arm meshes use normalized length on Y. A soft shoulder cap and full
// gathered elbows hide the joints through the entire range of the reach.
export function sleeve(s: number, upper: boolean, lite: boolean) {
  const b = new Shape(lite)
  if (upper) {
    b.loft(
      [
        [-0.165, 0.019, 0.016],
        [-0.143, 0.039, 0.037],
        [-0.104, 0.052, 0.054],
        [-0.048, 0.06, 0.062],
        [0.035, 0.065, 0.067],
        [0.16, 0.061, 0.061],
        [0.3, 0.055, 0.056],
        [0.53, 0.05, 0.05],
        [0.78, 0.046, 0.048],
        [0.864, 0.049, 0.051],
        [0.905, 0.045, 0.047],
        [0.965, 0.047, 0.047],
        [1, 0.047, 0.047],
      ],
      white,
      undefined,
      1,
      'top'
    )
    b.oval(0.052 * s, 0.37, 0, 0.006, 0.136, 0.035, navy)
    b.oval(0.055 * s, 0.37, 0, 0.005, 0.111, 0.029, piping)
    b.oval(0.057 * s, 0.37, 0, 0.005, 0.09, 0.024, navy)
    for (const k of [-1, 0, 1]) b.oval(0.061 * s, 0.365 + k * 0.04, 0, 0.003, 0.011, 0.016 - 0.003 * k, gold)
  } else {
    b.loft(
      [
        [0, 0.047, 0.047],
        [0.052, 0.048, 0.048],
        [0.142, 0.046, 0.048],
        [0.202, 0.05, 0.051],
        [0.28, 0.046, 0.046],
        [0.5, 0.042, 0.043],
        [0.658, 0.038, 0.038],
        [0.704, 0.041, 0.041],
        [0.766, 0.036, 0.037],
        [0.847, 0.034, 0.035],
      ],
      white,
      undefined,
      1,
      'bottom'
    )
    b.loft(
      [
        [0.77, 0.04, 0.04],
        [0.8, 0.042, 0.042],
        [0.988, 0.038, 0.038],
        [1.01, 0.035, 0.035],
      ],
      shade
    )
    b.loft(
      [
        [0.795, 0.042, 0.042],
        [0.814, 0.042, 0.042],
        [0.821, 0.041, 0.041],
      ],
      white
    )
    b.loft(
      [
        [0.929, 0.04, 0.04],
        [0.957, 0.0395, 0.0395],
      ],
      navy
    )
    b.oval(0.039 * s, 0.874, 0, 0.004, 0.028, 0.007, gold)
  }
  return b.mesh(s > 0 ? (upper ? 'Supporting sleeve' : 'Supporting forearm') : upper ? 'UpperArm' : 'Cuff')
}

// A quad cage shared by every pose. The webs between the fingers and the
// saddle of the thumb are part of the palm itself, with no overlapping caps.
function handSurface(lite: boolean, support: boolean, curl = 0) {
  const points: Vector3[] = [],
    colors: Color[] = [],
    faces: number[][] = []
  const skinTone = new Color(skin),
    warm = new Color(blush)
  const nail = new Color(0xef9f98),
    edge = new Color(0xffe6d5)
  function vertex(p: Vector3, tint = 0) {
    colors.push(skinTone.clone().lerp(warm, tint))
    return points.push(p) - 1
  }
  function bridge(a: number[], b: number[], thumb = false) {
    for (let i = 0; i < a.length; i++) {
      if (thumb && (i === 9 || i === 10)) continue
      const j = (i + 1) % a.length
      faces.push([a[i], a[j], b[j], b[i]])
    }
  }

  // Millimetres in hand space. +X runs from the little finger to the
  // index, +Y faces the load and +Z runs from the wrist to the fingertips.
  // Cross sections follow the raised heel of the hand under the tray.
  const rows = [
    // z, half width, depth, support height, serving height
    [-22, 27, 21, -6, 0],
    [-4, 30, 22, 1, 0],
    [8, 32, 23, 12, 0],
    [24, 35, 22, 27, 0],
    [43, 38, 21, 39, 0],
    [57, 40, 18, 45, 0],
    [69, 41, 16, 48, 1],
    [79, 41, 15, 50, 2],
    [88, 40, 12, 53, 3],
  ]
  const palm = rows.map(([z, width, depth, height, offset], i) =>
    Array.from({ length: 20 }, (_, j) => {
      // The central vertex of the opening is replaced by the thumb.
      if (i === 3 && j === 10) return -1
      const u = Math.max(-1, Math.min(1, (j < 10 ? j - 4 : 14 - j) / 4))
      const side = j === 9 || j === 19 ? 0 : j < 9 ? -1 : 1
      const x = u * width * (side ? 0.932 : 1.045)
      const knuckles = step(44, 87, z)
      const pad = Math.exp(-(((z - 34) / 28) ** 2))
      const ridge = j % 2 && side ? knuckles + pad * 0.36 : 0
      const mound = side > 0 ? pad * (u > 0 ? 6 : 3) * Math.abs(u) : 0
      // The soft pads flatten against the holder as the knuckles turn.
      const pressure = !support && side > 0 ? curl * knuckles * (1 - u * u) : 0
      const y =
        (support ? height : offset + knuckles * curl * 4) +
        side * (depth * (1 - 0.405 * u ** 4) + ridge * 2.85) +
        mound -
        5 * pressure
      return vertex(new Vector3(x, y, z - knuckles * (7 * u * u - 3 * u)), ridge * 0.4 + mound * 0.075)
    })
  )
  faces.push([...palm[0]].reverse())
  for (let i = 1; i < palm.length; i++) bridge(palm[i - 1], palm[i], i === 3 || i === 4)

  // Each finger has an arched nail, a broad finger pad and subtle changes
  // in thickness at the joints. Turn the section gradually at each bend.
  function finger(start: number[], joints: Vector3[], width: number, across: Vector3) {
    const axes = joints.slice(1).map((p, i) => p.clone().sub(joints[i]).normalize())
    let ring = start
    function section(bone: number, t: number, radius: number, tint: number, plate?: Color) {
      const centre = joints[bone].clone().lerp(joints[bone + 1], t)
      const dir = axes[bone].clone()
      const other = axes[bone + (t < 0.5 ? -1 : 1)]
      if (other) dir.lerp(other, 0.5 * step(0.54, 1, Math.max(t, 1 - t))).normalize()
      const normal = new Vector3().crossVectors(dir, across).normalize()
      across.crossVectors(normal, dir)
      const next = Array.from({ length: 8 }, (_, j) => {
        const dorsal = j <= 2 && plate
        const a = (j - 1) * (dorsal ? 0.67 : tau / 8)
        const point = centre
          .clone()
          .addScaledVector(across, Math.sin(a) * width * radius)
          .addScaledVector(normal, -Math.cos(a) * width * radius * (dorsal ? 1.085 : 1))
        // Curve the cuticle and the free edge in opposite directions.
        if (dorsal && j !== 1) point.addScaledVector(dir, 2.4 - 5 * t)
        const id = vertex(point, tint)
        if (dorsal) colors[id].copy(plate)
        return id
      })
      bridge(ring, next)
      ring = next
    }
    for (let i = 0; i < axes.length - 1; i++) {
      const r = 1 - 0.082 * i
      section(i, 0.34, r, 0.06)
      if (!lite) section(i, 0.72, r - 0.057, 0.025)
      section(i, 1, r + 0.06, 0.58)
    }
    const tip = axes.length - 1
    section(tip, 0.21, 0.854, 0.58)
    section(tip, 0.285, 0.864, 0.15, nail)
    section(tip, 0.63, 0.846, 0.26, nail)
    section(tip, 0.795, 0.77, 0.31, edge)
    section(tip, 0.93, 0.53, 0.42)
    section(tip, 1, 0.225, 0.33)
    faces.push(ring)
  }

  const distal = palm[palm.length - 1]
  const webs = [
    distal[19],
    ...[-20, 0, 20].map((x) => vertex(new Vector3(x, support ? 54 : 3 + curl * 4, 89 - (x < 0 ? 3 : 0)), 0.28)),
    distal[9],
  ]
  for (let i = 0; i < 4; i++) {
    const j = 2 * i
    const rim = [
      distal[j],
      distal[j + 1],
      distal[j + 2],
      webs[i + 1],
      distal[16 - j],
      distal[17 - j],
      distal[18 - j],
      webs[i],
    ]
    const base = points[rim[1]].clone().lerp(points[rim[5]], 0.5)
    const joints = [base]
    const length = [58, 74, 81, 74][i]
    const open = 0.08 + 0.044 * (3 - i)
    const angles = support ? [0.078, 0.008, 0.112] : [open, 1.6 * open, 2 * open]
    const grasp = [
      [0.24, 0.78, 1.15],
      [0.382, 1.04, 1.49],
      [0.48, 1.16, 1.72],
      [0.447, 1.084, 1.61],
    ][i]
    for (let k = 0; k < 3; k++) {
      const angle = angles[k] + (grasp[k] - angles[k]) * curl
      const splay = (i - 1.5) * (support ? 0.079 : 0.042 * (1 - curl))
      const axis = new Vector3(splay, Math.sin(angle), Math.cos(angle)).normalize()
      joints.push(joints[k].clone().addScaledVector(axis, length * [0.454, 0.29, 0.256][k]))
    }
    finger(rim, joints, [9.18, 10.1, 10.6, 10.35][i], new Vector3(1, 0, 0))
  }

  const thumb = [palm[2][9], palm[2][10], palm[2][11], palm[3][11], palm[4][11], palm[4][10], palm[4][9], palm[3][9]]
  const path = support
    ? [new Vector3(30, 36, 27), new Vector3(48, 47, 53), new Vector3(58, 53, 80), new Vector3(65, 57, 104)]
    : [
        new Vector3(30, 15, 27),
        new Vector3(36, 31, 34 - 6 * curl),
        new Vector3(39, 51, 42 - 14 * curl),
        new Vector3(34, 71 + 4 * curl, 53 - 21 * curl),
      ]
  finger(thumb, path, 12.35, support ? new Vector3(-0.5, 1, 0) : new Vector3(-1, 0.41, 0))

  // One Catmull-Clark pass across the entire closed hand. The same edge
  // index is used on both sides of each web, including at the thumb.
  const n = points.length
  const sums = points.map(() => new Vector3())
  const count = new Uint8Array(n)
  const edges = new Map<number, number>()
  const triangles: number[] = []
  for (const face of faces) {
    const center = new Vector3(),
      pigment = new Color(0)
    for (const j of face) {
      center.add(points[j])
      pigment.add(colors[j])
    }
    const mid = vertex(center.multiplyScalar(1 / face.length))
    colors[mid].copy(pigment.multiplyScalar(1 / face.length))
    const outline = face.map((a, i) => {
      const b = face[(i + 1) % face.length]
      sums[a].add(points[b]).add(center)
      count[a]++
      const key = Math.min(a, b) * n + Math.max(a, b)
      let id = edges.get(key)
      if (id === undefined) {
        id = vertex(points[a].clone().add(points[b]))
        colors[id].copy(colors[a]).lerp(colors[b], 0.5)
        edges.set(key, id)
      }
      points[id].add(center)
      return id
    })
    for (let i = 0; i < face.length; i++) {
      const prev = outline[(i + outline.length - 1) % outline.length]
      triangles.push(face[i], outline[i], mid, face[i], mid, prev)
    }
  }
  for (const id of edges.values()) points[id].multiplyScalar(0.25)
  for (let i = 0; i < n; i++) {
    const d = count[i]
    points[i].multiplyScalar(1 - 2 / d).addScaledVector(sums[i], 1 / (d * d))
  }
  // Opposite hands. The serving palm faces inward instead of upward.
  if (!support) triangles.reverse()
  const geo = new BufferGeometry()
  geo.setIndex(triangles)
  geo.setAttribute(
    'position',
    new Float32BufferAttribute(
      points.flatMap(({ x, y, z }) => (support ? [x, y, z] : [y, x, z])),
      3
    )
  )
  geo.scale(0.001, 0.001, 0.001)
  geo.setAttribute(
    'color',
    new Float32BufferAttribute(
      colors.flatMap((c) => [c.r, c.g, c.b]),
      3
    )
  )
  geo.computeVertexNormals()
  return geo
}

function handMesh(name: string, geometry: BufferGeometry) {
  const mesh = new Mesh(geometry, new MeshPhongMaterial({ vertexColors: true, specular: 0x171310, shininess: 22 }))
  mesh.name = name
  return mesh
}

export function supportPalm(lite: boolean) {
  const geo = handSurface(lite, true)
  // Register the highest pad against the underside in both mesh densities.
  geo.computeBoundingBox()
  geo.translate(0, 0.0675 - geo.boundingBox!.max.y, 0)
  return handMesh('Supporting palm', geo)
}

// Wrist to the axis of the cup. A quadratic path through a half-closed
// pose keeps the fingers from shortening as they wrap around the glass.
export const cupGrip = new Vector3(0.06, 0.063, 0.08)
export function servingHand(lite: boolean) {
  const open = handSurface(lite, false)
  const closed = handSurface(lite, false, 1)
  const control = handSurface(lite, false, 0.5)
  for (const key of ['position', 'normal'] as const) {
    const a = open.getAttribute(key),
      b = closed.getAttribute(key),
      c = control.getAttribute(key)
    for (let i = 0; i < c.array.length; i++) c.array[i] = 2 * c.array[i] - 0.5 * (a.array[i] + b.array[i])
    open.morphAttributes[key] = [b, c]
  }
  return handMesh('Palm', open)
}

export function legs(side: number, lite: boolean) {
  const stockings = 0xb68270
  const shin = new Shape(lite)
  shin.loft(
    [
      [-0.066, 0.027, 0.036, 0, 0.005],
      [0.014, 0.029, 0.035],
      [0.139, 0.027, 0.032],
      [0.31, 0.034, 0.04, 0, -0.006],
      [0.51, 0.045, 0.049, 0, -0.01],
      [0.656, 0.051, 0.054, 0, -0.009],
      [0.779, 0.05, 0.052, 0, -0.004],
      [0.902, 0.043, 0.043],
      [0.965, 0.044, 0.046],
      [1, 0.045, 0.045],
    ],
    stockings,
    undefined,
    1,
    'top'
  )
  const thigh = new Shape(lite)
  thigh.loft(
    [
      [0, 0.045, 0.045],
      [0.057, 0.046, 0.049],
      [0.21, 0.055, 0.062],
      [0.5, 0.057, 0.058],
      [0.84, 0.054, 0.053],
      [0.95, 0.047, 0.044],
      [1.01, 0.026, 0.028],
    ],
    stockings,
    undefined,
    1,
    'bottom'
  )
  const foot = new Shape(lite)
  foot.oval(0, -0.018, 0.027, 0.035, 0.038, 0.086, stockings, [0.21, 0, 0])
  foot.loft(
    [
      [-0.079, 0.024, 0.025, 0, -0.028],
      [-0.071, 0.025, 0.026, 0, -0.028],
      [-0.037, 0.031, 0.034, 0, -0.028],
      [-0.023, 0.032, 0.039, 0, -0.023],
    ],
    midnight,
    14,
    0.67
  )
  foot.loft(
    [
      [-0.079, 0.04, 0.05, 0, 0.113],
      [-0.073, 0.046, 0.058, 0, 0.11],
      [-0.064, 0.047, 0.067, 0, 0.105],
    ],
    midnight,
    16,
    0.81
  )
  foot.loft(
    [
      [-0.069, 0.046, 0.073, 0, 0.098],
      [-0.058, 0.047, 0.095, 0, 0.078],
      [-0.042, 0.048, 0.118, 0, 0.055],
      [-0.027, 0.049, 0.116, 0, 0.053],
      [-0.015, 0.043, 0.106, 0, 0.047],
      [-0.009, 0.039, 0.078, 0, 0.018],
      [0.004, 0.037, 0.051, 0, -0.009],
      [0.015, 0.033, 0.039, 0, -0.02],
    ],
    navy,
    18,
    0.83
  )
  foot.tube(
    [
      [-0.037, -0.014, 0.083],
      [0, -0.006, 0.114],
      [0.037, -0.014, 0.083],
    ],
    0.003,
    midnight
  )
  foot.oval(0, -0.007, 0.11, 0.015, 0.003, 0.006, gold)
  const contact = new CircleGeometry(1, 20)
    .rotateX(-Math.PI / 2)
    .scale(0.085, 1, 0.161)
    .translate(0, 0, 0.052)
  const color = new Float32Array(contact.getAttribute('position').count * 4)
  color[3] = 1
  contact.setAttribute('color', new Float32BufferAttribute(color, 4))
  const shadow = new Mesh(contact, new MeshBasicMaterial({ transparent: true, vertexColors: true, depthWrite: false }))
  return {
    leg: shin.mesh('Shin'),
    thigh: thigh.mesh('Pleat'),
    shoe: foot.mesh(side < 0 ? 'Left shoe' : 'Right shoe'),
    shadow,
  }
}

export function skirt(lite: boolean) {
  const b = new Shape(lite)
  const n = lite ? 24 : 40
  b.loft(
    [
      [0.454, 0.194, 0.137],
      [0.461, 0.194, 0.137],
      [0.565, 0.185, 0.134],
      [0.73, 0.178, 0.13],
      [0.837, 0.179, 0.127],
      [0.893, 0.171, 0.118],
      [0.953, 0.152, 0.105],
      [0.997, 0.134, 0.093],
    ],
    navy,
    n
  )
  b.loft(
    [
      [0.454, 0.195, 0.138],
      [0.462, 0.195, 0.138],
    ],
    seam,
    n
  )
  for (const s of [-1, 1]) {
    b.tube(
      [
        [s * 0.101, 0.462, 0.119],
        [s * 0.096, 0.566, 0.115],
        [s * 0.09, 0.736, 0.113],
        [s * 0.093, 0.836, 0.109],
        [s * 0.09, 0.891, 0.099],
      ],
      0.0024,
      seam
    )
  }
  const mesh = b.mesh('Skirt')
  const pos = mesh.geometry.getAttribute('position')
  const rest = pos.clone()
  // The hem follows the two knees separately. At the waistband the same
  // vertices follow the hip instead, so that the jacket never floats.
  function drape(hip: Vector3, left: Vector3, right: Vector3) {
    for (let i = 0; i < pos.count; i++) {
      const x = rest.getX(i),
        y = rest.getY(i),
        z = rest.getZ(i)
      const blend = step(-0.076, 0.076, x),
        hem = step(0.93, 0.469, y)
      const kneeX = (1 - blend) * (left.x + 0.093) + blend * (right.x - 0.093)
      const kneeZ = (1 - blend) * left.z + blend * right.z
      const rise = (1 - blend) * left.y + blend * right.y - 0.49
      pos.setXYZ(
        i,
        x + hip.x + (kneeX - hip.x) * hem,
        y + (hip.y - 0.876) * (1 - hem) + rise * hem,
        z + hip.z + (kneeZ - hip.z) * hem
      )
    }
    pos.needsUpdate = true
    mesh.geometry.computeVertexNormals()
  }
  return { mesh, drape }
}
