import { Float32BufferAttribute, Group, MathUtils } from 'three'
import { neutralFace, type Expression } from './reactions.js'
import { Shape, type XYZ } from './shape.js'
import { neckline } from './skin.js'

const { clamp, lerp, smoothstep } = MathUtils
const pi = Math.PI
const bell = (t: number) => Math.exp(-t * t)
const tint = (a: number, b: number, amount: number) => {
  const f = clamp(amount, 0, 1)
  const channel = (k: number) => Math.round(lerp((a >> k) & 255, (b >> k) & 255, f))
  return (channel(16) << 16) | (channel(8) << 8) | channel(0)
}

const mouthY = -52
const mouthRadius = 3.64
const skin = 0xffeee6
const eyeX = 35.9
const halfWidth = 23.8

// Millimetres in the head frame. A shallow orbital plane lets the lashes
// and both irises wrap around the cheekbones even on a three-quarter view.
function forehead(x: number) {
  return 96 * (1 - (x / 85) ** 2) ** 0.36
}
function cheek(x: number, y: number) {
  return bell((Math.abs(x) - 43) / 20) * bell((y + 31) / 11)
}
function width(y: number) {
  return 85 - 14.5 * (Math.min(y + 2, 0) / 40) ** 2
}

function portrait(lite: boolean) {
  const b = new Shape(lite)
  const sides = lite ? 68 : 104
  const neckRows = lite ? 7 : 11
  // Width, front and back depths, then the heights at the chin, ear and nape.
  const mandible = [
    [33, 33, -56, -76, -71, -64],
    [35, 54, -63, -81, -70, -61],
    [37, 71, -68, -85, -68, -59],
    [38, 81, -71, -86, -66, -57],
    [41, 88, -74, -83, -64, -55],
    [46, 92, -77, -77, -61, -53],
    [53, 94.5, -81, -68, -57, -50],
    [60, 96, -84, -58, -51, -47],
    [67, 96, -87, -47, -45, -44],
  ]
  const upper = lite ? 37 : 56
  const rows = neckRows + mandible.length + upper
  b.surface(sides, rows, (u, v) => {
    const row = Math.round(v * (rows - 1)) - neckRows
    const a = 2 * pi * u - 0.57 * Math.sin(2 * pi * u)
    const s = Math.sin(a),
      c = Math.cos(a)
    const front = Math.max(0, c)
    if (row < mandible.length) {
      const [rx, z, back, chin, ear, nape] = mandible[Math.max(0, row)]
      const neck = Math.max(0, -row / neckRows)
      // Taper toward the tip in front only. The throat joins the
      // full-width underside of the jaw as the head rotates.
      const point = bell((row - 3.2) / 2.45) * front
      const y = lerp(ear, c > 0 ? chin : nape, c * c) + 7.5 * point * (Math.hypot(s, 0.11) - 0.11)
      const depth = c > 0 ? z * front ** 0.72 : -c * back
      const shadow = 0.25 * (1 - front) + 0.46 * bell((row + 1) / 4.4)
      return [s * (rx * (1 - 0.176 * point * front) + neck ** 3 * 10), lerp(y, -144, neck), depth, tint(skin, 0xcd8a94, shadow)]
    }
    const t = (row - mandible.length + 1) / upper
    const y = t < 0.6 ? -42 + 120 * t : 120 - 90 * ((1 - t) / 0.4) ** 1.6
    const crown = Math.sqrt(1 - (Math.max(0, y - 32) / 88) ** 2)
    const x = s * width(y) * crown
    const nose = bell(x / 6) * bell((y + 27) / 5)
    let z = c < 0 ? c * 101 : 96 * front ** 0.72
    z = z * crown + front * (1.1 * cheek(x, y) + 3.25 * nose + 1.9 * bell(x / 6) * bell((y + 17) / 14))
    const shade = 0.44 * smoothstep(y, 41, 90) + 0.26 * (1 - front)
    const color = tint(skin, 0xe9a4a3, shade)
    return [x, y, z, tint(color, 0xf6a0ad, front * (0.38 * cheek(x, y) + 0.13 * nose))]
  })
  for (const sign of [-1, 1]) {
    b.oval(83 * sign, -11, 8, 13, 23, 10, 0xf5c1ba, [0.05, sign * 0.37, -sign * 0.29])
    b.oval(85 * sign, -10, 15, 8, 16, 5, 0xd9888d, [0.05, sign * 0.37, -sign * 0.29])
    const rim: XYZ[] = [
      [81, -24, 19],
      [91, -10, 17],
      [93, 2, 14],
      [87, 8, 14],
      [80, 2, 15],
    ]
    b.tube(
      rim.map(([x, y, z]) => [sign * x, y, z]),
      [0.7, 2.8, 2.7, 2.3, 0.5],
      skin
    )
    b.tube(
      [
        [sign * 81, -16, 20],
        [sign * 88, -7, 20],
        [sign * 83, -3, 20],
      ],
      [2, 1.45, 0.4],
      0xffd0ca
    )
  }
  b.oval(-49, -25, 82.4, 1.22, 1.14, 0.85, 0x694150)
  b.oval(-53.5, -22.5, 79.6, 0.62, 0.54, 0.58, 0x96566a)
  b.oval(0, -30.4, 99.3, 1.03, 0.54, 0.63, 0xc37980, [0.18, 0, -0.2])
  const model = b.mesh('Face')
  model.material.specular.setHex(0x171010)
  model.material.emissive.setHex(0x291e23)
  return { model, sides, neckRows }
}

function jewel(sign: number, lite: boolean) {
  const b = new Shape(lite)
  b.oval(0, 0, 0, 1.9, 1.9, 1.7, 0xd1c4d7)
  b.tube(
    [
      [0, -0.7, 0],
      [0, -3.4, 0.6],
    ],
    0.64,
    0xffebce
  )
  b.oval(0, -5.8, 0.8, 3.65, 4.7, 2.25, 0xa699bf, undefined, 6)
  b.oval(0, -5.8, 1.8, 3.04, 4.18, 2.3, 0x62c5dc, undefined, 6)
  b.oval(-0.74, -4.46, 3.78, 0.74, 0.89, 0.63, 0xd5ffff)
  const earring = b.mesh('Earring')
  earring.material.specular.setHex(0xceeaff)
  earring.material.shininess = 36
  earring.position.set(82 * sign, -28, 16.7)
  earring.rotation.y = sign * 0.57
  return earring
}

function mouth(lite: boolean) {
  const b = new Shape(lite)
  const n = lite ? 21 : 31
  // Use one continuous strip from the lower lip to the upper lip. On such
  // a small mouth the outline needs to grow with the opening of the jaw.
  const rows = 17
  const targets = ['Smile', 'Frown', 'Jaw'].map((name) => {
    const shape = new Float32BufferAttribute(new Float32Array(n * rows * 3), 3)
    shape.name = name
    return shape
  })
  b.surface(
    n,
    rows,
    (u, v) => {
      const t = 2 * u - 1
      const r = Math.sqrt(Math.max(0, 1 - t * t))
      const edge = clamp(4 * v - 2, -1, 1)
      const pad = Math.max(0, Math.abs(4 * v - 2) - 1)
      const y = 0.21 * t * t - 0.17 * t + edge * (0.54 + pad * (edge > 0 ? 1.07 : 1.52)) * r
      const z = 97.4 - 0.6 * t * t + r * (0.51 * Math.sin(pi * pad) - 2.4 * pad * pad)
      const i = b.vertexCount
      targets[0].setXYZ(i, 6.4 * t, 3.4 * t * t + edge * 1.74 * r, 0.86 - 1.24 * t * t)
      targets[1].setXYZ(i, -0.5 * t, -4 * t * t, 1.3)
      targets[2].setXYZ(i, 0.8 * t, -4.2 + edge * 5.9 * r, 2.25)
      const shade = tint(0x62273a, 0xe4667b, Math.max(0, -edge) ** 2 * r)
      const lip = tint(edge < 0 ? 0xf9b8b2 : 0xe9999f, skin, pad ** 2)
      return [mouthRadius * t, y, z, pad ? lip : shade]
    },
    false
  )
  const outline = b.mesh('Mouth')
  outline.geometry.morphTargetsRelative = true
  outline.geometry.morphAttributes.position = targets
  outline.updateMorphTargets()
  return outline
}

// Specular flecks are on the cornea itself. The iris, limbal ring and
// highlights move as a unit, independent of the light in either room.
function iris(b: Shape, s: number) {
  const centre = eyeX * s
  const rings = [
    // radius, shadow, lit edge
    [0.001, 0x180e2d, 0x241439],
    [0.42, 0x160d28, 0x271a51],
    [0.44, 0x201230, 0x453277],
    [0.47, 0x241230, 0x805ecc],
    [0.66, 0x271339, 0x967fdf],
    [0.8, 0x321841, 0xedd4ff],
    [0.89, 0x301736, 0xd4b2ef],
    [0.93, 0x291832, 0x966aac],
    [0.96, 0x251032, 0x462852],
    [1, 0x270c2e, 0x513163],
  ]
  const depth = (x: number) => forehead(x) + 2.45
  b.surface(
    b.lite ? 32 : 56,
    rings.length,
    (u, v) => {
      const [r, dark, light] = rings[Math.round(v * (rings.length - 1))]
      const a = u * 2 * pi
      const x = centre + 16.65 * r * Math.cos(a)
      const h = 18.34 * r * Math.sin(a)
      const y = h > 8 ? 8 + 6.72 * (1 - Math.exp((8 - h) / 4.8)) : h
      const fibres = 0.84 + 0.16 * Math.cos(a * 14 + r * 2)
      const glow = smoothstep(-y, -3, 14) * lerp(fibres, 1, smoothstep(r, 0.6, 0.9))
      return [x, y, depth(x) + 0.9 * (1 - r * r), tint(dark, light, glow)]
    },
    true,
    true
  )
  const fleck = (dx: number, y: number, w: number, h: number, color: number) => {
    const x = centre + dx
    b.oval(x, y, depth(x) + 1.2, w, h, 0.64, color, [0, s * 0.38, 0.27], b.lite ? 7 : 12)
  }
  fleck(-7.3, 7.4, 4.64, 3.26, 0xfff6ed)
  fleck(-1.6, 10.1, 1.24, 1.42, 0xfff5e8)
  fleck(8.7, 3.2, 1.72, 1.91, 0xd2fbff)
  fleck(-3.1, -13.1, 6.35, 2.93, 0xffedff)
  if (!b.lite) {
    fleck(2.4, -5.4, 0.65, 1.53, 0xfff5ff)
    fleck(2.4, -5.4, 1.53, 0.37, 0xfff5ff)
    fleck(8.4, -8.7, 1.23, 1.47, 0xfff5ff)
  }
}

function eyesRig(lite: boolean) {
  const eyes = new Group()
  eyes.name = 'Eyes'
  const whites = new Shape(lite),
    irises = new Shape(lite),
    lashes = new Shape(lite)
  const brows: Group[] = []
  const n = lite ? 23 : 39
  function lid(t: number, upper: boolean) {
    const r = Math.max(0, 1 - t * t) ** (upper ? 0.49 : 0.62)
    return (upper ? 12.7 : -20.05) * r + 1.32 * t + 1
  }
  for (const s of [-1, 1]) {
    const xAt = (t: number) => s * (eyeX + t * halfWidth)
    whites.surface(
      n,
      11,
      (u, v) => {
        const t = u * 2 - 1,
          x = xAt(t)
        return [
          x,
          lerp(lid(t, false), lid(t, true), v),
          forehead(x) + 1.15,
          tint(0xfffaff, 0xae799d, v ** 3 * 0.86 + t * t * 0.13),
        ]
      },
      false,
      s < 0
    )
    iris(irises, s)
    for (const edge of [-1, 1])
      lashes.surface(
        n,
        4,
        (u, v) => {
          const t = u * 2 - 1,
            x = xAt(t)
          const r = Math.sin(u * pi) ** 0.7
          const weight = edge > 0 ? 1.31 + (5.16 + t * 1.95) * r : (0.62 + t * 0.56) * r
          return [
            x,
            lid(t, edge > 0) + edge * (v - 0.24) * weight,
            forehead(x) + (edge > 0 ? 3.8 : 3.04),
            tint(0x2b1423, 0x905060, v ** 2 * 0.83),
          ]
        },
        false,
        edge * s < 0
      )
    for (let i = 0; i < 3; i++) {
      const t = 0.5 + 0.18 * i
      const x = xAt(t),
        y = lid(t, true)
      const end = x + s * (6.2 + i * 1.4)
      lashes.tube(
        [
          [x, y + 1, forehead(x) + 3.4],
          [x + s * 3.5, y + 2.1, forehead(x + s * 3.5) + 3.3],
          [end, y + 6 - i, forehead(end) + 3.2],
        ],
        [1.42, 0.88, 0.05],
        0x542236,
        5,
        6
      )
    }
    // A fine warm crease above the lashes and two short ink strokes
    // at the outer corner. All of them follow the animated eyelid.
    lashes.surface(n, 2, (u, v) => {
      const t = u * 1.8 - 0.94
      const x = xAt(t)
      const arc = Math.sin(pi * u)
      return [x, lid(t, true) + 5.2 + 2.35 * arc + v * (0.11 + 0.68 * arc), forehead(x) + 1.22, 0xca9397]
    }, false, s < 0)
    for (const t of [0.61, 0.82]) {
      const x = xAt(t), y = lid(t, false)
      lashes.tube([[x, y, forehead(x) + 2.81], [x + 2.7 * s, y - 1.55, forehead(x + 2.7 * s) + 2.75]],
        [0.61, 0.09], 0x8e5468, 4, 5)
    }
    const brow = new Group()
    const arch = new Shape(lite)
    arch.surface(
      16,
      3,
      (u, v) => {
        const dx = (u - 0.5) * 43 * s
        const x = s * eyeX + dx
        return [dx, 5.1 * Math.sin(pi * u) - u * 3.9 + (v - 0.5) * (1 - u ** 3) * 1.64, forehead(x) + 2.7, 0x705160]
      },
      false,
      s < 0
    )
    brow.name = 'Brow'
    brow.position.set(s * eyeX, 31, 0)
    brow.add(arch.mesh('BrowLine'))
    brows.push(brow)
  }
  const gaze = irises.mesh('Gaze')
  // Project the slide onto the tangent of the cornea. Translating only
  // along X would push the inside edge of a moving pupil into the sclera.
  const p = gaze.geometry.getAttribute('position')
  const slide = new Float32BufferAttribute(new Float32Array(p.count * 3), 3)
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i)
    slide.setZ(i, (forehead(x + 1) - forehead(x - 1)) * 0.5)
  }
  gaze.geometry.morphTargetsRelative = true
  gaze.geometry.morphAttributes.position = [slide]
  gaze.updateMorphTargets()
  gaze.material.shininess = 64
  gaze.material.emissive.setHex(0x130418)
  eyes.add(whites.mesh('Sclera'), gaze)
  const lash = lashes.mesh('Lashes')
  // Preserve the full ink weight of the top lashes when the lids meet.
  const l = lash.geometry.getAttribute('position')
  const closed = new Float32BufferAttribute(new Float32Array(l.count * 3), 3)
  for (let i = 0; i < l.count; i++) {
    const t = (Math.abs(l.getX(i)) - eyeX) / halfWidth
    const y = l.getY(i)
    const rim = lid(clamp(t, -1, 1), y > 1 + 1.32 * t)
    closed.setY(i, -1 + 3 * t * t + 0.92 * t - rim)
  }
  lash.geometry.morphTargetsRelative = true
  lash.geometry.morphAttributes.position = [closed]
  lash.updateMorphTargets()
  return { eyes, gaze, lash, brows }
}

// The crown and fringe stay on the skull. The longer, independently moving
// locks start underneath this shell just past the temples.
function fringe(lite: boolean) {
  const b = new Shape(lite)
  // Swing the part to the right and a little forward, keeping the roots
  // on the same ellipsoid as the long locks and the shell underneath.
  const hair = (a: number, lat: number, bulge: number): XYZ => {
    const r = Math.cos(lat),
      x = r * Math.sin(a),
      y = Math.sin(lat),
      z = r * Math.cos(a)
    const turn = smoothstep(lat, 0.16, 1.47)
    const c = Math.cos(0.23 * turn),
      s = Math.sin(0.23 * turn)
    const tilt = 0.18 * turn,
      h = y * c - x * s
    return [
      (101 + bulge) * (x * c + y * s),
      25 + (118 + bulge) * (h * Math.cos(tilt) - z * Math.sin(tilt)),
      (115 + bulge) * (z * Math.cos(tilt) + h * Math.sin(tilt)) - 5,
    ]
  }
  const pearl: number[] = []
  function dye(a: number, lat: number, ridge: number) {
    const streak = Math.cos(a * 31 + 1.8 * lat) + 0.6 * Math.sin(83 * a - lat)
    const band = 0.79 - 0.08 * Math.cos(2 * a - 0.28) + 0.041 * Math.sin(5 * a)
    const glint = smoothstep(0.178 + 0.037 * streak - Math.abs(lat - band), 0, 0.12)
    const reflection = glint * smoothstep(ridge + 0.11 * streak, 0.32, 0.82)
    pearl[b.vertexCount] = reflection
    const base = tint(0x927c9f, 0xbdaac1, ridge + 0.19 * streak)
    const strand = tint(base, 0xe7dbe3, ridge * 0.84 + streak * 0.11)
    return tint(strand, 0xfffaff, 0.35 * glint + 0.87 * reflection)
  }
  b.surface(lite ? 80 : 132, lite ? 20 : 37, (u, v) => {
    const a = 2 * pi * (u - 0.5)
    const start = 80 - 72 * smoothstep(Math.abs(a), 0.36, 1.45) - 53 * smoothstep(Math.abs(a), 1.45, 2.45)
    const lat = lerp(Math.asin((start - 25) / 118), 1.5706, v)
    const part = a + 0.25 * v * v
    return [...hair(part, lat, 0), dye(part, lat, 0.63)]
  })

  // Each lock starts under a common part and sweeps on the ellipsoid
  // towards an individual tip. A second fine filament breaks the silhouette.
  const bangs = [
    // Root azimuth, quadratic guide, tip azimuth, half-width, tip Y, lift.
    [-0.85, -1.42, -1.34, 0.33, 6, 1.7],
    [-0.55, -1.21, -1.18, 0.34, 3, 3.4],
    [-0.27, -1.23, -1.07, 0.3, -19, 5.1],
    [-0.08, -1.34, -0.86, 0.32, -52, 6.8],
    [0.07, -1.14, -0.78, 0.23, -26, 8.5],
    [0.19, -1.1, -0.7, 0.088, -3, 3.4],
    [1.32, 1.51, 1.37, 0.25, 5.5, 1.7],
    [1.1, 1.32, 1.04, 0.3, 7, 3.4],
    [0.89, 1.18, 0.81, 0.29, -32, 5.1],
    [0.61, 1.17, 0.51, 0.115, -50, 6.8],
    [0.52, 0.88, 0.73, 0.228, -7, 8.5],
    [0.36, 0.53, 0.66, 0.245, 11, 3.4],
    [0.19, 0.042, 0.36, 0.092, 24, 1.7],
    [0.26, -0.65, -0.18, 0.137, 24, 5.1],
    [0.31, -0.34, 0.081, 0.24, -12, 6.8],
    [0.14, -0.42, -0.052, 0.115, 12, 8.5],
  ]
  for (let i = 0; i < bangs.length; i++) {
    const [root, guide, tip, half, end, lift] = bangs[i]
    function path(v: number) {
      const t = 1 - v
      const lat = lerp(Math.asin((end - 25) / 118), 1.5, v)
      let mid = root * v * v + 2 * v * t * guide + tip * t * t
      let w = half * (0.016 + Math.sin(pi * v) ** 0.83)
      // Narrow only the tips crossing the bridge of the nose. Keep the
      // temple locks outside the lashes, then let them curl under the eyes.
      const y = 25 + (118 + lift) * Math.sin(lat)
      const clear = smoothstep(y, -44, -19) * (1 - smoothstep(y, 17, 45))
      if (end < 20 && Math.abs(tip) < 0.3) {
        // Sweep across the bridge in a continuous arc. A hard clamp
        // here creates a kink between the eyebrows.
        const arc = smoothstep(y, -24, 73)
        const tipWidth = 0.052 + 0.21 * arc
        w = Math.min(tipWidth, w)
        mid = lerp(tip - 0.17 * arc, mid, smoothstep(y, -9, 68))
      } else if (Math.abs(tip) > 0.45) {
        const bound = Math.asin(Math.min(1, 63 / ((101 + lift) * Math.cos(lat))))
        mid = lerp(mid, Math.sign(tip) * Math.max(Math.abs(mid), bound + w), clear)
      }
      return { lat, mid, w }
    }
    b.surface(
      lite ? 8 : 13,
      lite ? 21 : 31,
      (u, v) => {
        const { lat, mid, w } = path(v)
        const a = mid + w * (2 * u - 1)
        const ridge = Math.sin(pi * u) ** 0.57
        const elevation = lift + ridge * 0.8 - 13 * v ** 8
        const edge = 0.61 * (1 - ridge) ** 2
        const color = tint(dye(a, lat, 0.38 + 0.43 * ridge + 0.17 * Math.cos(i * 3.6)), 0x513b58, edge)
        return [...hair(a, lat, elevation), color]
      },
      false
    )
    if (!lite || i % 2)
      b.surface(
        3,
        lite ? 15 : 23,
        (u, v) => {
          const { lat, mid, w } = path(v)
          const fly = 0.069 * Math.sin(4.3 * i + 0.7) * (1 - v) ** 2 * smoothstep(lat, -0.09, 0.22)
          const a = mid + fly - 0.81 * w + 0.009 * (2 * u - 1) * Math.sin(pi * v) ** 0.68
          const color = tint(dye(a, lat, 0.86), 0x735469, u * 0.68)
          return [...hair(a, lat - 0.042 * (1 - v), lift + 1.02 - 13 * v ** 8), color]
        },
        false
      )
  }
  // A few very fine hairs leave the silhouette and return at the temples.
  for (const [side, drop, arc, bend] of [
    [-1, -48, 16, 0.95],
    [-1, -30, 11, 0.79],
    [1, -40, 12, 0.89],
  ]) {
    b.surface(
      3,
      lite ? 20 : 32,
      (u, v) => {
        const lat = lerp(Math.asin((drop - 25) / 118), 1.36, v)
        const sweep = Math.sin(pi * v)
        const azimuth = side * (bend + 0.6 * Math.sin(1.34 * pi * v) - 0.22 * v)
        const a = azimuth + (u - 0.5) * 0.014 * sweep ** 0.54
        const lift = 4.5 + arc * bell((v - 0.39) / 0.24) - 7 * v ** 4
        return [...hair(a, lat, lift), tint(0x927c9f, 0xf0e3f2, u)]
      },
      false
    )
  }
  const cap = b.mesh('Crown')
  // Preserve the pearly streak in shadow without lifting the whole hair colour.
  const color = cap.geometry.getAttribute('color')
  for (let i = 0; i < pearl.length; i++) {
    const gain = 1 + 0.52 * pearl[i]
    color.setXYZ(i, gain * color.getX(i), gain * color.getY(i), gain * color.getZ(i))
  }
  cap.material.shininess = 49
  cap.material.specular.setHex(0x49394a)
  return cap
}

type MuscleRig = (
  mesh: ReturnType<Shape['mesh']>,
  middle: number,
  width: number,
  mouth?: boolean,
  skip?: number
) => (smile: number, dismay: number, open: number) => void

export function mioFace(lite: boolean, muscles: MuscleRig) {
  const head = new Group(),
    sculpture = new Group()
  head.name = 'Head'
  head.scale.setScalar(1.13)
  sculpture.name = 'Sculpture'
  sculpture.scale.setScalar(0.001)
  const { model, sides, neckRows } = portrait(lite)
  const throat = neckline(model, head, sides, neckRows, 0.041)
  const { eyes, gaze, lash, brows } = eyesRig(lite)
  const lips = new Group(),
    outline = mouth(lite)
  lips.position.y = mouthY
  lips.add(outline)
  const flex = muscles(model, mouthY, mouthRadius, false, (neckRows + 1) * sides)
  const earrings = [jewel(-1, lite), jewel(1, lite)]
  sculpture.add(model, fringe(lite), eyes, lash, ...brows, lips, ...earrings)
  const chin = new Group(),
    anchor = new Group()
  chin.name = 'Chin'
  chin.position.set(0, -0.086, 0.081)
  anchor.name = 'Lips'
  anchor.position.set(-0.002, mouthY * 0.001, 0.105)
  head.add(sculpture, chin, anchor)

  function pose(t: number, x = 0, y = 0, anger = 0, drink = 0, smoke = 0, mood: Expression = neutralFace) {
    const purse = Math.max(drink, smoke) * (1 - mood.jaw)
    const smile = mood.smile * (1 - purse) * (1 - anger) * 0.87
    const dismay = clamp(mood.dismay * (1 - purse) + anger * 0.75 + mood.focus * 0.26, 0, 1)
    const surprise = mood.surprise * (1 - purse)
    const open = Math.max(mood.jaw, surprise * 0.87)
    flex(smile, dismay, open)
    const weights = outline.morphTargetInfluences!
    weights[0] = smile
    weights[1] = dismay
    weights[2] = open
    lips.scale.set(1 - 0.19 * purse, 1 - 0.26 * purse + 0.14 * open, 1 + 0.026 * purse)
    lips.position.y = mouthY - 0.76 * dismay

    const cycle = t % 5.86
    const blink = Math.max(
      bell((cycle - 1.72) / 0.068),
      bell((cycle - 4.65) / 0.079),
      0.79 * bell((cycle - 4.93) / 0.052)
    )
    const aperture =
      (1 - 0.97 * blink) * (1 + 0.12 * surprise - 0.115 * smile - 0.24 * anger - 0.14 * purse - 0.06 * mood.focus)
    eyes.scale.y = aperture
    lash.morphTargetInfluences![0] = 1 - aperture
    gaze.position.set(clamp(x * 408 + 0.36 * Math.sin(2.6 * t), -3.4, 3.4), clamp(y * 268, -1.1, 1.1), 0)
    gaze.morphTargetInfluences![0] = gaze.position.x
    for (const earring of earrings)
      earring.rotation.z = -head.rotation.z * 0.77 + 0.036 * Math.sin(t * 3.4) + 0.07 * mood.tilt
    for (const brow of brows) {
      const s = Math.sign(brow.position.x)
      brow.rotation.z = s * (0.26 * anger + 0.095 * mood.focus - 0.16 * mood.dismay - 0.052 * smile)
      brow.position.y = 31 - 4.8 * anger + 4.5 * surprise + (2 + 0.75 * s) * smile + 0.28 * Math.sin(2.8 * t)
    }
  }
  return { head, eyes, pose, throat }
}
