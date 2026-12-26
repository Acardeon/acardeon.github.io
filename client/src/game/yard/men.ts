import { step, type WristPose } from './throw.js'
import { Euler, Group, Object3D, Quaternion, Vector3 } from 'three'
import { MODELS, type ModelId } from '../../../../shared/game.js'
import { Blocks, clamp, rad, random, Sculpture } from './mesh.js'

// Swatches and proportions sculpted from the six references, in attachment order.
// Widths are half widths in centimetres. The eyes are the origin of each head.
const people = [
  {
    skin: 0xefba92,
    tan: 0xc78766,
    flush: 0xd99272,
    hair: 0x9a7046,
    low: 0x664630,
    light: 0xc6975f,
    eye: 0x674228,
    coat: 0x254571,
    trim: 0xffe6be,
    cuff: 0x172d50,
    pants: 0x4e5056,
    brow: 0x724629,
    half: 8.5,
    jaw: 6.2,
    chin: 11,
    shoulder: 0.211,
    height: 1.19,
  },
  {
    skin: 0xc78e72,
    tan: 0x99624d,
    flush: 0xb17860,
    hair: 0x825c48,
    low: 0x644634,
    light: 0xb58264,
    eye: 0x374039,
    coat: 0x405352,
    trim: 0xe2e4d7,
    cuff: 0x2a3739,
    pants: 0x253032,
    brow: 0x533627,
    half: 8.9,
    jaw: 7.6,
    chin: 10,
    shoulder: 0.218,
    height: 1.168,
  },
  {
    skin: 0xe1ad8c,
    tan: 0xb27860,
    flush: 0xcd8c74,
    hair: 0x47312a,
    low: 0x2a201f,
    light: 0x614637,
    eye: 0x4b3324,
    coat: 0x312d2f,
    trim: 0x58463a,
    cuff: 0x201e21,
    pants: 0x343238,
    brow: 0x493128,
    half: 9.1,
    jaw: 7.1,
    chin: 11,
    shoulder: 0.228,
    height: 1.18,
  },
  {
    skin: 0xe7ae81,
    tan: 0xac6f4a,
    flush: 0xc48261,
    hair: 0xb28755,
    low: 0x75502f,
    light: 0xe1b875,
    eye: 0x719398,
    coat: 0xeee9d9,
    trim: 0x474348,
    cuff: 0xd49d77,
    pants: 0x283047,
    brow: 0x654730,
    half: 9,
    jaw: 7.5,
    chin: 11,
    shoulder: 0.206,
    height: 1.166,
  },
  {
    skin: 0xe2a175,
    tan: 0xac694a,
    flush: 0xc67c5e,
    hair: 0xe6b567,
    low: 0xb47c3e,
    light: 0xffdc92,
    eye: 0x61929d,
    coat: 0x252326,
    trim: 0x514b44,
    cuff: 0x15161a,
    pants: 0xffedd2,
    brow: 0x8c562b,
    half: 9.6,
    jaw: 8.3,
    chin: 10,
    shoulder: 0.236,
    height: 1.18,
  },
  {
    skin: 0xe9a683,
    tan: 0xb87159,
    flush: 0xcf7c66,
    hair: 0x898077,
    low: 0x564f49,
    light: 0xc5b6a4,
    eye: 0x6e5137,
    coat: 0xe42f22,
    trim: 0x79778a,
    cuff: 0xb3221d,
    pants: 0x454954,
    brow: 0x755347,
    half: 9.4,
    jaw: 7.4,
    chin: 10,
    shoulder: 0.22,
    height: 1.168,
  },
]
type Person = (typeof people)[number]
const leftRight = [-1, 1]
export const eyeHeight = (model: ModelId) => people[MODELS.indexOf(model)].height
function group(name: string, parent?: Object3D) {
  const part = new Group()
  part.name = name
  parent?.add(part)
  return part
}
function sculpture(m: number, p: Person, lite: boolean) {
  const b = new Blocks(),
    grid = new Sculpture(),
    rng = random(32 + m)
  const messy = m === 3,
    cap = m === 2,
    old = m === 5
  const sidePart = m === 0 || m === 4
  const bald = m === 1
  const fuzz = () => (lite ? p.hair : rng() < 0.18 ? p.light : rng() < 0.3 ? p.low : p.hair)
  for (let y = -p.chin; y <= 12; y++) {
    const bottom = y + p.chin
    const width =
      (y < -3 ? p.jaw + ((p.half - p.jaw) * (y + p.chin)) / (p.chin - 3) : p.half) -
      Math.max(0, 2 - bottom) * 1.6 -
      Math.max(0, y - 6) ** 2 * 0.14
    for (let x = -13; x < 13; x++) {
      const a = Math.abs(x + 0.5)
      if (a > width) continue
      const front = Math.round(
        9 -
          Math.max(0, a - 4) ** 1.5 * 0.23 -
          (y === 0 ? 1 : 0) -
          Math.max(0, y - 5) ** 2 * 0.11 -
          (bottom === 0 ? 1 : 0)
      )
      const back = Math.round(-11 + (a / width) ** 3 * 4 + Math.max(0, y - 6) ** 2 * 0.12 + Math.max(0, -y - 3) * 1.8)
      for (let z = back; z < front; z++) {
        const temple = a > width - 1.6 && z < 4
        const hair =
          !bald &&
          (old
            ? z < (a > 7 ? 3 : -4) && y > 1 + (z > 0 ? 2 : 0)
            : y >= (sidePart ? (m === 4 ? 6 : 5) : 6) + Math.floor(a / 6) || (y > -2 && temple) || (z < -5 && y > -5))
        const beard = messy && (y <= -7 || (y <= -4 && a > 4) || (temple && y < 0))
        let col = hair
          ? p.hair
          : beard
            ? 0x997054
            : y < -8 || a > width - 1.1
              ? p.tan
              : y <= -1 && y >= -3 && a > 3
                ? p.flush
                : p.skin
        if (!lite && z === front - 1 && beard) col = rng() < 0.45 ? 0x684933 : 0x976749
        if (hair && (z === front - 1 || a > width - 1 || z === back)) col = fuzz()
        grid.put(x, y, z, col)
      }
    }
  }
  if (cap) {
    for (let y = 1; y <= 17; y++)
      for (let x = -13; x < 13; x++)
        for (let z = -14; z < 13; z++) {
          const a = Math.abs(x + 0.5)
          if (
            (a / 12.7) ** 3 + (Math.abs(z + 1) / 13.5) ** 3 > 1 ||
            (y < 6 && z > 2) ||
            (y < 4 && z > 0) ||
            (y > 15 && (a > 11 - (y - 15) * 2 || Math.abs(z) > 12 - (y - 15) * 2))
          )
            continue
          const edge = a >= 10 || z >= 10 || z <= -12 || y === 17
          grid.put(x, y, z, y === 6 || (z === 9 && y < 10) ? p.low : edge && rng() < 0.19 ? fuzz() : p.hair)
        }
  }
  if (sidePart || messy) {
    for (let x = -10; x < 10; x++)
      for (let z = -11; z <= 9; z++) {
        const dx = x + 0.5,
          d = (dx / 10.2) ** 2 + ((z + 1) / 11.5) ** 2
        if (d > 1.03) continue
        const cut = m === 4 ? 1 : 0
        const y0 = Math.floor(6 + cut + Math.abs(dx) * 0.14 - rng() * (messy ? 3 : 1.3))
        const y1 = Math.floor(12 - cut * 2 - d * 3 + (messy ? 3 * rng() : rng()) + (m === 0 && x < 0 ? 0.85 : 0))
        const f = messy || rng() < 0.35 ? fuzz() : p.hair
        for (let y = y0; y <= y1; y++) grid.put(x, y, z, f)
      }
    if (messy)
      for (let j = 0; j < 68; j++) {
        const s = j % 2 ? 1 : -1,
          z = Math.floor(rng() * 18) - 10,
          y = 4 + Math.floor(rng() * 7),
          color = fuzz()
        for (let t = 0; t < 4; t++) grid.put(s * (7 + t), y + Math.floor(t / 2), z + t, color)
      }
  }
  grid.build(b)
  const box = b.box.bind(b)
  const eyes = group('Eyes')
  const brows: Object3D[] = []
  const pupil = new Blocks()
  const spacing = m === 4 ? 0.039 : m === 0 ? 0.033 : 0.036
  for (const s of leftRight) {
    const x = s * spacing
    box(s * (p.half * 0.01 + 0.003), -0.018, 0.002, 0.025, 0.048, 0.03, p.flush)
    box(s * (p.half * 0.01 + 0.011), -0.017, 0.017, 0.013, 0.027, 0.008, p.tan)
    box(s * (p.half * 0.01 + 0.007), -0.034, 0.015, 0.013, 0.014, 0.014, p.skin)
    // Eye sockets, lids, brow ridge and crow's feet.
    box(x, 0.002, 0.087, 0.052, 0.029, 0.012, messy ? 0x925641 : p.tan)
    pupil.box(x, -0.001, 0.095, 0.041, old ? 0.011 : 0.016, 0.007, 0xffebcc)
    box(x, 0.009, 0.097, 0.042, 0.005, 0.006, p.low)
    pupil.box(x, 0, 0.1, 0.015, old ? 0.011 : 0.016, 0.006, p.eye)
    pupil.box(x, 0, 0.104, 0.008, 0.013, 0.004, 0x211c23)
    if (!lite) pupil.box(x - 0.003, 0.004, 0.106, 0.004, 0.004, 0.002, 0xfffce0)
    const rise = cap ? 0.001 : old || messy ? -0.004 : 0.006
    const hair = new Blocks()
    hair.box(-s * 0.01, 0, 0.097, 0.03, 0.01, 0.012, p.brow)
    hair.box(s * 0.014, rise, 0.095, 0.021, 0.008, 0.012, p.brow)
    hair.box(s * 0.026, rise - 0.003, 0.09, 0.009, 0.007, 0.01, p.brow)
    const brow = hair.mesh('Eyebrow')
    brow.position.set(x, 0.021, 0)
    brows.push(brow)
    box(x, -0.017, 0.09, 0.038, 0.006, 0.007, messy ? 0x945844 : p.tan)
    if ((old || messy || m === 4) && !lite) {
      box(x + s * 0.026, -0.01, 0.087, 0.015, 0.004, 0.006, p.tan)
      box(x + s * 0.012, -0.025, 0.09, 0.017, 0.005, 0.006, p.flush)
      box(s * 0.028, -0.051, 0.093, 0.008, 0.014, 0.006, p.tan)
    }
  }
  eyes.add(pupil.mesh('Iris'))
  // Nasal bridge, lobule and alae project beyond the cheek in profile.
  const length = m === 0 ? 0.045 : old ? 0.031 : 0.034
  box(0, -0.009, 0.095, 0.019, 0.052, 0.02, p.skin)
  box(0, -0.025, 0.1, 0.024, 0.031, length, p.skin)
  box(0, -0.033, 0.108, old ? 0.038 : 0.031, 0.017, length, p.flush)
  box(0, -0.044, 0.105, 0.032, 0.006, 0.022, p.tan)
  for (const s of leftRight) {
    box(0.016 * s, -0.037, 0.101, 0.012, 0.014, 0.018, p.flush)
    box(0.013 * s, -0.043, 0.11, 0.008, 0.005, 0.009, 0x844732)
  }
  const mouth = m === 4 ? 0.021 : old ? 0.033 : 0.027
  if (cap) {
    // Closed lips, with a thin seam that continues into the corners.
    box(0, -0.062, 0.094, 0.047, 0.006, 0.009, 0x985948)
    box(0, -0.07, 0.094, 0.04, 0.006, 0.01, 0xbb7762)
    box(0, -0.066, 0.098, 0.052, 0.003, 0.006, 0x66332e)
    for (const s of leftRight) box(s * 0.028, -0.0665, 0.095, 0.006, 0.003, 0.006, 0x774339)
  } else {
    box(0, -0.066, 0.093, mouth * 2, messy ? 0.018 : 0.007, 0.01, 0x642e29)
    box(0, -0.074, 0.095, mouth * 1.52, 0.007, 0.009, 0xb06956)
    if (old) for (const s of leftRight) box(s * mouth, -0.061, 0.096, 0.011, 0.008, 0.006, 0x783c31)
  }
  if (m === 0 || messy) {
    for (const s of leftRight) {
      box(0.014 * s, -0.055, 0.099, 0.028, messy ? 0.014 : 0.009, 0.009, messy ? 0x856042 : p.low)
      box(0.03 * s, -0.059, 0.095, 0.01, 0.009, 0.006, p.low)
    }
  }
  if (messy) box(0, -0.087, 0.093, 0.03, 0.011, 0.01, 0x76513b)
  if (m === 0 && !lite) {
    for (let i = -4; i <= 4; i++)
      box(i * 0.017, 0.069 + 0.006 * Math.abs(i), 0.091, 0.018, 0.031, 0.013, i % 3 ? p.hair : p.light)
  }
  if (old || bald) {
    if (old) {
      box(0.005, 0.046, 0.09, 0.082, 0.004, 0.004, p.flush)
      box(-0.003, 0.061, 0.088, 0.061, 0.004, 0.004, p.flush)
      for (const s of leftRight)
        for (let j = 0; j < 5; j++)
          box((0.089 - 0.007 * j) * s, 0.043 + j * 0.014, -0.006, 0.017, 0.017, 0.112, j % 2 ? p.hair : p.light)
    }
    if (bald) {
      box(0, 0.01, 0.111, 0.169, 0.012, 0.011, 0xd1d7cf)
      for (const s of leftRight) {
        box(0.045 * s, 0.001, 0.109, 0.071, 0.036, 0.014, 0x121f25)
        box(0.043 * s, -0.018, 0.11, 0.052, 0.012, 0.012, 0x15222a)
        box(0.042 * s, 0.017, 0.117, 0.07, 0.007, 0.008, 0xbfcacf)
        box(0.09 * s, 0.009, 0.057, 0.01, 0.013, 0.11, 0x232e31)
        box(0.06 * s, 0.008, 0.118, 0.023, 0.005, 0.003, 0x527080)
        box(0.046 * s, 0.002, 0.118, 0.012, 0.006, 0.003, 0x415962)
      }
    }
  }
  if (old) {
    for (const s of leftRight) {
      box(s * 0.089, 0.047, 0.034, 0.013, 0.043, 0.039, p.hair)
      box(s * 0.085, 0.054, 0.058, 0.009, 0.035, 0.01, p.light)
      box(s * 0.078, 0.077, 0.047, 0.011, 0.029, 0.028, p.hair)
    }
  }
  const head = group('Head')
  head.add(b.mesh('Face'), eyes, ...brows)
  head.scale.setScalar(1.13)
  group('Lips', head).position.set(-0.006, -0.066, cap ? 0.1 : 0.097)
  group('Chin', head).position.set(0, -p.chin * 0.01, 0.083)
  return { head, eyes, brows }
}

function torso(m: number, p: Person, lite: boolean) {
  const b = new Blocks(),
    box = b.box.bind(b)
  const width = p.shoulder * 1.75,
    shirt = [0x15463b, 0x435655, 0x484441, 0xede8d9, 0x241d21, 0xede6d9][m]
  box(0, 0.76, 0, width, 0.46, 0.248, shirt)
  box(0, 0.95, 0, width + 0.04, 0.102, 0.214, p.coat)
  box(0, 1.005, 0, 0.28, 0.036, 0.185, p.coat)
  box(0, 0.666, 0.01, width - 0.03, 0.21, 0.254, shirt, 0.85)
  box(0, 0.568, 0.021, width, 0.043, 0.249, p.cuff)
  if (m === 3) {
    box(0, 0.79, 0.023, width, 0.24, 0.25, p.coat)
    box(0, 0.754, 0.04, width - 0.03, 0.12, 0.246, p.coat)
    box(0, 0.999, 0, 0.335, 0.06, 0.221, p.skin)
    box(0, 0.958, 0.122, 0.157, 0.088, 0.018, p.skin)
    for (const s of leftRight) {
      box(0.124 * s, 0.996, 0.003, 0.055, 0.087, 0.241, p.coat)
      for (let i = 0; i < 5; i++) box(s * (0.087 - i * 0.017), 0.995 - 0.02 * i, 0.137, 0.02, 0.025, 0.012, p.trim)
    }
    box(0, 0.909, 0.137, 0.044, 0.014, 0.015, p.trim)
    for (let j = 0; j < 3; j++) box(0.01 * j, 0.7 + j * 0.032, 0.167 - j * 0.008, 0.18, 0.009, 0.008, 0xd1c7b5)
  } else if (m === 1) {
    box(0, 0.999, 0, 0.205, 0.107, 0.223, p.cuff)
    box(0, 0.798, 0.128, 0.012, 0.447, 0.009, p.cuff)
    box(0, 0.995, 0.135, 0.015, 0.035, 0.01, 0xb8bbba)
    box(-0.115, 0.897, 0.129, 0.054, 0.021, 0.006, 0x6392a6)
    box(-0.115, 0.899, 0.134, 0.05, 0.005, 0.005, 0xc0caca)
    for (const s of leftRight) box(0.128 * s, 0.65, 0.131, 0.068, 0.018, 0.02, p.cuff)
  } else {
    if (m === 0) {
      for (let i = -6; i <= 6; i++)
        for (let j = 0; j < 11; j++) {
          const a = Math.abs(i % 6),
            diamond = Math.abs(Math.min(a, 6 - a) - 1.5) + Math.abs(j - 5)
          const col =
            j === 1 || j === 9 || j === 5 || j === 3 || j === 7
              ? diamond > 3 && j >= 3 && j <= 7
                ? 0x232323
                : p.trim
              : 0x242526
          if ((j >= 3 && j <= 7) || (j % 2 && i % 2 === 0))
            box(i * 0.016, 0.666 + j * 0.026, 0.135, 0.016, 0.026, 0.008, col)
        }
      for (let i = -12; i <= 12; i++) {
        const n = Math.abs((Math.abs(i) % 10) - 5)
        for (const s of leftRight) box(i * 0.009, 0.795 + s * n * 0.013, 0.142, 0.011, 0.022, 0.005, 0x171f20)
      }
      box(0, 0.966, 0.121, 0.092, 0.063, 0.029, 0x177797)
    }
    if (m === 2) {
      box(0, 0.962, 0.124, 0.23, 0.087, 0.027, 0x292a2a)
      for (const s of leftRight)
        for (let i = 0; i < 7; i++)
          box(s * (0.081 - 0.012 * i), 0.926 - 0.018 * i, 0.143, 0.024, 0.026, 0.012, 0x99978f)
    }
    if (m === 5) {
      for (let i = -4; i <= 4; i++)
        for (let j = 0; j < 13; j++)
          box(
            i * 0.026,
            0.635 + j * 0.028,
            0.132,
            0.026,
            0.028,
            0.012,
            i % 2 ? (j % 2 ? 0x222942 : 0x646977) : j % 2 ? 0x868492 : 0xffedd5
          )
      box(0, 0.954, 0.14, 0.08, 0.096, 0.012, p.skin)
    }
    for (const s of leftRight) {
      const span = m === 4 ? 0.15 : 0.102
      box(s * (width / 2 - 0.031), 0.776, 0.012, 0.112, 0.424, 0.289, p.coat)
      box(s * (width / 2 - span / 2 + 0.011), 0.754, 0.138, span, 0.392, 0.06, p.coat)
      box(s * (width / 2 - 0.018), 0.597, 0.139, 0.065, 0.037, 0.067, p.cuff)
      for (let i = 0; i < 6; i++) {
        const x = s * (0.084 + i * 0.016)
        box(
          x,
          1.014 - i * 0.019,
          0.119,
          m === 0 ? 0.066 : 0.044,
          0.069,
          0.12,
          m === 0 ? p.trim : m === 5 ? 0x686477 : p.trim
        )
        if (m === 0 && !lite) box(x, 0.99 - i * 0.018, 0.184, 0.023, 0.034, 0.017, 0xdbc69e)
        if (m === 2) box(x, 0.79 + i * 0.021, 0.174, 0.059, 0.047, 0.03, p.cuff)
        if (m === 5 || m === 0)
          box(s * (0.029 + i * 0.009), 0.92 + i * 0.017, 0.151, 0.033, 0.036, 0.027, m === 5 ? 0x313650 : shirt)
      }
      if (!lite)
        for (let j = 0; j < 4; j++)
          box(s * (width / 2 - span + 0.015), 0.68 + j * 0.078, 0.169, 0.011, 0.013, 0.009, 0xb39c78)
    }
  }
  return b.mesh('Jacket')
}

function lower(m: number, p: Person, lite: boolean) {
  const b = new Blocks(),
    box = b.box.bind(b)
  box(0, 0.512, 0, 0.33, 0.15, 0.25, p.pants)
  for (const s of leftRight) {
    box(s * 0.126, 0.522, 0.163, 0.152, 0.147, 0.427, p.pants)
    box(s * 0.14, 0.289, 0.363, 0.133, 0.468, 0.145, p.pants)
    box(s * 0.14, 0.103, 0.365, 0.129, 0.05, 0.15, p.pants, 0.7)
    if (m === 4 || m === 1)
      for (let i = 0; i < 3; i++) {
        box(s * 0.208, 0.292, 0.34 + 0.024 * i, 0.009, 0.448, 0.01, m === 4 ? p.coat : p.trim)
        box(s * 0.204, 0.545 - i * 0.018, 0.167, 0.008, 0.01, 0.404, m === 4 ? p.coat : p.trim)
      }
    box(s * 0.14, 0.064, 0.412, 0.139, 0.089, 0.242, m === 4 ? 0xfef1d4 : 0x262326)
    box(s * 0.14, 0.022, 0.42, 0.144, 0.037, 0.271, m === 4 ? 0xd9c5a1 : 0x161519)
    if (!lite) for (let j = 0; j < 3; j++) box(s * 0.14, 0.11, 0.438 + j * 0.022, 0.088, 0.008, 0.01, 0xc5b9ab)
  }
  return b.mesh('Legs')
}

function sleeve(id: ModelId, side: number, upper: boolean, lite: boolean) {
  const m = MODELS.indexOf(id),
    p = people[m],
    bare = m === 3
  const b = new Blocks(),
    box = b.box.bind(b)
  const color = bare ? p.skin : p.coat
  const width = (upper ? 0.126 : 0.108) * (bare ? 0.81 : 1)
  // Each sleeve is a unit rod along local +Y. Scale between joints at runtime.
  box(0, 0.49, 0, width, 1, width, color)
  box(0, 0.15, 0, width + 0.012, 0.29, width + 0.009, color)
  box(0, 0.92, 0, width * 0.93, 0.25, width * 0.95, upper || bare ? color : p.cuff)
  if (!lite && !bare)
    for (let i = 0; i < 3; i++) box(0, 0.32 + i * 0.18, 0.002, width + 0.006, 0.04, width + 0.009, p.coat, 0.78)
  if (m === 1) for (let i = -1; i <= 1; i++) box(side * (width / 2 + 0.008), 0.49, 0.02 * i, 0.007, 0.99, 0.009, p.trim)
  if (!upper && m === 0) box(0, 0.888, 0, 0.114, 0.046, 0.114, 0x28604d)
  if (!upper && m === 5) box(0, 0.905, 0, 0.114, 0.048, 0.114, 0x8a8684)
  return b.mesh(upper ? 'UpperArm' : 'Forearm')
}
export function forearm(id: ModelId, side: number, lite: boolean) {
  return sleeve(id, side, false, lite)
}
export function armParts(id: ModelId, side: number, lite = false) {
  const p = people[MODELS.indexOf(id)]
  const palm = new Blocks(),
    digits = new Blocks()
  palm.box(0, 0, 0.011, 0.084, 0.045, 0.093, p.skin)
  palm.box(0, -0.015, 0.009, 0.079, 0.023, 0.072, p.tan)
  palm.box(-side * 0.045, 0.005, 0.05, 0.027, 0.031, 0.065, p.skin)
  palm.box(-side * 0.046, 0.016, 0.074, 0.024, 0.015, 0.02, 0xffd6b3)
  for (let j = 0; j < 4; j++) {
    const x = (j - 1.5) * 0.021 * side,
      d = [0.055, 0.064, 0.057, 0.043][j]
    digits.box(x, 0, d * 0.45, 0.019, 0.025, d, p.skin)
    digits.box(x, -0.011, d, 0.018, 0.031, 0.022, p.flush)
    if (!lite) digits.box(x, 0.005, d - 0.003, 0.013, 0.008, 0.015, 0xffd2b0)
  }
  const wrist = group(side === 1 ? 'LeftWrist' : 'RightWrist')
  const fingers = digits.mesh('Fingers')
  fingers.position.set(0, 0.006, 0.05)
  wrist.add(palm.mesh('Palm'), fingers)
  return { upper: sleeve(id, side, true, lite), lower: forearm(id, side, lite), wrist, fingers }
}
const up = new Vector3(0, 1, 0)
const down = new Vector3(0, -1, 0)
const flip = new Quaternion(1, 0, 0, 0)
const initial = new Quaternion().setFromAxisAngle(up, Math.PI)
function orientWrist(q: Quaternion, target: Quaternion, motion: WristPose, local = false) {
  const a = motion.reach
  if (motion.gesture === 'middle') {
    // Crossing 180 degrees in yaw must not reverse the interpolation
    // halfway through raising the hand. Pass through a thumb-up pose.
    const via = new Quaternion().setFromEuler(new Euler(0.84, 1.58, 0, 'YXZ'))
    if (local) via.premultiply(initial)
    q.slerp(via, a).slerp(via.slerp(target, a), a)
  } else q.slerp(target, a)
}

export function segment(part: Object3D, from: Vector3, to: Vector3) {
  const axis = new Vector3().subVectors(to, from)
  part.position.copy(from)
  part.scale.y = axis.length()
  // A hanging upper arm sits at the antipode of +Y. Use -Y as its
  // rest direction to avoid a full roll when the elbow passes underneath.
  axis.normalize()
  if (part.name === 'UpperArm') part.quaternion.setFromUnitVectors(down, axis).multiply(flip)
  else part.quaternion.setFromUnitVectors(up, axis)
}
function armElbow(shoulder: Vector3, hand: Vector3, side: number, frame: Quaternion) {
  // Solve in the jacket frame. Both lengths stay fixed within reach.
  // Aim the elbow back when reaching down beside the hip, and out
  // when the forearm crosses the chest on the way to the face.
  const delta = hand.clone().sub(shoulder).applyQuaternion(frame.clone().invert())
  const distance = delta.length()
  const forward = step(0, 0.26, delta.z)
  const across = step(0, 0.16, -side * delta.x) * forward
  const pole = new Vector3(side * (0.36 + 0.68 * forward), -0.85, -0.95 + 0.84 * forward + 0.84 * across)
  const elbow = delta.clone().multiplyScalar(0.5)
  delta.normalize()
  pole.addScaledVector(delta, -pole.dot(delta)).normalize()
  elbow.addScaledVector(pole, Math.sqrt(Math.max(0.0025, 0.302 ** 2 - (distance / 2) ** 2)))
  return elbow.applyQuaternion(frame).add(shoulder)
}

// Free gestures can follow a distant look target only within the reach of
// the arm. Keep the elbow slightly bent and bring the wrist back in line
// with the forearm. Held objects use their own fixed contact points instead.
function guideHand(wrist: Object3D, shoulder: Vector3, frame: Quaternion) {
  const offset = wrist.position.clone().sub(shoulder).clampLength(0, 0.578)
  wrist.position.copy(shoulder).add(offset)
  const elbow = armElbow(shoulder, wrist.position, -1, frame)
  const forearm = offset.subVectors(wrist.position, elbow).normalize()
  const hand = new Vector3(0, 0, -1).applyQuaternion(wrist.quaternion)
  const bend = hand.angleTo(forearm)
  const limit = 62 * rad
  if (bend > limit) {
    const align = new Quaternion().setFromUnitVectors(hand, forearm)
    wrist.quaternion.premultiply(new Quaternion().slerp(align, 1 - limit / bend))
  }
}

type ToastPose = { toastRise: number; contact: number; lift: number }
function localShoulder(width: number, distance: number, lean: number, toast?: ToastPose) {
  // The right shoulder reaches towards the table. The left stays back
  // against the bench so the cards can be held close to the chest.
  const back = width > 0 ? 0.081 : 0.146
  return new Vector3(width + 0.122 * lean, 0.94 - 0.16 * lean + 0.295 * (toast?.toastRise ?? 0), distance + back - 0.042 * lean - 0.32 * (toast?.contact ?? 0))
}

export interface Angles {
  yaw: number
  pitch: number
  roll: number
}
export const neutral: Angles = { yaw: 0, pitch: -17, roll: 0 }
export function man(id: ModelId, lite = false, restDepth?: number) {
  const m = MODELS.indexOf(id),
    p = people[m]
  const root = group(id),
    pelvis = group('Pelvis', root),
    spine = group('Spine', pelvis)
  const chest = group('Chest', spine),
    neck = group('Neck', chest)
  const { head, eyes, brows } = sculpture(m, p, lite)
  const neckMesh = new Blocks()
  neckMesh.box(0, -0.035, 0, 0.128, 0.135, 0.128, p.tan)
  neck.add(neckMesh.mesh('Nape'), head)
  neck.position.set(0, p.height - 0.096, 0.019)
  head.position.set(0, 0.096, 0.006)
  pelvis.add(lower(m, p, lite))
  const belt = new Blocks()
  belt.box(0, .5, 0, .297, 1, .201, p.pants)
  const waistcoat = belt.mesh('Waist')
  pelvis.add(waistcoat)
  chest.add(torso(m, p, lite))
  const right = rightHand(id)
  const arms = leftRight.map((side) => {
    const arm =
      side === 1
        ? armParts(id, side, lite)
        : { upper: sleeve(id, side, true, lite), lower: forearm(id, side, lite), ...right }
    const g = group(side === 1 ? 'Left' : 'Right', root)
    g.add(arm.upper, arm.lower, arm.wrist)
    return arm
  })
  arms[1].wrist.name = 'EmptyLeftWrist'
  const holdingWrist = group('LeftWrist', root)
  const fan = group('FanGrip', holdingWrist)
  fan.position.set(-0.037, 0.048, 0.106)
  group('FreeGrip', arms[0].wrist).position.set(0, 0.022, -0.12)
  // Seen from across the table, the curled fingers are on the backs of
  // the cards. The thumb and palm stay on the player's side. The packet
  // occupies only |z| < 6 mm, with its lowest corner above y = -59 mm.
  const holding = new Blocks()
  holding.box(0.019, -0.045, -0.047, 0.082, 0.065, 0.066, p.skin)
  holding.box(0.026, -0.058, -0.064, 0.071, 0.054, 0.064, p.tan)
  holding.box(-0.013, -0.012, -0.021, 0.028, 0.058, 0.024, p.skin)
  holding.box(-0.016, 0.016, -0.02, 0.024, 0.026, 0.023, p.flush)
  holding.box(0.008, -0.072, -0.009, 0.078, 0.024, 0.061, p.skin)
  for (let i = 0; i < 4; i++) {
    const x = (i - 1.5) * 0.019 + 0.008,
      y = [-0.006, -0.003, -0.009, -0.018][i]
    holding.box(x, (y - 0.075) / 2, 0.021, 0.018, 0.075 + y, 0.022, p.skin)
    holding.box(x, y, 0.019, 0.017, 0.024, 0.021, p.flush)
    holding.box(x, y + 0.002, 0.03, 0.013, 0.013, 0.003, 0xffd5b1)
  }
  fan.add(holding.mesh('Curled fingers'))
  fan.rotation.set(0.095, -0.16, -0.115, 'YXZ')
  const fanOffset = fan.position.clone()
  const fanRest = fan.quaternion.clone()
  const swing = new Euler(0, 0, 0, 'YXZ')
  const grip = new Vector3()
  let articulated = false
  function connect(arm: (typeof arms)[number], shoulder: Vector3, hand: Vector3, side: number) {
    const elbow = armElbow(shoulder, hand, side, chest.quaternion)
    segment(arm.upper, shoulder, elbow)
    segment(arm.lower, elbow, hand)
  }
  function cuff() {
    const { wrist } = right
    return new Vector3(0, 0.031, 0.026)
      .multiplyScalar(wrist.scale.x)
      .applyQuaternion(wrist.quaternion)
      .add(wrist.position)
  }
  function play(motion: WristPose) {
    const { wrist } = right,
      a = motion.reach
    wrist.position.lerp(motion.position, a)
    wrist.position.y += 0.072 * Math.sin(a * Math.PI)
    if (motion.gesture === 'like' || motion.gesture === 'middle') wrist.position.z += 0.121 * Math.sin(a * Math.PI)
    orientWrist(wrist.quaternion, motion.rotation, motion)
    wrist.scale.setScalar(1 + (motion.scale - 1) * a)
    right.bend(motion)
    articulated = true
    const shoulder = new Vector3(-p.shoulder, 0.94, 0).applyQuaternion(chest.quaternion).add(chest.position)
    if (motion.gesture === 'like' || motion.gesture === 'middle') guideHand(wrist, shoulder, chest.quaternion)
    const end = cuff()
    connect(arms[0], shoulder, end, -1)
  }
  function pose(
    a: Angles,
    look: Angles,
    bodyYaw: number,
    t: number,
    reach = 0,
    rest = false,
    sweep = 0,
    lean = 0,
    aside = 0,
    smoking = 0,
    drink = 0,
    anger = 0,
    stand = 0,
    stretch?: Vector3,
    toast?: ToastPose
  ) {
    const turning = clamp(Math.abs(bodyYaw) - 30, 0, 75) * Math.sign(bodyYaw) / 3
    const y = turning * (1 - 0.8 * lean - 0.6 * drink) * (1 - (toast?.lift ?? 0))
    const breath = Math.sin(t * 1.62 + m) * 0.003
    // Pivot around the seated waist. Neck and shoulders share the same transform.
    chest.rotation.set(0.1 * lean, -y * rad, 0.245 * lean, 'YXZ')
    chest.position.set(0.106 * lean, breath - 0.124 * lean, -0.052 * lean)
    // On the diagonal benches leave room for the front corner of the jacket.
    const back = restDepth ? 0.062 : 0
    chest.position.z -= back
    const lift = toast?.toastRise ?? 0
    const forward = toast?.contact ?? 0
    waistcoat.visible = !!stretch || lift > 0
    if (lift) {
      // Unweight the hips first. Bend under the upper bunk, then move the
      // waist over the table only when the jacket has cleared the edge.
      const bend = 0.242 * lift + 0.353 * forward
      chest.rotation.set(bend, -y * rad * (1 - lift), 0, 'YXZ')
      chest.position.y += 0.38 * lift + 0.54 * (1 - Math.cos(bend))
      chest.position.z += 0.174 * forward - 0.54 * Math.sin(bend)
    } else if (stretch) {
      const turn = clamp(Math.atan2(stretch.x, stretch.z), -1.42, 1.42) * step(0, 0.52, stretch.length())
      const reach = clamp(Math.hypot(stretch.x, stretch.z) - 0.48, 0, 0.4)
      chest.rotation.set(0.41 * reach, turn * 0.63, -0.32 * stretch.x, 'YXZ')
      const waist = new Vector3(0, 0.554, 0)
      chest.position.add(waist.clone().sub(waist.applyQuaternion(chest.quaternion)))
      chest.position.y += 0.16 * stand
      chest.position.z += reach * 0.64
      chest.position.x += 0.093 * stretch.x
    }
    if (waistcoat.visible) {
      const hips = new Vector3(0, 0.49, -back)
      const torso = new Vector3(0, 0.635, 0).applyQuaternion(chest.quaternion).add(chest.position)
      segment(waistcoat, hips, torso)
    }
    // Meet the cigarette halfway. The neck turns less than the eyes when
    // looking over a shoulder, keeping the right arm in front of the coat.
    smoking = Math.min(1, smoking * 1.5)
    const relative = clamp(a.yaw - y, -80, 80)
    const contact = Math.max(smoking, drink)
    const turn = relative + (clamp(relative, -28 + 9 * smoking, 25 - 6 * smoking) - relative) * contact
    const pitch = a.pitch + (clamp(a.pitch, -1, 18 - 4 * drink) - a.pitch) * contact
    neck.position.z = 0.019 + 0.06 * smoking + (restDepth ? 0.078 : 0.046) * drink
    neck.rotation.set(-pitch * rad * 0.28, -turn * rad * 0.31, 0, 'YXZ')
    head.rotation.set(-pitch * rad * 0.72, -turn * rad * 0.69, a.roll * rad * (1 - 0.6 * drink), 'YXZ')
    eyes.position.set(
      clamp((look.yaw - a.yaw) * -0.00051, -0.009, 0.009),
      clamp((look.pitch - a.pitch) * 0.0004, -0.004, 0.004),
      0
    )
    eyes.scale.y = 1 - 0.35 * anger
    for (const brow of brows) {
      brow.rotation.z = Math.sign(brow.position.x) * anger * 0.42
      brow.position.y = 0.021 - 0.004 * anger
    }
    eyes.visible = !t || (t + m * 0.77) % (3.19 + m * 0.21) > 0.135
    for (let j = 0; j < 2; j++) {
      const side = leftRight[j],
        arm = arms[j],
        move = j === 0 ? reach : 0
      const shoulder = new Vector3(side * p.shoulder, 0.94, 0).applyQuaternion(chest.quaternion).add(chest.position)
      const hand = arm.wrist.position
      hand.set(
        side * (j ? 0.088 : Math.max(0.302, p.shoulder + 0.088)) + sweep * move,
        (j ? 0.889 : 0.805) + move * 0.095 + (rest ? -0.093 : breath),
        (rest ? 0.173 : j ? 0.251 : 0.218) + move * 0.258
      )
      if (j) {
        // Move the entire packet (including the curled fingers) in the same
        // frame as the head. Limit the reach to an arc the elbow can follow.
        const yaw = rest ? 0 : clamp(-a.yaw * 0.68, -42, 44) * rad
        const pitch = rest ? 0 : clamp(a.pitch - neutral.pitch, -32, 45) * rad
        const roll = rest ? 0 : a.roll * rad * 0.72
        swing.set(-pitch * 0.47, yaw, roll, 'YXZ')
        fan.quaternion.setFromEuler(swing)
        fan.position.copy(fanOffset).applyQuaternion(fan.quaternion)
        fan.quaternion.multiply(fanRest)
        hand.x += 0.2 * Math.sin(yaw) + 0.094 * aside
        hand.y += Math.max(-0.027, 0.113 * Math.sin(pitch)) - 0.032 * aside + 0.042 * lean
        hand.y += 0.25 * lift
        hand.z += 0.189 * forward - 0.051 * (1 - Math.cos(yaw))
        arm.wrist.rotation.set(-0.53, -side * 0.56, -0.72)
        arm.fingers.rotation.x = 0.76 + Math.sin(t * 2.35 + j) * 0.04
        connect(arm, shoulder, hand, side)
      } else {
        if (restDepth && !rest) {
          hand.x = -.335 + (sweep * .18 + .026) * move
          hand.z += (restDepth-.218) * (1-move)
        }
        arm.wrist.rotation.set(move * 0.18, Math.PI + (restDepth ? -0.22 + 0.41 * move : 0.19), 0)
        arm.wrist.scale.setScalar(1)
        if (!rest) hand.y = 0.758 + move * 0.12
        if (articulated) right.bend()
        articulated = false
        connect(arm, shoulder, cuff(), side)
      }
    }
    fan.visible = !rest
    arms[1].wrist.visible = rest
    holdingWrist.position.copy(arms[1].wrist.position)
    grip.copy(fan.position).add(holdingWrist.position)
  }
  // Applied after the normal pose so the shoulders and the cards in the
  // observer's own hand keep their resting position. +Z is face forward.
  function watchCard(world: Vector3, weight: number) {
    if (weight <= 0) return
    const target = chest.worldToLocal(world.clone())
    const aim = (d: Vector3, share: number) => {
      const yaw = clamp(Math.atan2(d.x, d.z), -1.32, 1.32)
      const pitch = Math.atan2(-d.y, Math.hypot(d.x, d.z))
      return new Quaternion().setFromEuler(new Euler(pitch * share, yaw * share, 0, 'YXZ'))
    }
    const pivot = new Vector3(0, p.height, 0.025)
    neck.quaternion.slerp(aim(target.clone().sub(pivot), 0.31), weight)
    // The neck turn also moves the eye line. Recompute it before aiming
    // the head so neighbours at the same bench look at the raised card.
    pivot.copy(head.position).applyQuaternion(neck.quaternion).add(neck.position)
    const facing = aim(target.sub(pivot), 1)
    head.quaternion.slerp(neck.quaternion.clone().invert().multiply(facing), weight)
    eyes.position.multiplyScalar(1 - weight)
  }
  // Both palm pads meet in the same vertical plane. The open left hand
  // points along +Z, while the articulated right hand points along -Z.
  function applaud(amount: number, spread: number, time: number, phase: number) {
    const nod = amount * Math.sin(phase * 2)
    const glance = {
      yaw: 9 * Math.sin(phase * 0.41) * amount,
      pitch: -6 + 3.2 * nod,
      roll: 2 * Math.cos(phase * 0.59) * amount,
    }
    pose(glance, glance, 0, time, 0, true)
    const height = p.height - 0.236 + 0.017 * nod
    const sideways = 0.023 * Math.sin(phase * 0.57)
    for (const [j, arm] of arms.entries()) {
      const side = leftRight[j]
      const hand = arm.wrist
      const gap = spread * 0.163
      const target = new Vector3(sideways + side * (gap + (j ? 0.027 : 0.001)), height, 0.325 - spread * 0.068)
      const palm = new Quaternion().setFromEuler(new Euler(-1.04 + 0.12 * spread, j ? 0 : Math.PI, -Math.PI / 2))
      hand.position.lerp(target, amount)
      hand.quaternion.slerp(palm, amount)
      if (j) arm.fingers.rotation.x *= 1 - amount
      const shoulder = new Vector3(side * p.shoulder, 0.94, 0).add(chest.position)
      connect(arm, shoulder, j ? hand.position : cuff(), side)
    }
  }
  pose(neutral, neutral, 0, 0)
  return { root, chest, head, eyes, fan, pose, watchCard, play, applaud, grip, height: p.height, shoulder: p.shoulder }
}

// Left hand viewed from the player's eyes. The palm and fingers run behind
// the packet, while the two thumb joints pinch the front of the bottom edge.
// Positions here are in card widths, relative to the centre of the pinch.
export function cardGrip(id: ModelId) {
  const p = people[MODELS.indexOf(id)]
  const grip = new Group()
  const rear = group('Behind the cards', grip)
  const front = group('Across the cards', grip)
  const back = new Blocks()
  back.box(-0.13, -0.17, -0.41, 0.83, 0.49, 0.3, p.skin)
  back.box(-0.2, -0.26, -0.35, 0.67, 0.4, 0.32, p.tan)
  back.box(-0.4, -0.23, -0.33, 0.5, 0.38, 0.38, p.skin)
  for (let i = 0; i < 4; i++) {
    const x = i * 0.176 - 0.19,
      y = [0.33, 0.41, 0.35, 0.24][i]
    back.box(x, y * 0.43, -0.35, 0.172, y + 0.16, 0.17, p.skin)
    back.box(x, y, -0.33, 0.157, 0.16, 0.154, p.flush)
    back.box(x, y + 0.07, -0.31, 0.127, 0.087, 0.132, p.skin)
  }
  const palm = back.mesh('Holding palm')
  palm.rotation.z = 0.31
  rear.add(palm)
  // Route the connection around the bottom edge of even the most tilted card.
  const heel = new Blocks()
  heel.box(-0.355, -0.584, 0, 0.47, 0.147, 1, p.tan)
  const bridge = heel.mesh('Heel of the hand')
  grip.add(bridge)
  const pad = new Blocks()
  pad.box(-0.37, -0.43, 0.123, 0.393, 0.31, 0.217, p.skin)
  pad.box(-0.279, -0.366, 0.122, 0.322, 0.24, 0.207, p.skin)
  pad.box(-0.407, -0.545, 0.112, 0.316, 0.145, 0.18, p.tan)
  front.add(pad.mesh('Thenar'))
  const base = new Blocks()
  base.box(-0.25, 0, 0, 0.54, 0.245, 0.22, p.skin)
  base.box(-0.28, -0.078, 0, 0.46, 0.141, 0.184, p.tan)
  base.box(-0.073, 0.018, 0, 0.215, 0.228, 0.226, p.skin)
  const knuckle = base.mesh('Thumb base')
  knuckle.position.set(-0.04, -0.026, 0.127)
  knuckle.rotation.z = 0.71
  front.add(knuckle)
  const tip = new Blocks()
  tip.box(0.098, 0, 0, 0.236, 0.214, 0.201, p.skin)
  tip.box(0.225, 0.002, 0, 0.095, 0.189, 0.178, p.skin)
  tip.box(0.272, 0.006, 0, 0.047, 0.144, 0.139, p.flush)
  tip.box(0.143, -0.081, 0, 0.221, 0.062, 0.157, p.flush)
  tip.box(0.173, 0.025, 0.104, 0.143, 0.122, 0.021, 0xffd0ac)
  tip.box(0.174, 0.022, 0.117, 0.112, 0.114, 0.008, 0xffddbc)
  tip.box(0.243, 0.024, 0.105, 0.017, 0.101, 0.017, 0xffe6c6)
  const thumb = tip.mesh('Thumb pad')
  thumb.position.set(-0.06, -0.019, 0.114)
  thumb.rotation.z = 0.37
  front.add(thumb)
  function pinch(backDepth: number, frontDepth: number) {
    rear.position.z = -backDepth
    front.position.z = frontDepth
    bridge.position.z = (frontDepth - backDepth) / 2 - 0.09
    bridge.scale.z = 0.45 + frontDepth + backDepth
  }
  return { grip, thumb, pinch }
}

// Both views use the same articulated digits and pinch dimensions.
function rightHand(id: ModelId) {
  const p = people[MODELS.indexOf(id)]
  const wrist = group('RightWrist')
  const fingers = group('Fingers', wrist)
  const palm = new Blocks()
  palm.box(0, 0.019, -0.034, 0.083, 0.038, 0.077, p.skin)
  palm.box(0, 0.019, 0.003, 0.071, 0.036, 0.057, p.skin)
  palm.box(0, 0.024, 0.022, 0.074, 0.042, 0.044, p.skin)
  palm.box(0, 0.041, -0.028, 0.066, 0.013, 0.067, p.skin)
  palm.box(0.002, 0.006, -0.038, 0.085, 0.012, 0.056, p.tan)
  const hand = palm.mesh('Palm')
  wrist.add(hand)
  // Two phalanges per digit. The thumb and index pads stay parallel to
  // the two faces of the paper. Their separation accounts for a packet.
  const forward = new Vector3(0, 0, -1)
  const digits = Array.from({ length: 5 }, (_, i) => {
    const thumb = i === 0
    const radius = thumb ? 0.011 : 0.009
    const base = new Blocks(),
      pad = new Blocks()
    base.box(0, 0, -0.5, radius * 2 + 0.002, 0.028, 1.055, p.skin)
    base.box(0, 0.01, -0.16, radius * 2, 0.017, 0.32, p.skin)
    pad.box(0, 0, -0.38, 2 * radius, 0.02, 0.8, p.skin)
    pad.box(0, 0, -0.84, 2 * radius - 0.001, 0.018, 0.32, p.flush)
    if (thumb) pad.box(-0.011, 0.001, -0.64, 0.003, 0.014, 0.47, 0xffd5b1)
    else pad.box(0, 0.01, -0.64, 0.013, 0.004, 0.47, 0xffd5b1)
    const proximal = base.mesh('Knuckle ' + i),
      tip = pad.mesh('Fingertip ' + i)
    fingers.add(proximal, tip)
    const x = (i - 2.5) * 0.021
    const start = thumb ? new Vector3(-0.031, 0.017, -0.024) : new Vector3(x, 0.017, -0.057)
    const straight = thumb ? new Vector3(-0.062, 0.017, -0.059) : new Vector3(x + (i - 2.5) * 0.005, 0.017, -0.102)
    const reach = [0.037, 0.033, 0.039, 0.03, 0.019][i]
    return (curl: number, gap: number, motion?: WristPose) => {
      const pinch = i < 2
      const side = -0.018 + (thumb ? -1 : 1) * (gap + radius)
      const joint = new Vector3(pinch ? side : x + 0.012, pinch ? 0.022 : 0.02, -(pinch ? 0.088 : 0.078))
      joint.lerpVectors(straight, joint, curl)
      // Roll the back of the hand towards the player, with the pads
      // remaining square to the face and back of the card.
      const base = start.clone()
      base.y -= 0.022
      base.applyAxisAngle(forward, -hand.rotation.z)
      base.y += 0.022
      const amount = motion?.grip ?? 0
      const kind = motion?.gesture
      if (kind && amount > 0) {
        // Joint targets in the wrist frame. The index and middle pads straddle
        // the paper tube, while the other poses wrap around a glass or a fist.
        const y = 0.051 - (i - 1) * 0.021
        let knuckle: Vector3, end: Vector3
        if (kind === 'middle') {
          // Palm stays flat in the wrist frame. Fold the three shorter
          // digits into the palm and close the thumb across the index.
          if (i === 2) {
            knuckle = new Vector3(x, 0.019, -0.108)
            end = new Vector3(x, 0.015, -0.151)
          } else if (thumb) {
            knuckle = new Vector3(-0.051, -0.019, -0.043)
            end = new Vector3(-0.021, -0.048, -0.058)
          } else {
            const length = i === 4 ? 0.011 : 0
            knuckle = new Vector3(x, -0.019, -0.086 + length)
            end = new Vector3(x, -0.026, -0.049 + length)
          }
        } else if (kind === 'tea') {
          // Curl around the vertical grip. The thumb rests above the loop.
          if (thumb) {
            knuckle = new Vector3(-.042, .059, -.043)
            end = new Vector3(-.068, .059, -.068)
          } else {
            const h = y - .013
            knuckle = new Vector3(-.039, h, -.089)
            end = new Vector3(-.069, h, -.06)
          }
        } else if (kind === 'smoke' && (i === 1 || i === 2)) {
          const top = i === 1
          knuckle = new Vector3(-0.027, top ? 0.058 : 0.022, -0.079)
          end = new Vector3(-0.064, top ? 0.055 : 0.025, -0.075)
        } else if (thumb) {
          knuckle = kind === 'like' ? new Vector3(-0.019, 0.079, -0.032) : new Vector3(-0.046, 0.044, -0.014)
          end = kind === 'like' ? new Vector3(-0.014, 0.115, -0.033) : new Vector3(-0.072, 0.026, -0.025)
        } else if (kind === 'beer') {
          knuckle = new Vector3(-0.029, y, -0.098)
          end = new Vector3(-0.077, y + 0.002, -0.089)
        } else {
          knuckle = new Vector3(-0.039, y, -0.077 + i * 0.003)
          end = new Vector3(-0.044, y, -0.036 + i * 0.002)
        }
        joint.lerp(knuckle, amount)
        // Rotate the finger through its bend. Interpolating two opposite
        // endpoints would collapse the phalanx midway through a fist.
        const final = end.sub(knuckle)
        tip.position.copy(joint)
        tip.position.y -= 0.007 * (1 - amount)
        tip.scale.z = reach + (final.length() - reach) * amount
        tip.quaternion.setFromAxisAngle(up, thumb ? 0.28 : 0)
          .slerp(new Quaternion().setFromUnitVectors(forward, final.normalize()), amount)
        if (kind === 'middle') {
          // Keep the two blocks joined as the fingertip folds back.
          tip.position.addScaledVector(final.copy(forward).applyQuaternion(tip.quaternion), -0.003 * amount)
          tip.scale.z += 0.003 * amount
        }
      }
      const to = joint.clone().sub(base)
      proximal.position.copy(base)
      proximal.scale.z = to.length()
      proximal.quaternion.setFromUnitVectors(forward, to.normalize())
      if (kind && amount > 0) return
      tip.position.copy(joint)
      tip.position.y -= 0.007 * (1 - curl)
      tip.rotation.set(pinch ? 0 : -curl * 1.35, thumb ? 0.28 * (1 - curl) : 0, 0)
      tip.scale.z = reach + (pinch ? 0.014 : 0) * curl
    }
  })
  function bend(motion?: WristPose) {
    const turn = motion?.gesture === 'middle' ? 0 : (motion?.grip ?? 0)
    hand.rotation.z = 0.78 * (motion?.curl ?? 0) - (turn * Math.PI) / 2
    hand.position.set(0.022 * Math.sin(hand.rotation.z), 0.022 * (1 - Math.cos(hand.rotation.z)), 0)
    for (const digit of digits) digit(motion?.curl ?? 0, motion?.opening ?? 0, motion)
  }
  bend()
  return { wrist, fingers, bend }
}

export function restingRightArm(id: ModelId, lite: boolean, distance = 0.9, restDepth?:number) {
  const width = people[MODELS.indexOf(id)].shoulder
  const root = group('Right arm at table')
  const { wrist, fingers, bend } = rightHand(id)
  const sleeve = forearm(id, -1, lite)
  root.add(wrist, sleeve)
  const contact = new Blocks()
  contact.box(0, 0, -0.038, 0.095, 0.0004, 0.115, 0x1e3b51)
  for (let i = 0; i < 4; i++) contact.box((i - 1.5) * 0.025, 0, -0.105, 0.024, 0.0004, 0.058, 0x1e3b51)
  const shadow = contact.mesh('Contact shadow')
  root.add(shadow)
  const home = new Vector3(),
    elbow = new Vector3()
  const relaxed = new Quaternion().setFromAxisAngle(up, restDepth ? -0.22 : 0.34)
  let active = false
  function pose(motion?: WristPose, lean = 0, toast?: ToastPose) {
    if (!motion && !active) return
    active = !!motion
    const a = motion?.reach ?? 0
    wrist.position.copy(home)
    wrist.quaternion.copy(relaxed)
    wrist.scale.setScalar(1)
    if (motion) {
      const inv = root.quaternion.clone().invert()
      wrist.position.lerp(motion.position.clone().applyQuaternion(inv), a)
      wrist.position.y += Math.sin(a * Math.PI) * 0.084
      orientWrist(wrist.quaternion, inv.multiply(motion.rotation), motion, true)
      wrist.scale.setScalar(1 + (motion.scale - 1) * a)
    }
    bend(motion)
    shadow.visible = a < 0.01
    const shoulder = localShoulder(width, distance, lean, toast)
    if (motion?.gesture === 'like' || motion?.gesture === 'middle') guideHand(wrist, shoulder, initial)
    const cuff = new Vector3(0, 0.038, 0.033)
      .multiplyScalar(wrist.scale.x)
      .applyQuaternion(wrist.quaternion)
      .add(wrist.position)
    // Match the shoulder used by seatedBody, including the lean on pickup.
    // First person looks down -Z, so turn into the same frame as the actor.
    elbow.copy(armElbow(shoulder, cuff, -1, initial))
    segment(sleeve, elbow, cuff)
    sleeve.scale.x = sleeve.scale.z = 0.82 * wrist.scale.x
  }
  function rest(aspect: number) {
    if(restDepth)home.set(.335,.758,distance-restDepth)
    else home.set(clamp(aspect * 0.433, 0.293, 0.342), 0.758, 0.544)
    shadow.position.copy(home).add(new Vector3(0.004, 0.00055, 0))
    shadow.quaternion.copy(relaxed)
    active = true
    pose()
  }
  return { root, rest, pose, wrist, fingers, elbow }
}

// The local body uses the same outfit and seated legs as the full actor.
// In bench coordinates +Z points towards the back of the bench.
export function seatedBody(id: ModelId, lite: boolean, distance: number) {
  const m = MODELS.indexOf(id),
    p = people[m]
  const root = group('First person')
  const body = group('Seated body', root)
  const chest = torso(m, p, lite)
  body.rotation.y = Math.PI
  body.position.z = distance + 0.146
  body.add(lower(m, p, lite), chest)
  const left = armParts(id, 1, lite)
  const right = sleeve(id, -1, true, lite)
  const relaxed = new Vector3(-0.292, 0.682, body.position.z - 0.036)
  left.wrist.position.set(-0.158, 0.623, body.position.z - 0.239)
  left.wrist.rotation.y = Math.PI - 0.32
  segment(left.lower, relaxed, left.wrist.position)
  root.add(left.upper, left.lower, left.wrist, right)
  chest.rotation.x = -0.19
  function leftElbow(wrist: Vector3, lean: number, toast?: ToastPose) {
    return armElbow(localShoulder(-p.shoulder, distance, lean, toast), wrist, 1, initial)
  }
  function pose(breath: number, l: Vector3 | undefined, r: Vector3, lean = 0, toast?: ToastPose) {
    chest.position.set(0.106 * lean, breath + 0.028 - 0.124 * lean, 0.123 - lean * 0.052)
    chest.position.y += 0.295 * (toast?.toastRise ?? 0)
    chest.position.z += 0.22 * (toast?.contact ?? 0)
    chest.rotation.z = 0.245 * lean
    const shoulder = localShoulder(p.shoulder, distance, lean, toast)
    shoulder.y += breath
    segment(right, shoulder, r)
    const other = localShoulder(-p.shoulder, distance, lean, toast)
    other.y += breath
    left.lower.visible = left.wrist.visible = !l
    segment(left.upper, other, l ?? relaxed)
  }
  return { root, pose, leftElbow }
}
