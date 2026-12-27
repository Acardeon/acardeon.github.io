import { CatmullRomCurve3, Group, MathUtils, Vector3 } from 'three'
import { clamp, random } from './mesh.js'
import { Shape, type XYZ } from './shape.js'

const pi = Math.PI
const tau = 2 * pi
const blend = (a: number, b: number, t: number) => {
  const u = clamp(t, 0, 1)
  const c = (s: number) => Math.round(((a >> s) & 255) * (1 - u) + ((b >> s) & 255) * u)
  return (c(16) << 16) | (c(8) << 8) | c(0)
}
const bell = (x: number) => Math.exp(-x * x)
const smooth = (a: number, b: number, x: number) => MathUtils.smoothstep(x, a, b)
const palette = [
  // skin, cheek, hair, sunlit strands, eyebrows, iris
  [0xf1ba94, 0xce735a, 0x76604a, 0xc0ad8e, 0x623e2a, 0x8e683d],
  [0xc99074, 0xad5745, 0x6a483d, 0x95816d, 0x44291e, 0x5d714f],
  [0xd6a088, 0xb76859, 0x2d211e, 0x705543, 0x35231b, 0x453731],
  [0xe1a77d, 0xbc6045, 0x78583c, 0xcfac76, 0x674832, 0x789794],
  [0xe5a075, 0xc0593b, 0xbc7e3b, 0xf5c679, 0x8c532a, 0x7299a3],
  [0xe8a787, 0xc6604a, 0x77706a, 0xc4b49f, 0x674437, 0x815b42],
  [0xf0b799, 0xdb756a, 0x482621, 0x85432e, 0x602f26, 0x548576],
]

// The head is modelled in millimetres. Each profile is a horizontal
// slice from the chin to the crown, with a different front and back radius.
function anatomy(m: number) {
  const [skin, blush, hair, light, brow, iris] = palette[m]
  const width = [79, 87, 81, 87, 90, 90, 83][m],
    jaw = [0.755, 0.84, 0.793, 0.815, 0.864, 0.815, 0.67][m]
  const chin = [116, 110, 117, 116, 110, 110, 100][m],
    cheek = [2.1, 1.8, 3.8, 2.4, 4.5, 8, 5][m]
  const profile = [
    [-chin, 0.03, 72, -70],
    [-chin + 4, m === 4 ? 0.31 : m === 2 ? 0.322 : 0.244, 87, -42],
    [-chin + 13, jaw * (m === 4 ? 0.684 : 0.71), 93, -10],
    [-76, jaw * 0.988, 94, 49],
    [-58, jaw + 0.059, 96, 72],
    [-36, (jaw + 0.962) * 0.54, 93, 91],
    [-15, 0.982, 91, 99],
    [3, 0.98, 91, 103],
    [23, 1, 96, 106],
    [46, 0.998, 94, 104],
    [70, 0.925, 85, 96],
    [90, 0.8, 71, 81],
    [106, 0.605, 53, 60],
    [115, 0.415, 35, 39],
    [120, 0.221, 19, 21],
    [121.65, 0.095, 8, 9],
    [122, 0.005, 0.35, 0.4],
  ]
  function slice(y: number) {
    y = clamp(y, -chin, 121.999)
    let i = 0
    while (y > profile[i + 1][0]) i++
    const a = profile[i],
      b = profile[i + 1],
      p = profile[Math.max(0, i - 1)],
      q = profile[Math.min(profile.length - 1, i + 2)]
    const t = (y - a[0]) / (b[0] - a[0])
    const interp = (k: number) =>
      a[k] +
      0.5 * t * (b[k] - p[k] + t * (2 * p[k] - 5 * a[k] + 4 * b[k] - q[k] + t * (3 * (a[k] - b[k]) + q[k] - p[k])))
    return { w: width * interp(1), front: interp(2), back: interp(3) }
  }
  const span = [34, 35, 33, 36.4, 35, 35, 35][m]
  // Individual nasal bones, tip, nostril wings and philtrum are formed
  // on the same skin as the cheeks. Coordinates are relative to the eyes.
  const [length, wing, tip, bridge, bulb, crook] = [
    [37, 12, 30, 10.8, 9.3, 0.7],
    [33, 14.4, 21, 13, 12.6, -0.8],
    [41, 13.75, 26, 12.7, 13.5, 1.55],
    [36, 13, 24, 11.8, 11, -0.9],
    [32, 14.6, 20.5, 13.4, 12.4, 0.4],
    [36, 15, 24.5, 13.6, 13.4, 1.9],
    [30, 10.9, 17.5, 9.4, 9.1, -0.4],
  ][m]
  const trough = [0.44, 0.68, 0.78, 1.18, 0.79, 1.03, 0.3][m]
  const hollow = [4.9, 4, 2.4, 3.8, 0.7, 1.2, 1.85][m]
  const age = [0.22, 0.53, 0.78, 0.85, 0.66, 1, 0.21][m]
  function detail(x: number, y: number) {
    const d = Math.abs(x)
    const eye = bell((d - span) / 22)
    const fold = bell((d - 43) / 22) * bell((y + 25) / 18)
    const snout = bell(d / 31) * bell((y + 59) / 18)
    const q = y + length
    const n = Math.abs(x - crook * bell(q / 19))
    const base = smooth(m === 2 ? -10 : -8, 4, q)
    const bone = tip * 0.7 * bell((q - 14) / 23) * bell(n / bridge) * base
    const nose =
      bone +
      tip * 0.438 * bell((q - 4) / 9.3) * bell((n / bulb) ** 1.58) * base +
      11.8 * bell((n - wing) / 6.7) * bell((q - 1.6) / 6.6) +
      3 * bell(n / 4.7) * bell((q + 3) / 5)
    const upperLip = (m === 2 ? 0.8 : 1.6) * bell((d - 5.8) / 3.2) * bell((y + 47) / 8)
    const lid = bell((d - span - 2) / 18) * bell((y + 12.6) / 6.1)
    const sockets = -7.6 * eye * bell(y / 13) + (m === 4 ? 6.3 : 4.7) * eye * bell((y - 18) / 10)
    const smile = age * bell((d - 27 + (y + 43) * 0.49) / 4) * bell((y + 50) / 17)
    const chinPad = bell(d / 24) * bell((y + 92) / 14)
    return (
      cheek * fold +
      sockets +
      nose +
      upperLip +
      1.94 * snout +
      trough * 3.65 * lid -
      3.2 * smile +
      (m === 0 ? 5.4 : 3.1) * chinPad -
      hollow * bell((d - 56) / 17) * bell((y + 49) / 20) -
      2 * bell(d / 16) * bell((y + 76) / 5)
    )
  }
  function depth(x: number, y: number) {
    const { w, front, back } = slice(y)
    const t = Math.sqrt(Math.max(0, 1 - (x / w) ** 2))
    return (front - back) * 0.5 + (front + back) * 0.5 * t ** 0.73 + detail(x, y)
  }
  function paint(x: number, y: number, c: number) {
    const d = Math.abs(x),
      front = smooth(0.04, 0.62, c)
    let color = blend(skin, 0x894029, 0.36 * (1 - front) + 0.29 * bell((y + chin) / 10))
    color = blend(
      color,
      blush,
      front * (0.35 * bell((d - 48) / 25) * bell((y + 27) / 18) + 0.24 * bell(x / 18) * bell((y + 29) / 20))
    )
    color = blend(color, 0x6f3024, front * (m === 3 ? 0.73 : 0.38) * bell((d - span) / 24) * bell((y + 1) / 15))
    color = blend(color, 0xffdfb1, front * 0.22 * bell(x / 37) * bell((y - 48) / 32))
    const beard = smooth(0, 11, -y - 50 + 15 * bell((d - 65) / 24) - 3 * bell((d - 26) / 13)) * (1 - smooth(65, 92, d))
    color = blend(color, m === 3 ? 0x604536 : 0x5f4c46, beard * front * [0.13, 0.19, 0.15, 0.57, 0.17, 0.095, 0][m])
    const q = y + length
    const ochre = 0xffcf9a,
      shadow = 0x663333
    const orbital = bell((d - span) / 22) * bell((y + 10) / 9)
    const bags = bell((d - span - 2) / 21) * bell((y + 18 - 0.016 * (d - span) ** 2) / 3.8)
    const crease = bell((d - 27 + (y + 43) * 0.49) / 4.3) * bell((y + 50) / 19)
    const pores = Math.sin(38.33 * x + 59.42 * y) * Math.sin(32.7 * x - 35.3 * y)
    color = blend(color, 0x522837, front * trough * (0.24 * orbital + 0.23 * bags))
    color = blend(
      color,
      shadow,
      front *
        (0.29 * bell((q + 5) / 4) * bell(x / 19) +
          0.2 * bell((d - wing - 6) / 3.9) * bell(q / 9) +
          0.25 * age * crease +
          0.24 * bell((y + 76) / 5) * bell(x / 18) +
          0.068 * pores ** 2)
    )
    color = blend(
      color,
      ochre,
      front * (0.26 * bell((q - 6) / 6) * bell(x / 6) + 0.16 * bell((d - 51) / 15) * bell((y + 23) / 9))
    )
    color = blend(
      color,
      0x80362c,
      front * (0.23 * bell((d - 65) / 18) * bell((y + 45) / 23) + 0.14 * bell((d - 19) / 13) * bell((y + 4) / 13))
    )
    if (m === 1) color = blend(color, 0x5c4c48, 0.39 * smooth(30, 99, y) + 0.13 * (1 - front))
    if (m === 2) color = blend(color, 0x4c261c, front * 0.17 * smooth(46, 75, y))
    if (m === 3)
      color = blend(
        color,
        0x664332,
        front * (0.42 * bell((d - 14) / 15) * bell((y + 52) / 7) + 0.22 * bell(x / 18) * bell((y + 93) / 21))
      )
    if (m === 5)
      color = blend(
        color,
        0xd66c67,
        front * (0.31 * bell(x / 17) * bell(q / 13) + 0.29 * bell((d - 48) / 25) * bell((y + 24) / 14))
      )
    return color
  }
  return {
    skin,
    blush,
    hair,
    light,
    brow,
    iris,
    width,
    chin,
    span,
    slice,
    depth,
    paint,
    detail,
    length,
    wing,
    age,
    crook,
  }
}
type Anatomy = ReturnType<typeof anatomy>

function portrait(m: number, a: Anatomy, lite: boolean) {
  const { skin, blush, chin, slice, paint, detail, depth } = a
  const b = new Shape(lite)
  b.surface(lite ? 64 : 112, lite ? 52 : 92, (u, v) => {
    // Spend most of the rings on the eyes, nose, cheeks and lips.
    const y =
      v < 0.16
        ? -chin + (chin - 80) * (v / 0.16) ** 1.32
        : v < 0.762
          ? -80 + (v - 0.16) * 184
          : 122 - (122 - 30.768) * Math.pow((1 - v) / 0.238, 1.52)
    const { w, front, back } = slice(y)
    const angle = tau * u - 0.629 * Math.sin(tau * u)
    const c = Math.cos(angle),
      x = w * Math.sin(angle)
    const z =
      (front - back) * 0.5 + (front + back) * 0.5 * (c < 0 ? c : c ** 0.73) + detail(x, y) * smooth(0.05, 0.4, c)
    return [x, y, z, paint(x, y, c)]
  })
  for (const s of [-1, 1]) {
    const x = s * (a.width - 1)
    b.oval(x, -14, -2, 15, 28, 12, blend(skin, blush, 0.34), [0.16, 0, -s * 0.23])
    b.oval(x + s * 5, -12, 7, 7, 16, 5, blend(blush, 0x733727, 0.39), [0.18, 0, -s * 0.25])
    b.tube(
      [
        [x + s * 3, -23, 10],
        [x + s * 8, -7, 11],
        [x + s * 5, 1, 10],
        [x - s * 2, -6, 9],
      ],
      [1.4, 2.6, 3, 1],
      skin,
      6,
      9
    )
    b.oval(x, -22, 10, 5, 7, 5, skin)
  }
  const { length, wing: nose, crook } = a
  for (const s of [-1, 1]) {
    const under: XYZ[] = [],
      rim: XYZ[] = []
    for (let i = 0; i < 7; i++) {
      const t = i / 6,
        x = crook + s * nose * (0.476 + 0.67 * t)
      const y = -length - 1.9 + 2.25 * Math.sin(t * pi) + 0.6 * t
      under.push([x, y, depth(x, y) + 0.57])
      const X = crook + s * nose * (1.09 + 0.35 * Math.sin(t * pi)),
        Y = -length - 3 + 10 * t
      rim.push([X, Y, depth(X, Y) + 0.36])
    }
    b.tube(under, [0.29, 1, 1.49, 1.53, 1.47, 1.01, 0.26], 0x69362b, 7, 9)
    b.tube(rim, [0.03, 0.54, 0.67, 0.62, 0.47, 0.29, 0.03], blend(skin, 0x713123, 0.44), 5, 7)
    if (m !== 6) {
      const curve: XYZ[] = []
      for (let j = 0; j <= 5; j++) {
        const k = j / 5,
          x = s * (nose * 1.49 + 18 * k - 4 * k * k),
          y = -length - 3 - k * 30
        curve.push([x, y, depth(x, y) + 0.36])
      }
      b.tube(curve, [0.06, 0.55, 0.72, 0.69, 0.38, 0.04], blend(skin, 0x8b3c2a, m === 5 ? 0.49 : 0.29), 5, 7)
    }
  }
  if (m === 3 || (!lite && (m === 4 || m === 1))) {
    const rng = random(668)
    for (let i = 0; i < (m === 3 ? (lite ? 185 : 660) : 130); i++) {
      const x = (rng() - 0.5) * 138,
        y = -39 - rng() * 70
      if (
        y > -52 + Math.abs(x) * 0.17 ||
        Math.abs(x) > slice(y).w * 0.91 ||
        (Math.abs(x) < 26 && Math.abs(y + 63) < 19)
      )
        continue
      const z = depth(x, y)
      b.oval(
        x,
        y,
        z + 0.39,
        m === 3 ? 0.58 : 0.34,
        m === 3 ? 1.67 : 0.66,
        0.68,
        blend(0x513524, m === 3 ? a.light : skin, m === 3 ? rng() * 0.52 : 0.68),
        [0.14, 0, x * 0.007],
        5
      )
    }
  }
  if (m === 2 || m === 0 || m === 4) {
    for (const s of [-1, 1]) {
      const line: XYZ[] = []
      for (let j = 0; j <= 6; j++) {
        const x = s * (4 + (3.1 * j) / 6 + Math.sin(j * 0.68)),
          y = (m === 2 ? 18 : 9) + j * (m === 2 ? 2.45 : 2.8)
        line.push([x, y, depth(x, y) + 0.46])
      }
      b.tube(line, [0.08, 0.4, 0.69, 0.76, 0.57, 0.45, 0.04], blend(skin, 0x722e1e, m === 2 ? 0.33 : 0.215), 5, 9)
    }
  }
  if (m === 5 || m === 2 || m === 3 || m === 4)
    for (let j = 0; j < (m === 5 ? 3 : 2); j++) {
      const line: XYZ[] = []
      for (let i = -5; i <= 5; i++) {
        const x = i * (m === 2 ? 7.85 : 7.7),
          y = (m === 2 ? 40 : 32) + 8 * j + Math.sin(i * 0.65 + j) * 1.3 + 0.002 * x * x
        line.push([x, y, depth(x, y) + 0.36])
      }
      b.tube(
        line,
        line.map((_, i) => 0.57 * Math.sin((pi * i) / 10) + 0.01),
        blend(skin, 0x7d3523, 0.36),
        5,
        11
      )
    }
  const model = b.mesh('Face')
  model.material.specular.setHex(m === 1 ? 0x292527 : 0x1d1413)
  model.material.shininess = m === 1 ? 28 : 18
  return model
}

function mouth(m: number, a: Anatomy, lite: boolean) {
  const g = new Group()
  const b = new Shape(lite)
  const w = [24, 28, 27, 21, 27, 36, 27][m],
    h = [0.88, 2.38, 1.22, 6.9, 0.85, 1.49, 1.5][m]
  const smile = [-2.8, -1.5, 2.22, 1.2, -3.25, 8.4, 5.9][m]
  const tint = m === 6 ? 0xbb4651 : blend(a.blush, a.skin, 0.13)
  const middle = [-61, -61, -68, -64, -61, -62, -59][m]
  function curve(t: number) {
    const x = w * t
    const v = Math.sqrt(Math.max(0, 1 - t * t))
    const y =
      smile * t * t +
      0.92 * Math.sin(t * 2.7) +
      (m === 5 ? 2.45 * t : m === 2 ? 2.56 * t * t * t - 0.92 * t : m === 3 ? -1.35 * t : 0)
    const z = a.depth(x, y + middle) + 1.4
    return { x, y, z, v, top: y + v * h, base: y - v * h }
  }
  b.surface(
    25,
    4,
    (u, v) => {
      const { x, z, base, top } = curve(u * 2 - 1)
      return [
        x,
        base + (top - base) * v,
        z,
        blend(0x321720, 0x9b3b40, 0.65 * bell((v - 0.12) / 0.15) * bell((u - 0.56) / 0.29)),
      ]
    },
    false
  )
  for (const s of [-1, 1]) {
    b.surface(
      lite ? 18 : 32,
      6,
      (u, v) => {
        const t = u * 2 - 1
        const { x, z, base, top, v: pad } = curve(t)
        const bow =
          (s === 1 ? 3.9 + 1.55 * bell((Math.abs(t) - 0.23) / 0.17) : 5.8) * (m === 6 ? 1 : m === 2 ? 0.94 : 0.74)
        const y = (s === 1 ? top : base) + s * pad * bow * v
        return [
          x,
          y,
          z + pad * (1.4 + 2.1 * Math.sin(pi * v) - 3.4 * v * v),
          blend(tint, s === 1 ? 0x924031 : 0xf29881, s === 1 ? 0.28 : 0.49),
        ]
      },
      false,
      s < 0
    )
  }
  if (m === 2) {
    for (const s of [-1, 1]) {
      const { x, z, y } = curve(s * 0.965)
      b.tube(
        [
          [x - s, y - 0.2, z],
          [x + s * 1.1, y - 0.45, z - 1],
          [x + s * 3.1, y - 2.8, z - 2.1],
        ],
        [0.35, 0.96, 0.04],
        0x965144,
        6,
        6
      )
    }
  }
  if (m === 0 || m === 3)
    for (const s of [-1, 1]) {
      const roots: XYZ[] = []
      for (let j = 0; j <= 5; j++) {
        const u = j / 5,
          x = s * (0.2 + 27 * u),
          y = (m === 0 ? -50 : -52) - 6 * u * u
        roots.push([x, y - middle, a.depth(x, y) + 1.7])
      }
      b.tube(roots, [2.1, 3.34, 3.45, 3.2, 2.3, 0.13], m === 0 ? 0x986237 : 0x735236, 7, 10)
      const rng = random(313)
      for (let j = 0; j < (lite ? 14 : 36); j++) {
        const t = rng(),
          x = s * (t * 24 + 0.5),
          y = (m === 0 ? -47 : -49) - 6 * t * t - rng() * 3
        const z = a.depth(x, y) + 4.65
        b.tube(
          [
            [x, y - middle, z - 0.9],
            [x + s * 1.7, y - middle - 2, z + 0.57],
            [x + s * 3.85, y - middle - 5 + rng(), z],
          ],
          [0.3, 0.64, 0.06],
          blend(a.brow, a.light, rng() * 0.78),
          4,
          3
        )
      }
    }
  g.add(b.mesh('Mouth'))
  g.position.y = middle
  return g
}

function gaze(m: number, a: Anatomy, lite: boolean) {
  const { depth, span, skin, brow, iris } = a
  const root = new Group(),
    eyes = new Group(),
    stalk = new Shape(lite),
    rim = new Shape(lite),
    pupil = new Shape(lite)
  eyes.name = 'Eyes'
  root.add(eyes)
  const half = [17.1, 17, 18.4, 18.8, 16.9, 17.4, 20.6][m],
    open = [6.75, 7.6, 6.32, 9.55, 7.3, 6.41, 10.8][m]
  const slopes = [1.35, 1, -1.25, 0.45, -0.7, 1.8, 2.1]
  const brows: { eyebrow: ReturnType<Shape['mesh']>; height: number; s: number }[] = []
  for (const s of [-1, 1]) {
    const center = span * s
    function edge(t: number) {
      const x = center + half * t
      const chord = Math.pow(Math.max(0, 1 - t * t), 0.78)
      const y = s * slopes[m] * t + chord * t * s * [1.15, 0.45, -1, -1.18, 0.76, 1.15, 0][m]
      return { x, top: y + open * chord, bottom: y - open * 0.76 * chord }
    }
    function surface(x: number, y: number) {
      const t = (x - center) / half
      return depth(x, y) + 1.4 + 7.3 * Math.max(0, 1 - t * t - 0.66 * (y / open) ** 2)
    }
    const n = lite ? 13 : 21
    stalk.surface(
      n,
      9,
      (u, v) => {
        const { x, top, bottom } = edge(2 * u - 1),
          y = bottom + v * (top - bottom)
        return [
          x,
          y,
          surface(x, y),
          blend(0xfff9e9, 0x88564c, (m === 2 ? 0.24 : 0.08) + Math.abs(2 * u - 1) ** 3 * 0.5 + v ** 4 * 0.28),
        ]
      },
      false
    )
    for (const upper of [false, true]) {
      const lid: XYZ[] = [],
        fold: XYZ[] = []
      for (let j = 0; j <= 10; j++) {
        const t = (j - 5) / 5,
          { x, top, bottom } = edge(t)
        const y = upper ? top : bottom
        lid.push([x, y, surface(x, y) + 0.17])
        const k = y + (upper ? 5.3 : -5.5) * Math.sqrt(1 - t * t)
        fold.push([x, k, depth(x, k) + 0.45])
      }
      const shade = upper ? blend(brow, 0x220d0c, m === 6 ? 0.91 : 0.52) : blend(skin, 0x862d24, 0.49)
      stalk.tube(
        lid,
        lid.map((_, j) => 0.28 + (upper ? 1.54 : 1.04) * Math.sin((j * pi) / 10)),
        shade,
        6,
        13
      )
      rim.tube(
        fold,
        fold.map((_, j) => 0.04 + (upper ? 0.68 : 0.85) * Math.sin((j * pi) / 10)),
        blend(skin, 0x7d301d, m === 3 ? 0.59 : 0.32),
        5,
        12
      )
      if (!upper && (m === 5 || m === 2 || m === 3)) {
        for (let i = 0; i < 2; i++) {
          const l: XYZ[] = []
          for (let j = 0; j <= 4; j++) {
            const x = center + s * (half + 2 + j * 3.1),
              y = -2.6 - i * 3.7 - (0.28 + i) * j
            l.push([x, y, depth(x, y) + 0.27])
          }
          rim.tube(l, [0.12, 0.62, 0.65, 0.38, 0.04], blend(skin, 0x903a2b, 0.54), 5, 6)
        }
      }
    }
    if (m !== 1) {
      // Soft lower-lid bags, cheek folds and tear ducts track the orbital rim.
      const bag: XYZ[] = [],
        shine: XYZ[] = []
      for (let j = 0; j <= 10; j++) {
        const t = (j - 5) / 5,
          x = center + s * (half * t + 2),
          y = -8.2 - (5 + 5 * a.age) * Math.sqrt(1 - t * t) + t * 1.7
        bag.push([x, y, depth(x, y) + 0.38])
        shine.push([x, y + 2, depth(x, y + 2) + 0.32])
      }
      const widths = bag.map((_, j) => 0.035 + (0.21 + a.age * 0.45) * Math.sin((j * pi) / 10))
      rim.tube(bag, widths, blend(skin, 0x884331, 0.17 + 0.36 * a.age), 5, 11)
      rim.tube(shine, widths, blend(skin, 0xc87c60, 0.21), 5, 11)
      const corner = edge(-s)
      stalk.oval(
        corner.x + s * 1.32,
        corner.top,
        depth(corner.x, corner.top) + 1.4,
        1.7,
        0.96,
        0.8,
        0xbd6c5a,
        undefined,
        6
      )
    }
    const eyeX = center - s * 1.55,
      eyeY = open * 0.07 + (m === 3 ? 1.1 : 0)
    const rings = [0, 0.43, 0.48, 0.54, 0.79, 0.9, 0.95, 1]
    const radius = m === 6 ? 8.8 : m === 3 ? 7.1 : m === 2 ? 8.58 : m === 5 ? 7.66 : 7.43
    pupil.surface(
      lite ? 15 : 24,
      rings.length,
      (u, v) => {
        const r = rings[Math.round(v * (rings.length - 1))]
        const x = eyeX + radius * r * Math.cos(tau * u)
        const y = eyeY + Math.min(open * 0.81, radius) * r * Math.sin(tau * u)
        const pigment =
          r < 0.51
            ? 0x100d0e
            : r > 0.92
              ? 0x36211c
              : blend(iris, 0x281a1c, 0.27 + 0.31 * Math.sin(tau * u) + 0.13 * Math.sin(9 * tau * u))
        return [x, y, surface(x, y) + 1.19 - r * r * 0.55, pigment]
      },
      true,
      true
    )
    for (const [dx, dy, r] of [
      [-2.42, 2.7, 1.85],
      [2.43, -1.7, 0.86],
    ]) {
      const x = eyeX + dx,
        y = eyeY + dy
      pupil.oval(x, y, surface(x, y) + 1.78, r, r, 0.73, 0xfffcf4, undefined, 6)
    }
    const arc = new Shape(lite)
    const lift = [-6, -1.8, 1.45, -3, -3.5, 2.1, 4][m]
    const height = [15, 18, 19, 19, 16, 20, 23][m] + s * [0.5, 1.4, 2.78, 3.8, 0.4, 2, 1.6][m]
    const path: XYZ[] = []
    for (let i = 0; i < 8; i++) {
      const t = i / 7,
        x = s * (t * 44 - 20),
        y = (1 - t) * lift + [3.7, 5, 4.2, 6, 3.6, 4.9, 6][m] * Math.sin(pi * t) - 4.5 * t
      path.push([x, y, depth(center + x, height + y) + 2])
    }
    arc.tube(
      path,
      [1.3, 4, 4.7, 4.65, 4.15, 3.1, 2.25, 0.25].map((d) => d * (m === 6 ? 0.67 : m === 5 ? 0.79 : 1)),
      brow,
      7,
      12
    )
    if (!lite)
      for (let i = 0; i < 15; i++) {
        const k = i / 14,
          t = k * 0.865,
          x = s * (t * 44 - 20),
          y = (1 - t) * lift + [3.7, 5, 4.2, 6, 3.6, 4.9, 6][m] * Math.sin(pi * t) - 4.5 * t
        const z = depth(center + x, height + y) + 5
        arc.tube(
          [
            [x, y - 2, z],
            [x + s * 2.7, y + 1, z + 0.86],
            [x + s * 5.9, y + 3.8 - 5.2 * t, z - 0.87],
          ],
          [0.17, 0.65, 0.07],
          blend(brow, a.light, 0.16 + 0.13 * Math.cos(i * 2.3)),
          4,
          3
        )
      }
    const eyebrow = arc.mesh('Brow')
    root.add(eyebrow)
    eyebrow.position.set(center, height, 0)
    brows.push({ eyebrow, height, s })
  }
  const pupils = pupil.mesh('Gaze')
  eyes.add(pupils, stalk.mesh('Eyelids'))
  root.add(rim.mesh('Eye folds'))
  function pose(t: number, x = 0, y = 0, anger = 0, drink = 0, smoke = 0) {
    const cycle = (t + 0.71 * m) % (3.37 + m * 0.187)
    const blink = t ? 1 - smooth(0.015, 0.102, Math.abs(cycle - 1.6)) : 0
    const focus = Math.max(drink, smoke)
    eyes.visible = true
    eyes.scale.y = Math.max(0.035, (1 - 0.95 * blink) * (1 - 0.32 * anger - 0.27 * focus))
    const offset = t ? Math.sin(t * 1.2 + m) * 0.42 : 0
    pupils.position.set(clamp(x * 550 + offset, -2.35, 2.35), clamp(y * 450, -1.1, 1.1), 0)
    for (const { eyebrow, height, s } of brows) {
      eyebrow.rotation.z = s * (anger * 0.26 + 0.06 * focus)
      eyebrow.position.y = height - 4 * anger + 2 * drink + offset
    }
  }
  return { root, eyes, pose }
}

export function face(m: number, lite: boolean) {
  const a = anatomy(m)
  const head = new Group(),
    sculpture = new Group()
  head.name = 'Head'
  head.add(sculpture)
  sculpture.scale.setScalar(0.001)
  const look = gaze(m, a, lite),
    lips = mouth(m, a, lite)
  sculpture.add(portrait(m, a, lite), look.root, lips, hairStyle(m, a, lite))
  const chin = new Group(),
    anchor = new Group()
  chin.name = 'Chin'
  chin.position.set(0, -a.chin * 0.001, 0.083)
  anchor.name = 'Lips'
  anchor.position.set(-0.002, lips.position.y * 0.001, 0.105)
  head.add(chin, anchor)
  if (m !== 6) head.scale.setScalar(1.13)
  function pose(t: number, x = 0, y = 0, anger = 0, drink = 0, smoke = 0) {
    look.pose(t, x, y, anger, drink, smoke)
    const purse = Math.max(drink, smoke)
    lips.scale.set(1 - 0.13 * purse, 1 - 0.28 * purse, 1 + 0.03 * purse)
    lips.position.y = anchor.position.y * 1000 - 0.95 * anger
  }
  return { head, eyes: look.eyes, pose }
}

function hairStyle(m: number, a: Anatomy, lite: boolean) {
  const b = new Shape(lite),
    rnd = random(631 * m + 248)
  const { hair, light, width } = a
  const shade = blend(hair, 0x170e0a, 0.41)
  function lock(line: XYZ[], r: number, hue: number, flat = 0.49) {
    const curve = new CatmullRomCurve3(line.map((p) => new Vector3(...p)))
    const rows = m === 2 || m === 3 ? (lite ? 9 : 17) : lite ? 7 : 13
    const frames = Array.from({ length: rows }, (_, j) => {
      const t = j / (rows - 1),
        point = curve.getPoint(t),
        axis = curve.getTangent(t)
      const normal = new Vector3(point.x, point.y - 29, point.z + 2).normalize()
      const side = normal.cross(axis).normalize()
      return {
        point,
        side,
        out: axis.clone().cross(side),
        size: r * (0.025 + Math.pow(Math.sin((0.114 + 0.886 * t) * pi), 0.68)),
      }
    })
    b.surface(lite ? 6 : 9, rows, (u, v) => {
      const { point, side, out, size } = frames[Math.round(v * (rows - 1))]
      const p = point
        .clone()
        .addScaledVector(side, -Math.sin(u * tau) * size)
        .addScaledVector(out, Math.cos(u * tau) * size * flat)
      return [p.x, p.y, p.z, blend(hue, light, Math.max(0, Math.cos(u * tau + 0.4)) ** 4 * 0.39)]
    })
  }
  if (m === 1) {
    // Steel arch over two curved, smoked lenses.
    for (const s of [-1, 1]) {
      const lens = (u: number, v: number, add = 0): XYZ => {
        const t = u * tau
        const dx = 31 * Math.sin(t),
          dy = 18 * Math.cos(t) + 0.136 * dx
        const x = 40 + v * dx
        return [s * x, 1 + dy * v, 117 - 0.0053 * (x - 26) ** 2 - 3 * v * v + add]
      }
      b.surface(
        lite ? 22 : 34,
        10,
        (u, v) => {
          const [x, y, z] = lens(u, v)
          let tint = blend(0x080d15, 0x304550, 0.07 + 0.75 * smooth(-9, 21, y))
          tint = blend(tint, 0x7d9bb5, 0.32 * bell((Math.abs(x) - 0.42 * y - 57) / 4))
          return [x, y, z, tint]
        },
        true,
        s < 0
      )
      const ring: XYZ[] = []
      for (let j = 0; j <= 32; j++) ring.push(lens(j / 32, 1))
      b.tube(ring, 2.4, 0x16212a, 7, 32)
      b.tube(
        [lens(0.813, 0.98, 1.4), lens(0.9, 0.995, 1.5), lens(0, 1, 1.5), lens(0.115, 1, 1.5), lens(0.241, 1, 1.5)],
        2.3,
        0xc0c7ca,
        7,
        14
      )
      b.tube(
        [
          [s * 70, 7, 105],
          [s * 82, 10, 87],
          [s * 92, 10, 47],
          [s * 94, 7, 5],
          [s * 92, -5, -16],
        ],
        [3.3, 4, 3.8, 3, 2],
        0x293535
      )
      b.tube(
        [
          [s * 68, 10, 107],
          [s * 81, 12, 91],
          [s * 91, 12, 52],
          [s * 93, 9, 13],
        ],
        1.25,
        0xc8d3d9
      )
    }
    b.tube(
      [
        [-14, 12, 111],
        [0, 17, 116],
        [14, 12, 111],
      ],
      3.15,
      0xadb9b8
    )
    const shades = b.mesh('Sunglasses')
    shades.material.specular.setHex(0x67696a)
    shades.material.shininess = 82
    return shades
  }
  if (m === 2) {
    // Short, dark waves over the temples and a loose curl at the part.
    // The back is cut close above the collar. Vary root and tip heights
    // independently to break up parallel bands at the hairline.
    const cap = (t: number, u: number): XYZ => {
      const c = Math.cos(t),
        s = Math.sin(t)
      const edge = -41 + 47 * s * s + smooth(-0.06, 0.87, c) * (109 - 35 * s * s) + s * 6 + 3 * Math.sin(6 * t)
      const y = edge + (141 - edge) * Math.sin(u * pi * 0.5)
      const k = Math.sqrt(Math.max(0, 1 - ((y - 31) / 110) ** 2))
      const bulk = 1 + 0.075 * smooth(0.0, 0.25, u) + 0.026 * Math.cos(t * 9 + 3 * u) + 0.022 * Math.sin(13 * t - 4 * u)
      return [85 * s * bulk * k, y, 108 * c * bulk * k - 6]
    }
    b.surface(lite ? 44 : 72, 21, (u, v) => {
      const [x, y, z] = cap(u * tau, v)
      return [x, y, z, blend(shade, hair, 0.5 + 0.18 * Math.sin(tau * u * 14 + 5 * v) + 0.25 * v)]
    })
    for (let i = 0; i < (lite ? 31 : 47); i++) {
      const t = (tau * (i + rnd() * 0.68)) / (lite ? 31 : 47)
      const side = Math.sin(t - 0.36) > 0 ? 1 : -1
      const w = 0.195 + 0.22 * rnd()
      const line: XYZ[] = []
      for (let j = 0; j <= 7; j++) {
        const d = j / 7,
          u = 0.914 - d * 0.928
        const a = t + side * (-w * (1 - d) + 0.14 * Math.sin(d * 3.45 * pi + i * 0.68))
        const pt = cap(a, u)
        const fluff = 0.5 - 0.5 * Math.cos(tau * d)
        pt[0] *= 1 + 0.055 * fluff
        pt[1] += (7 + 10 * Math.sin(t * 7.81)) * fluff + Math.cos(t * 11) * 4
        pt[2] *= 1 + 0.067 * fluff
        line.push(pt)
      }
      lock(line, 8 + rnd() * 8, blend(shade, hair, rnd()), 0.69)
    }
    for (const sign of [-1, 1]) {
      for (let i = 0; i < 7; i++) {
        const t = sign * (1.096 + i * 0.049)
        const [x, , z] = cap(t, 0.07)
        lock(
          [
            cap(t + 0.26 * sign, 0.41),
            cap(t - 0.1 * sign, 0.25),
            [x * 1.05, 19, z],
            [x * 1.01, -8 - rnd() * 14, z - 7],
          ],
          7.4,
          blend(shade, hair, rnd()),
          0.51
        )
      }
    }
    // Sweep one side over the forehead. Each curl follows an S-curve
    // with an independent twist, not a row of identical spheres.
    for (let i = 0; i < (lite ? 14 : 23); i++) {
      const f = i / (lite ? 13 : 22),
        x = f * 150 - 75
      const sign = x < 27 ? -1 : 1,
        h = Math.sqrt(1 - (x / 93) ** 2)
      const y = 70 + 9 * Math.sin(f * 12 + 0.5) + rnd() * 10,
        z = 95 * h
      const points: XYZ[] = [
        [9 + x * 0.37, 123, 8],
        [x * 0.75, 131 + 14 * rnd() - 18 * (1 - h), 44 * h],
        [x - 10 * sign, 121 - 25 * (1 - h), 74 * h],
        [x + 10 * sign, 104 + 12 * rnd() - 25 * (1 - h), 85 * h],
        [x + 14 * sign, y + 14, z - 4],
        [x + 2 * sign, y, z + 1],
        [x - 8 * sign, y + 5, z + 4],
      ]
      lock(points, 9 + rnd() * 6, blend(shade, hair, rnd()), 0.58)
    }
    lock(
      [
        [-6, 103, 63],
        [4, 98, 90],
        [20, 88, 96],
        [27, 71, 97],
        [21, 60, 99],
        [4, 58, 98],
        [-3, 65, 95],
      ],
      6.5,
      0x2f211e,
      0.65
    )
    lock(
      [
        [-59, 94, 69],
        [-55, 83, 82],
        [-39, 72, 93],
        [-42, 55, 96],
        [-48, 50, 91],
      ],
      4.6,
      0x30231f,
      0.64
    )
    for (let i = 0; i < (lite ? 13 : 37); i++) {
      const sign = i % 2 ? -1 : 1,
        k = rnd()
      const x = sign * (38 + k * 35),
        z = 5 + rnd() * 55,
        y = 115 - 27 * k
      const curl: XYZ[] = [
        [x * 0.57, y + 6, z - 22],
        [x, y + 20, z - 9],
        [x + sign * 16, y + 12, z + 3],
        [x + sign * 21, y - 8, z + 12],
        [x + sign * 11, y - 15, z + 23],
        [x, y - 8, z + 19],
      ]
      lock(curl, 5 + rnd() * 6, blend(shade, hair, rnd()), 0.65)
    }
    const waves = b.mesh('Curls')
    waves.material.specular.setHex(0x221b18)
    waves.material.shininess = 28
    return waves
  }
  const tousled = m === 3,
    cropped = m === 4,
    old = m === 5,
    tied = m === 6
  const height = tousled ? 140 : old ? 122.5 : cropped ? 127 : tied ? 131 : 134
  function crown(theta: number, t: number): XYZ {
    const c = Math.cos(theta),
      k = Math.sin(theta)
    const edge = old ? Math.min(1, Math.max(0, (c + 0.08) * 1.33)) : smooth(0.02, 0.85, c)
    const hairline =
      -47 +
      47 * k * k +
      (tied ? 111 : tousled ? 103 : 91 - 22 * k * k) * edge +
      (tied ? 14 : 7) * k +
      Math.sin(7 * theta) * 2
    const bottom = old
      ? Math.min(120, -44 + 51 * k * k + 168 * edge)
      : cropped
        ? -35 + 28 * k * k + (101 - 28 * k * k) * smooth(0.14, 0.66, c) + 1.6 * Math.sin(theta * 5)
        : hairline
    const y = bottom + (height - bottom) * Math.sin(t * pi * 0.5)
    const arc = Math.sqrt(Math.max(0.0001, 1 - clamp((y - 28) / (height - 28), -1, 1) ** 2))
    const r =
      (old ? 1 - 0.19 * smooth(0.25, 0.55, c) : 1) *
      arc *
      (0.955 + 0.051 * smooth(0, 0.15, t)) *
      (1 + 0.012 * Math.sin(17 * theta + 0.2)) *
      (tousled ? 1.118 : 1.04)
    return [(width + 4) * k * r, y, -7 + (c > 0 ? 108 : 110) * c * r]
  }
  b.surface(lite ? 36 : 64, 19, (u, v) => {
    const [x, y, z] = crown(u * tau, v)
    return [x, y, z, blend(shade, hair, 0.4 + v * 0.49 + 0.11 * Math.sin(15 * u * tau))]
  })
  const count = old ? 41 : tousled ? 43 : cropped ? 57 : 47
  for (let i = 0; i < count; i++) {
    const t = (tau * (i + rnd() * 0.47)) / count
    const c = Math.cos(t)
    if (old && c > 0.38) continue
    const fringe = c > 0.65
    const twist = tousled
      ? (rnd() - 0.39) * 1.12
      : old
        ? Math.sign(Math.sin(t)) * 0.13
        : tied
          ? -Math.sign(Math.sin(t)) * 0.73
          : cropped
            ? -0.125 + rnd() * 0.126
            : -0.51 + rnd() * 0.18
    const start = crown(t - twist, 0.85)
    const peak = crown(t - twist * 0.68, 0.58)
    const mid = crown(t - twist * 0.23, 0.224)
    const end = crown(t, 0.021)
    if (tousled) {
      peak[1] += rnd() * 12
      mid[0] += (rnd() - 0.5) * 12
      end[0] += Math.sign(end[0]) * (4 + rnd() * 10)
      end[1] += rnd() * 22 - 21
    } else if (!old) {
      end[1] += cropped ? rnd() * 4 - 2 : rnd() * 10 - 5
      if (fringe && !tied) end[2] += 3
    }
    if (!tied && !tousled)
      for (const point of [start, peak, mid]) {
        const out = cropped ? 1.032 : 1.019
        point[0] *= out
        point[2] *= out
      }
    if (tied) lock([end, mid, peak, [0, 108, -72], [0, 64, -111]], 10, blend(shade, hair, rnd()), 0.4)
    else
      lock(
        [start, peak, mid, end],
        (tousled ? 17 : old ? 9 : cropped ? 6.9 : 9.6) * (rnd() * 0.46 + 0.73),
        blend(shade, light, rnd() * 0.49),
        tousled ? 0.47 : cropped ? 0.26 : 0.34
      )
  }
  if (!tied && !old && !lite) {
    // Fine locks break up the larger masses, following the grain of
    // each haircut. Their tips disappear beneath the next lock.
    for (let i = 0; i < 54; i++) {
      const t = ((i + rnd()) * tau) / 54,
        part = tousled ? (Math.sin(t) > 0.2 ? 0.42 : -0.54) : cropped ? -0.113 : -0.405
      const line: XYZ[] = []
      for (let j = 0; j < 6; j++) {
        const w = j / 5,
          pt = crown(t - part * (1 - w) ** 1.39, 0.72 - 0.716 * w)
        const height = 1 + 0.065 * Math.sin(pi * w)
        pt[0] *= height
        pt[1] += Math.sin(w * pi) * 3
        pt[2] *= height
        line.push(pt)
      }
      lock(line, 1.3 + rnd() * 1.35, blend(shade, light, rnd() * 0.65), 0.52)
    }
  }
  if (!old && !tied && !cropped) {
    for (let i = 0; i < (tousled ? 23 : 13); i++) {
      const u = (i + 0.5) / (tousled ? 23 : 13),
        t = (u - 0.5) * 1.66
      const part = tousled ? (u < 0.68 ? -0.48 : 0.46) + (rnd() - 0.5) * 0.24 : -0.46
      const h = crown(t, 0.022)
      h[1] += rnd() * (tousled ? 20 : 10) - (tousled ? 11 : 6)
      h[2] += tousled ? 5 : 3
      if (tousled) h[0] += (rnd() - 0.5) * 21
      const mid = crown(t - part * 0.31, 0.194)
      mid[2] += tousled ? 10 : 4
      lock(
        [crown(t - part, 0.57), crown(t - part * 0.68, 0.35), mid, h],
        tousled ? 10 : 6.7,
        blend(shade, light, rnd() * 0.75),
        0.43
      )
    }
  }
  if (tied) {
    b.oval(0, 63, -106, 50, 45, 46, hair)
    b.oval(0, 33, -124, 30, 17, 30, 0x192442)
    for (let i = 0; i < 6; i++)
      lock(
        [
          [0, 40, -121],
          [5 * i - 15, -16, -145],
          [7 * i - 18, -77, -124],
          [6 * i - 13, -136 + rnd() * 23, -119],
        ],
        19,
        blend(shade, hair, rnd()),
        0.72
      )
  }
  if (tousled) {
    // Broken off-centre part. Locks sweep across the forehead then curl out at the ears.
    for (let j = 0; j < 27; j++) {
      const s = j < 17 ? -1 : 1,
        k = j < 17 ? j / 17 : (j - 17) / 10
      const x = 18 + rnd() * 14,
        start = 124 + 10 * rnd(),
        z = -29 + k * 108
      lock(
        [
          [x, start, z - 16],
          [x + s * 28, start + 10 + 10 * rnd() - 18 * k, z],
          [s * (81 - 43 * k), 116 - 19 * k + rnd() * 14, z + 14],
          [s * (112 - 78 * k), 72 + 30 * rnd() - 20 * k, z + 29],
          [s * (117 - 85 * k), 82 + 29 * rnd() - 34 * k, z + 27],
        ],
        7 + rnd() * 7,
        blend(hair, light, rnd() * 0.63),
        0.4
      )
    }
    for (const s of [-1, 1])
      for (let j = 0; j < 9; j++) {
        const z = 8 * j - 39,
          y = 41 + rnd() * 50
        lock(
          [
            [s * 76, 87, z],
            [s * 103, y, z + 12],
            [s * (111 + rnd() * 12), y - 27, z],
            [s * 99, y - 43, z - 24],
          ],
          9,
          blend(shade, light, rnd() * 0.58)
        )
      }
  }
  return b.mesh('Hair')
}
