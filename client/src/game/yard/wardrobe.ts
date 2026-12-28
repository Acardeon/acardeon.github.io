import { Color, DynamicDrawUsage, MathUtils, Quaternion, Vector3 } from 'three'
import { Shape, type Band, type XYZ } from './shape.js'
import { clamp } from './mesh.js'
import { mioJacket, mioShoes, trouserSeam } from './mioOutfit.js'

interface Outfit {
  skin: number
  coat: number
  trim: number
  cuff: number
  pants: number
  shoulder: number
}

const both = [-1, 1]
const pi = Math.PI
const mix = (a: number, b: number, t: number) => a + (b - a) * t
const sample = <T>(n: number, at: (f: number) => T) => Array.from({ length: n + 1 }, (_, i) => at(i / n))
const shade = (color: number, gain: number) =>
  [16, 8, 0].reduce((c, s) => c | (Math.min(255, Math.round(((color >> s) & 255) * gain)) << s), 0)

// The seam, facing and shirt are cut from the same chest profile. The front
// plane is curved even on the printed parts so the pattern wraps the belly.
function chestProfile(p: Outfit, m: number): Band[] {
  const width = p.shoulder
  const tank = m === 3
  const belly = [0, 0.003, 0.005, 0.026, 0.007, 0.017][m]
  const w = width * (tank ? 0.78 : 0.84)
  return [
    [0.532, w * 0.89, 0.099, 0, 0.003],
    [0.542, w * 0.99, 0.119, 0, 0.006],
    [0.57, w, 0.123, 0, 0.006],
    [0.583, w * 0.984, 0.117, 0, 0.007],
    [0.599, w * 1.028, 0.126, 0, 0.007],
    [0.618, w * 1.016, 0.123, 0, 0.009],
    [0.644, w * 1.036, 0.124, 0, 0.012 + belly * 0.34],
    [0.667, w * 1.015, 0.118, 0, 0.012 + belly * 0.63],
    [0.704, w * 1.009, 0.119, 0, 0.012 + belly],
    [0.752, w * 0.995, 0.118, 0, 0.011 + belly * 0.8],
    [0.796, w * 1.027, 0.12, 0, 0.008 + belly * 0.5],
    [0.85, w * 1.05, 0.122, 0, 0.006 + belly * 0.2],
    [0.898, w * 1.078, 0.122, 0, 0.004],
    [0.94, width * 1.036, 0.119, 0, 0.002],
    [0.97, width * 1.027, 0.113, 0, 0],
    [0.989, width * 0.98, 0.102],
    [1.01, width * 0.777, 0.09],
    [1.024, width * 0.501, 0.075],
    [1.032, width * 0.34, 0.067],
  ]
}

function section(rows: (number | undefined)[][], y: number, column: number) {
  let i = 1
  while (i < rows.length - 1 && y > rows[i][0]!) i++
  const a = rows[i - 1],
    b = rows[i]
  return mix(a[column] ?? 0, b[column] ?? 0, clamp((y - a[0]!) / (b[0]! - a[0]!), 0, 1))
}

type Seam = [height: number, inner: number, outer: number, lift?: number, outerLift?: number]

export function torso(m: number, p: Outfit, lite: boolean) {
  if (m === 7) return mioJacket(p.coat, p.trim, lite)
  const b = new Shape(lite)
  const rows = chestProfile(p, m)
  const tank = m === 3,
    leather = m === 2 || m === 4
  const count = lite ? 20 : 32
  const exponent = 0.84
  const width = (y: number) => section(rows, y, 1)
  const point = (x: number, y: number, lift = 0): XYZ => {
    const t = Math.abs(x) / width(y)
    const z = Math.max(0, 1 - t ** (2 / exponent)) ** (exponent / 2)
    return [x, y, z * section(rows, y, 2) + section(rows, y, 4) + lift]
  }
  function panel(edges: Seam[], color: number, sign = 1, n = lite ? 5 : 10) {
    b.patch(
      edges.map(([y, a, end, h = 0.004, far = h]) => sample(n, (f) => point(sign * mix(a, end, f), y, mix(h, far, f)))),
      color,
      sign < 0
    )
  }
  function strip(x: number, y: number, w: number, h: number, color: number, lift: number, n = 2) {
    panel(
      [
        [y, x - w / 2, x + w / 2, lift],
        [y + h, x - w / 2, x + w / 2, lift],
      ],
      color,
      1,
      n
    )
  }
  function snap(x: number, y: number, lift: number, r: number, color: number) {
    const z = point(x, y, lift)[2]
    b.oval(x, y, z, r, r, 0.003, color, undefined, lite ? 6 : 9)
    if (!lite) b.oval(x, y, z + 0.002, 0.44 * r, 0.44 * r, 0.0015, shade(color, 0.54), undefined, 6)
  }
  function edge(path: XYZ[], r: number, color: number) {
    b.tube(path, r, color, lite ? 4 : 6, Math.max(3, (path.length - 1) * (lite ? 1 : 2)))
  }

  if (tank) {
    // Knit undershirt with a scooped neckline. The base of both straps is
    // continuous with the cloth below the arm openings.
    b.loft(
      rows.slice(11).map(([y, rx, rz, x, z]): Band => [y, rx * 0.983, rz * 0.975, x, z]),
      p.skin,
      count,
      exponent
    )
    for (const s of both) {
      const lower = rows
        .slice(0, 11)
        .flatMap(([y], i) =>
          sample(Math.ceil((rows[i + 1][0] - y) / (lite ? 0.027 : 0.015)), (f) => mix(y, rows[i + 1][0], f)).slice(
            0,
            -1
          )
        )
      const cut: Seam[] = [
        ...lower.map((y): Seam => [y, 0, width(y)]),
        [0.85, 0, width(0.85)],
        [0.871, 0, 0.164],
        [0.879, 0.03, 0.157],
        [0.898, 0.048, 0.15],
        [0.94, 0.065, 0.139],
        [0.97, 0.072, 0.136],
        [0.989, 0.076, 0.13],
        [1.01, 0.075, 0.122],
        [1.019, 0.073, 0.113],
      ]
      // One patch from the chest over the shoulder and down the back.
      // Interpolate angle near the armpit to avoid a straight cut through skin.
      const shoulder = (back: boolean) =>
        cut.map(([y, inside, outside]) => {
          const rx = width(y)
          const from = Math.asin(((back ? inside * 0.81 : inside) / rx) ** (1 / exponent))
          const to = Math.asin((outside / rx) ** (1 / exponent))
          return sample(lite ? 8 : 14, (f) => {
            const x = s * rx * Math.sin(mix(from, to, f)) ** exponent
            // The strap clears the curved shoulder as the arm rises.
            const facing = 0.003 * clamp((y - 0.97) / 0.041, 0, 1)
            const z = section(rows, y, 2) * Math.cos(mix(from, to, f)) ** exponent + facing
            return [x, y, section(rows, y, 4) + (back ? -z : z)] as XYZ
          })
        })
      const front = shoulder(false),
        back = shoulder(true)
      const bridge = front[front.length - 1].map(([x, , z]): XYZ => [x, 1.04 - 0.16 * (Math.abs(x) - 0.073), z * 0.48])
      const straps = [...front, bridge, bridge.map(([x, y, z]): XYZ => [x, y, -z]), ...back.reverse()]
      b.patch(straps, p.coat, s < 0)
      for (const [x, ink, r] of [
        [0, 0x2a2a33, 0.0024],
        [0.006, 0x67636a, 0.0017],
      ]) {
        const piping = (outer: boolean) =>
          straps.slice(lower.length + 1, -lower.length - 1).map((row) => {
            const [a, y, z] = row[outer ? row.length - 1 : 0]
            const [ax, ay, az] = row[outer ? row.length - 2 : 1]
            const t = x / Math.max(0.001, Math.hypot(ax - a, ay - y, az - z))
            return [mix(a, ax, t), mix(y, ay, t), mix(z, az, t) + Math.sign(z) * 0.001] as XYZ
          })
        edge(piping(false), r, ink)
        edge(piping(true), r, ink)
      }
    }
  } else {
    b.loft(rows, p.coat, count, exponent)
    const hem = rows.slice(1, 4).map(([y, rx, rz, x, z]): Band => [y, rx + 0.003, rz + 0.003, x, z])
    b.loft(hem, m === 0 ? 0x143d36 : p.cuff, count, exponent)
  }

  if (m === 1) {
    // High tracksuit collar, twin stripes, narrow front zip and welt pockets.
    b.loft(
      [
        [0.972, 0.122, 0.11],
        [1.005, 0.111, 0.104],
        [1.038, 0.106, 0.1],
        [1.053, 0.099, 0.098],
      ],
      p.coat,
      count
    )
    b.loft(
      [
        [1.041, 0.107, 0.101],
        [1.05, 0.108, 0.101],
        [1.054, 0.103, 0.097],
      ],
      p.cuff,
      count
    )
    for (const s of both) {
      const pocket = sample(6, (f) => point(s * (0.087 + 0.053 * f), 0.595 + 0.133 * f, 0.002))
      edge(pocket, 0.0065, p.cuff)
      edge(
        pocket.map(([x, y, z]) => [x + s * 0.004, y, z + 0.003]),
        0.003,
        shade(p.coat, 1.2)
      )
    }
    const zipper = [...rows.slice(2, 15).map(([y]) => point(0, y, 0.003)), [0, 1.003, 0.104], [0, 1.042, 0.1]] as XYZ[]
    edge(zipper, 0.0055, p.cuff)
    edge(
      zipper.map(([x, y, z]) => [x, y, z + 0.004]),
      0.0016,
      0x839295
    )
    b.oval(0, 1.027, 0.109, 0.006, 0.015, 0.003, 0xb7bdba, undefined, 8)
    strip(-0.11, 0.876, 0.059, 0.02, 0x304656, 0.005)
    strip(-0.11, 0.881, 0.053, 0.006, 0x638dad, 0.007)
    strip(-0.11, 0.889, 0.053, 0.003, 0x9ab3bd, 0.007)
  } else if (!tank) {
    const shirt = [0x114435, 0, 0x262429, 0, 0x19161a, 0xe7e2db][m]
    const opening = [
      [
        [0.58, 0.116],
        [0.696, 0.104],
        [0.898, 0.092],
        [0.997, 0.082],
        [1.023, 0.072],
      ],
      [],
      [
        [0.58, 0.006],
        [0.798, 0.011],
        [0.898, 0.051],
        [1.01, 0.087],
      ],
      [],
      [
        [0.58, 0.008],
        [0.79, 0.02],
        [0.926, 0.041],
        [1.02, 0.079],
      ],
      [
        [0.58, 0.122],
        [0.755, 0.128],
        [0.9, 0.113],
        [1.021, 0.075],
      ],
    ][m]
    const gap = (y: number) => section(opening, y, 1)
    const front = rows.slice(3, 18)
    panel(
      front.map(([y]) => [y, -gap(y), gap(y), 0.0045]),
      shirt,
      1,
      lite ? 10 : 16
    )
    for (const s of both) {
      const lap: Seam[] = front.map(([y]) => [y, gap(y), width(y) * 0.955, 0.018, -0.003])
      panel(lap, p.coat, s)
      const stitching = front.map(([y]) => point(s * gap(y), y, 0.0175))
      edge(stitching, 0.0055, p.cuff)
      edge(
        stitching.map(([x, y, z]) => [x + 0.001 * s, y, z + 0.004]),
        0.0018,
        m === 2 ? 0x655247 : 0xafa293
      )
      const pocket = sample(6, (f) => point(s * (gap(0.616 + 0.111 * f) + 0.025 + 0.021 * f), 0.616 + 0.111 * f, 0.016))
      edge(pocket, 0.0056, p.cuff)
      if (!lite)
        edge(
          pocket.map(([x, y, z]) => [x + s * 0.002, y, z + 0.004]),
          0.0013,
          shade(p.coat, 1.34)
        )
    }
    if (m === 0) {
      b.loft(
        [
          [0.977, 0.104, 0.104],
          [1.012, 0.094, 0.094],
          [1.031, 0.085, 0.081],
          [1.044, 0.076, 0.073],
        ],
        0x12392d,
        count
      )
      b.loft(
        [
          [1.038, 0.081, 0.078],
          [1.044, 0.079, 0.077],
          [1.046, 0.078, 0.075],
        ],
        0x165542,
        count
      )
      // Green knitted pullover with ivory jacquard and linked black diamonds.
      const ink = 0x1a211f,
        flax = 0xe7d8b8
      panel(
        [
          [0.718, -0.098, 0.098, 0.007],
          [0.752, -0.097, 0.097, 0.007],
          [0.797, -0.095, 0.095, 0.007],
          [0.831, -0.094, 0.094, 0.007],
        ],
        flax,
        1,
        16
      )
      for (const x of [-0.066, 0, 0.066]) {
        for (const scale of [1, 0.63, 0.24]) {
          const w = 0.032 * scale,
            h = 0.054 * scale,
            y = 0.774
          for (const s of both)
            edge(
              [point(x + s * w, y, 0.009), point(x + s * w * 0.5, y + h * 0.5, 0.009), point(x, y + h, 0.009)],
              0.003,
              ink
            )
          for (const s of both)
            edge(
              [point(x + s * w, y, 0.009), point(x + s * w * 0.5, y - h * 0.5, 0.009), point(x, y - h, 0.009)],
              0.003,
              ink
            )
        }
      }
      for (const y of [0.619, 0.676, 0.691, 0.84, 0.859, 0.901, 0.923, 0.945, 0.967]) {
        const span = gap(y) * 0.94
        strip(0, y, span * 2, 0.014, ink, 0.006, 10)
        for (let i = -4; i <= 4; i++) strip(i * span * 0.219, y + 0.003, 0.01, 0.008, flax, 0.008, 1)
      }
      strip(0, 0.944, 0.056, 0.046, 0x286686, 0.012)
      strip(0, 0.976, 0.06, 0.008, 0xe6efe8, 0.014)
      snap(0, 0.918, 0.012, 0.006, 0xbfbaa6)
      for (const s of both) {
        panel(
          [
            [0.929, 0.032, 0.034, 0.018],
            [0.974, 0.012, 0.084, 0.019],
            [1.012, 0.042, 0.08, 0.011],
          ],
          0x143c34,
          s
        )
        // The entire fleece facing rolls outwards over the shoulder. Tiny
        // irregularities in its pile catch the rim light along the collar.
        const fleece: Seam[] = [
          [0.763, 0.093, 0.1, 0.018, 0.019],
          [0.819, 0.09, 0.11, 0.024, 0.021],
          [0.889, 0.083, 0.119, 0.026, 0.026],
          [0.945, 0.08, 0.134, 0.029, 0.029],
          [0.982, 0.075, 0.149, 0.033, 0.036],
          [1.011, 0.073, 0.154, 0.034, 0.052],
        ]
        const path = fleece.map(([y, inside, outside, near, far]) => [
          point(s * inside, y, near),
          point(s * outside, y, far),
        ])
        path.push(
          [
            [s * 0.071, 1.039, 0.078],
            [s * 0.217, 1.004, 0.075],
          ],
          [
            [s * 0.069, 1.047, 0.018],
            [s * 0.247, 1.012, 0.017],
          ],
          [
            [s * 0.074, 1.046, -0.034],
            [s * 0.245, 1.008, -0.025],
          ],
          [
            [s * 0.087, 1.014, -0.074],
            [s * 0.213, 0.963, -0.093],
          ]
        )
        // Use the rolled edge itself as the lining boundary so that even
        // the small displacements of the fleece meet the underside.
        const lining: XYZ[][] = []
        b.surface(
          lite ? 7 : 13,
          lite ? 13 : 29,
          (u, v) => {
            const f = v * (path.length - 1)
            const j = Math.min(path.length - 2, Math.floor(f))
            const along = (i: number) =>
              mix(mix(path[j][0][i], path[j][1][i], u), mix(path[j + 1][0][i], path[j + 1][1][i], u), f - j)
            const fuzz = Math.sin(139 * u + 52 * v) * Math.sin(91 * v + 21 * u)
            const roll = 0.014 * Math.sin(pi * u) ** 0.52 + 0.002 * fuzz
            const angle = pi * clamp((v - 0.43) / 0.66, 0, 1)
            const x = along(0) + s * 0.002 * fuzz
            const y = along(1) + Math.sin(angle) * roll
            const z = along(2) + Math.cos(angle) * roll
            if (u === 1) {
              const bend = clamp((f - 3) / 3, 0, 1)
              lining.push([
                [x, y, z],
                [x + 0.003 * s, y - 0.007 * bend, z * 0.94],
                [x - 0.016 * s, y - 0.03 * bend, z * 0.61],
              ])
            }
            return [x, y, z, shade(p.trim, 0.82 + 0.12 * fuzz + 0.12 * Math.sin(pi * u))]
          },
          false,
          s < 0
        )
        b.patch(lining, shade(p.trim, 0.81), s < 0)
        snap(s * 0.147, 0.92, 0.014, 0.008, 0xbac2bd)
      }
    } else if (m === 2) {
      b.loft(
        [
          [0.977, 0.111, 0.105],
          [1.012, 0.094, 0.094],
          [1.037, 0.088, 0.09],
          [1.044, 0.086, 0.084],
        ],
        0x211e20,
        count
      )
      b.loft(
        [
          [1.011, 0.095, 0.095],
          [1.017, 0.093, 0.092],
          [1.022, 0.092, 0.093],
        ],
        0x36333a,
        count
      )
      snap(0, 1.032, 0.021, 0.0055, 0xb39f7e)
      for (const s of both) {
        panel(
          [
            [0.832, 0.002, 0.006, 0.008],
            [0.894, 0.003, 0.03, 0.008],
            [0.925, 0.038, 0.058, 0.008],
            [0.958, 0.061, 0.064, 0.008],
          ],
          0x929f9f,
          s
        )
        edge([point(0, 0.806, 0.013), point(0.038 * s, 0.903, 0.014), point(0.073 * s, 0.972, 0.012)], 0.009, 0x15161a)
        panel(
          [
            [0.754, 0.009, 0.012, 0.025],
            [0.84, 0.041, 0.096, 0.03],
            [0.911, 0.071, 0.165, 0.029, 0.012],
            [0.933, 0.079, 0.138, 0.027, 0.02],
          ],
          0x443938,
          s
        )
        panel(
          [
            [0.901, 0.164, 0.17, 0.025],
            [0.969, 0.09, 0.143, 0.037, 0.023],
            [1.017, 0.072, 0.097, 0.016],
          ],
          0x3b3230,
          s
        )
        edge(
          [point(s * 0.016, 0.764, 0.026), point(s * 0.098, 0.845, 0.026), point(s * 0.164, 0.911, 0.015)],
          0.0024,
          0x211b1b
        )
        edge(
          [point(s * 0.163, 0.909, 0.025), point(s * 0.11, 0.953, 0.038), point(s * 0.082, 1.009, 0.021)],
          0.003,
          p.cuff
        )
      }
      for (const y of [0.633, 0.708, 0.782]) snap(0.013, y, 0.02, 0.008, 0x736151)
    } else if (m === 4) {
      b.loft(
        [
          [0.977, 0.104, 0.101],
          [1.007, 0.095, 0.094],
          [1.03, 0.095, 0.087],
          [1.042, 0.089, 0.079],
        ],
        0x211c1c,
        count
      )
      // Black polo shirt under the bomber, with a folded knitted collar.
      panel(
        [
          [0.921, -0.031, 0.031, 0.011],
          [0.979, -0.058, 0.058, 0.021],
          [1.017, -0.068, 0.068, 0.025],
          [1.041, -0.06, 0.06, 0.021],
        ],
        0x262022
      )
      edge(
        [
          [0, 0.917, 0.131],
          [0, 0.961, 0.138],
          [0, 1.005, 0.124],
          [0, 1.039, 0.091],
        ],
        0.003,
        0x443938
      )
      snap(0, 0.965, 0.026, 0.0044, 0x8e7c68)
      for (const s of both) {
        panel(
          [
            [0.95, 0.009, 0.012, 0.014],
            [0.979, 0.013, 0.047, 0.021],
            [1.012, 0.044, 0.077, 0.022],
            [1.032, 0.053, 0.074, 0.02],
          ],
          0x171317,
          s
        )
        edge(
          [
            point(0.05 * s, 0.943, 0.017),
            point(0.066 * s, 0.983, 0.018),
            [0.082 * s, 1.015, 0.066],
            [0.068 * s, 1.036, -0.018],
          ],
          0.009,
          p.cuff
        )
        edge(
          [
            point(0.172 * s, 0.834, 0.012),
            point(0.173 * s, 0.909, 0.014),
            point(0.177 * s, 0.937, 0.013),
            point(0.167 * s, 0.978, 0.012),
            point(0.142 * s, 1.002, 0.014),
          ],
          0.0022,
          0x554844
        )
      }
      b.oval(0, 0.598, 0.152, 0.006, 0.017, 0.003, 0xb6aba3, [0, 0, -0.17], 8)
      for (const y of [0.871, 0.909, 0.948]) snap(0, y, 0.007, 0.0045, 0x65564b)
    } else {
      // Woven check with lighter intersections and a slightly bowed placket.
      for (let i = -4; i <= 4; i++)
        for (let j = 0; j < 14; j++) {
          const y = 0.585 + j * 0.029,
            x = i * 0.028,
            w = Math.min(0.028, gap(y) - Math.abs(x) + 0.013)
          if (w <= 0) continue
          const color = i % 2 ? (j % 2 ? 0x232e48 : 0x737882) : j % 2 ? 0x98969b : 0xe9e5e0
          const breaks = [y, ...rows.map((row) => row[0]).filter((h) => h > y && h < y + 0.029), y + 0.029]
          panel(
            breaks.map((h) => [h, x - w / 2, x + w / 2, 0.009]),
            color,
            1,
            2
          )
        }
      // Open shirt. Match the narrowing upper edge to the base of the
      // neck, with curved clavicles and a darker hollow between them.
      const chest: Band[] = [
        [0.867, 0.001, 0.012],
        [0.917, 0.026, 0.016],
        [0.96, 0.052, 0.019],
        [0.989, 0.065, 0.016],
        [1.009, 0.068, 0.016],
        [1.023, 0.067, 0.011],
        [1.032, 0.063, 0.006],
        [1.04, 0.054, -0.003],
        [1.048, 0.036, -0.022],
      ]
      b.surface(
        lite ? 15 : 27,
        23,
        (u, v) => {
          const y = 0.867 + v * 0.181,
            w = section(chest, y, 1),
            x = (u * 2 - 1) * w
          const base = point(x, Math.min(1.032, y), section(chest, y, 2))
          const hollow = Math.exp(-((x / 0.018) ** 2) - ((y - 1.009) / 0.026) ** 2)
          const bone = Math.exp(-(((y - 0.995 - 0.46 * Math.abs(x)) / 0.009) ** 2))
          const upper = clamp((y - 0.995) / 0.046, 0, 1)
          const z = base[2] - 0.005 * hollow + 0.003 * bone - upper * 0.009 * (x / w) ** 2
          return [x, y, z, shade(p.skin, 0.945 - 0.12 * hollow + 0.038 * bone - upper * 0.27)]
        },
        false
      )
      for (const y of [0.627, 0.716, 0.808, 0.871]) snap(0, y, 0.011, 0.006, 0x262b3a)
      for (const s of both) {
        panel(
          [
            [0.865, 0.002, 0.006, 0.018],
            [0.917, 0.024, 0.076, 0.022, 0.017],
            [0.943, 0.036, 0.099, 0.026, 0.018],
            [0.977, 0.053, 0.091, 0.024, 0.021],
            [0.996, 0.06, 0.082, 0.021],
            [1.01, 0.064, 0.076, 0.02],
            [1.024, 0.061, 0.072, 0.019],
            [1.035, 0.058, 0.067, 0.015],
          ],
          0x33394d,
          s
        )
        // The wing folds over the melange shirt, from the throat to
        // the lapel. Keep the checks attached across the rolled edge.
        const wing: Seam[] = [
          [0.928, 0.033, 0.035, 0.031, 0.031],
          [0.96, 0.038, 0.06, 0.032, 0.027],
          [0.988, 0.043, 0.081, 0.033, 0.034],
          [1.011, 0.048, 0.08, 0.035, 0.034],
          [1.025, 0.052, 0.075, 0.028, 0.032],
          [1.037, 0.055, 0.068, 0.017, 0.022],
        ]
        for (let j = 0; j < wing.length - 1; j++) {
          const a = wing[j],
            b = wing[j + 1]
          for (let i = 0; i < 3; i++) {
            panel(
              [a, b].map(([y, x, X, h = 0, H = 0]) => [
                y,
                mix(x, X, i / 3),
                mix(x, X, (i + 1) / 3),
                mix(h, H, i / 3),
                mix(h, H, (i + 1) / 3),
              ]),
              i === 1 ? (j % 2 ? 0x33394d : 0x727c87) : j % 2 ? 0x919599 : 0xe7e2db,
              s,
              2
            )
          }
        }
        edge(
          wing.map(([y, x, , h]) => point(s * x, y, h)),
          0.0016,
          0x35384a
        )
        const hood: XYZ[] = [
          [s * 0.128, 0.918, 0.123],
          [s * 0.143, 0.978, 0.101],
          [s * 0.134, 1.009, 0.052],
          [s * 0.134, 1.034, -0.01],
          [s * 0.109, 1.026, -0.074],
          [s * 0.063, 0.982, -0.115],
        ]
        b.tube(hood, [0.003, 0.02, 0.027, 0.029, 0.031, 0.027], p.trim, lite ? 7 : 11, 13)
      }
    }
  }
  const mesh = b.mesh('Jacket')
  mesh.userData.bare = tank
  // Shallow folds fan out under the armpits and gather at the waistband.
  // Move panels, trims and all stitching together without changing the chest
  // outline at table height. Shade the creases and the hollow under the chin.
  const { position, color } = mesh.geometry.attributes
  for (let i = 0; i < position.count; i++) {
    const x = position.getX(i),
      y = position.getY(i),
      z = position.getZ(i)
    const side = clamp(Math.abs(x) / p.shoulder, 0, 1)
    const weight = clamp((y - 0.565) / 0.04, 0, 1) * clamp(((tank ? 0.85 : 1) - y) / 0.14, 0, 1)
    const phase = tank ? 95 * y + 1.6 * Math.sin(x * 18 + 12 * y) : 73 * x + 7 * Math.sin(13 * y + 3 * x)
    const fine = tank ? 0.1 : 0.65 * side * Math.cos(21 * y + 7 * x)
    const fold = weight * (tank ? 0.86 : 0.33 + 0.7 * side) * (0.5 + 0.5 * Math.cos(phase + fine))
    const chin = clamp((y - 0.88) / 0.13, 0, 1) * clamp(1.1 - side * 1.65, 0, 1)
    const crease = 1 - 0.31 * fold - 0.21 * chin - (tank ? 0.015 : 0.15 * weight) * side ** 3
    color.setXYZ(i, color.getX(i) * crease, color.getY(i) * crease, color.getZ(i) * crease)
    const drape = 0.013 * weight * Math.sin(x * 14 + y * 7)
    position.setXYZ(i, x, y + drape, z * (1 - (tank ? 0.051 : 0.064) * fold))
  }
  mesh.geometry.computeVertexNormals()
  if (leather) {
    mesh.material.shininess = 28
    mesh.material.specular.setHex(m === 4 ? 0x685e56 : 0x483a35)
  }
  return mesh
}

// A soft, articulated sleeve is one unit long along local +Y. The rounded
// head of the sleeve nests inside the armhole, even during a sideways reach.
export function sleeveMesh(m: number, p: Outfit, side: number, upper: boolean, lite: boolean) {
  const b = new Shape(lite)
  const bare = m === 3,
    leather = m === 2 || m === 4
  const bomber = m === 7
  const factor = bomber ? 0.754 : bare ? 0.86 : m === 0 || m === 4 ? 1.01 : 0.965
  // The exposed forearm and the heel of each palm share a contour.
  const n = bare ? (lite ? 20 : 40) : lite ? 14 : 24
  const rings: [number, number][] = upper
    ? [
        [-0.244, 0.011],
        [-0.227, 0.031],
        [-0.203, 0.047],
        [-0.158, 0.062],
        [-0.105, 0.074],
        [-0.06, 0.081],
        [0.052, 0.086],
        [0.19, 0.084],
        [0.31, 0.079],
        [0.4, 0.074],
        [0.435, 0.072],
        [0.483, 0.071],
        [0.593, 0.066],
        [0.716, 0.057],
        [0.775, 0.058],
        [0.84, 0.054],
        [0.909, 0.055],
        [0.955, 0.053],
        [1, 0.052],
      ]
    : [
        [0, 0.052],
        [0.045, 0.053],
        [0.092, 0.054],
        [0.124, 0.056],
        [0.225, 0.057],
        [0.297, 0.055],
        [0.361, 0.054],
        [0.41, 0.053],
        [0.54, 0.051],
        [0.624, 0.049],
        [0.693, 0.048],
        [0.74, 0.047],
        [0.788, 0.046],
        [0.833, 0.044],
        [0.881, 0.0385],
        [0.933, 0.034],
        [0.989, 0.032],
        [1.022, 0.025],
      ]
  // Milltina_Costume_Black, in mm: distance from the midline in the
  // T-pose, vertical and depth radii. Blend the source garment's abrupt
  // join at 250 mm into a single continuous sleeve below the deltoid.
  const mio = bomber ? [
    [130, 58, 64], [150, 60, 67.5], [162, 62.5, 67], [180, 65, 66],
    [200, 66.5, 66], [240, 50.5, 55], [260, 44, 47], [280, 41, 44.5], [300, 41, 44.5],
    [350, 39.5, 41.5], [395, 38.5, 41.5], [416, 38, 42.5], [440, 40.5, 44.5],
    [470, 42, 47], [520, 41, 45.5], [550, 37.5, 41], [580, 33, 37],
    [600, 30, 34], [630, 26, 31], [645, 25.5, 31.5],
  ] : undefined
  const bands = rings.map(([y, r]): Band => {
    if (mio) {
      // Map the two bones independently, preserving the rounded cap
      // and the shared elbow ring. Gather the bomber above its knit cuff.
      const x = upper ? 162 + 254 * y : 416 + 248 * y
      const fit = MathUtils.smoothstep(x, 100, 130) * MathUtils.smoothstep(Math.abs(x - 416), 0, 26)
      const t = upper ? (x - 293) / 68 : (x - 599) / 42
      const ease = (upper ? 4 : 18) * Math.exp(-t * t)
      const radius = (axis: number) => mix(r * factor, (section(mio, x, axis) + ease) * 0.001, fit)
      // Take in both axes of the biceps. Leave room at the deltoid
      // and release the fabric gradually from the elbow to the cuff.
      const cap = upper ? 1 - MathUtils.smoothstep(y, 0.12, 0.43) : 0
      const cut = upper
        ? 0.8 - 0.035 * (1 - cap) * (1 - MathUtils.smoothstep(y, 0.58, 0.94))
        : 0.8 + 0.2 * MathUtils.smoothstep(y, 0.1, 0.69)
      const width = radius(1) * (cut + 0.01 * cap)
      const depth = radius(2) * (cut + 0.07 * cap)
      return [y, width, upper ? depth : mix(depth, width, MathUtils.smoothstep(y, 0.54, 0.844))]
    }
    if (bare) {
      // Round the deltoid and taper the biceps into the inner elbow.
      const bulge = Math.exp(-(((y - (upper ? 0.482 : 0.289)) / (upper ? 0.19 : 0.18)) ** 2))
      const radius = r * factor + 0.003 * bulge
      return [y, radius, radius * (upper ? 1.03 : 0.98) + 0.004 * bulge, 0, (upper ? -0.006 : -0.002) * bulge]
    }
    return [y, r * factor, r * factor * (upper ? 1.02 : 0.97)]
  })
  const joint = upper ? bands.length - 1 : 0
  const elbow = 0.052 * factor * (bomber ? 0.8 : 1)
  bands[joint] = [upper ? 1 : 0, elbow, elbow]
  const cuff = 14
  if (!upper) {
    // Roll the facing into the opening. The last, recessed ring sits
    // inside the wrist. No disks or overlapping cuffs across the hand.
    if (bare) {
      // The wrist narrows continuously from the extensor belly. The
      // forearm solver rotates and flattens the final oval with the palm.
      bands.splice(
        7,
        11,
        [0.41, 0.046, 0.047],
        [0.54, 0.041, 0.04],
        [0.624, 0.038, 0.037],
        [0.693, 0.0358, 0.0358],
        [0.74, 0.0345, 0.0345],
        [0.788, 0.0332, 0.0332],
        [0.833, 0.032, 0.032],
        [0.866, 0.031, 0.031],
        [0.89, 0.0304, 0.0304],
        [0.91, 0.03, 0.03]
      )
    } else {
      bands.splice(
        cuff,
        4,
        [0.844, 0.041, 0.04],
        [0.85, 0.043, 0.042],
        [0.863, 0.044, 0.043],
        [0.87, 0.044, 0.043],
        [0.88, 0.043, 0.042],
        [0.895, 0.042, 0.041],
        [0.942, 0.04, 0.038],
        [0.956, 0.039, 0.037],
        [0.964, 0.037, 0.035],
        [0.963, 0.034, 0.032],
        [0.955, 0.031, 0.029],
        [0.916, 0.023, 0.018]
      )
    }
  }
  b.loft(bands, bare ? p.skin : p.coat, n, 1, upper ? 'top' : 'bottom')
  const stripes: number[] = []
  if (m === 1) {
    for (const dz of [-0.012, 0.012]) {
      const tape = bands.slice(upper ? 2 : 0, upper ? undefined : cuff + 1).map(([y, rx, rz]) =>
        sample(3, (v): XYZ => {
          const z = dz + 0.012 * (v - 0.5)
          const x = rx * Math.sqrt(Math.max(0, 1 - (z / rz) ** 2))
          return [side * (x + 0.0016), y, z]
        })
      )
      if (upper) {
        // Reserve the first four rows for the span from collar to sleeve.
        stripes.push(b.vertexCount)
        const cap = tape[0]
        for (let k = 1; k <= 4; k++) tape.unshift(cap.map(([x, y, z]): XYZ => [x - side * k * 0.014, y - k * 0.012, z]))
      }
      b.patch(tape, p.trim, side > 0)
    }
  }
  if (!upper && !bare && !bomber && !lite) {
    for (let i = 0; i < 18; i++) {
      const a = (pi * i) / 9
      b.tube(
        [
          [0.042 * Math.sin(a), 0.895, 0.041 * Math.cos(a)],
          [0.04 * Math.sin(a), 0.942, 0.038 * Math.cos(a)],
          [0.039 * Math.sin(a), 0.956, 0.037 * Math.cos(a)],
        ],
        [0.0007, 0.001, 0.00055],
        shade(p.cuff, 0.82),
        4,
        2
      )
    }
  }
  const mesh = b.mesh(upper ? 'UpperArm' : 'Forearm')
  mesh.userData.bare = bare
  mesh.userData.sleeve = { n, rows: bands.length, stiff: leather, side }
  if (!upper && !bare) {
    const stripe = m === 0 ? 0x285742 : m === 5 ? p.trim : m === 1 ? shade(p.coat, 1.15) : p.cuff
    const dye = new Color()
    const colors = mesh.geometry.attributes.color
    for (let i = cuff; i < bands.length; i++) {
      const row = i - cuff
      const band = bomber ? row === 2 || row === 3 || row === 6 || row === 7 : row === 3 || row === 4
      dye.setHex(band ? (bomber ? p.trim : stripe) : p.cuff)
      const shade = row >= 10 ? 0.36 : row === 9 ? 0.63 : row === 0 ? 0.57 : row === 1 ? 0.84 : 1
      for (let j = 0; j < n; j++) colors.setXYZ(i * n + j, dye.r * shade, dye.g * shade, dye.b * shade)
    }
  }
  if (stripes.length) mesh.userData.stripes = stripes
  if (!bare) {
    // The folds are oblique, narrow on the inside of a bend. Displace
    // stitching and stripes with the underlying cloth so they stay attached.
    const { position, color } = mesh.geometry.attributes
    for (let i = 0; i < position.count; i++) {
      const x = position.getX(i),
        y = position.getY(i),
        z = position.getZ(i)
      const theta = Math.atan2(x * side, z)
      const cloth = Math.sin(pi * clamp(y / (upper ? 1 : 0.852), 0, 1)) * (upper ? 0.64 : 0.42)
      const phase = (upper ? 27 : 32) * y + 1.45 * Math.sin(theta) + Math.cos(3 * theta + 5 * y)
      const fold = cloth * (0.5 + 0.5 * Math.sin(phase))
      const gathers = bomber ? cloth * Math.cos(theta * 6 + 2.8 * y) : 0
      const r = 1 - (leather ? 0.138 : 0.1) * fold + 0.015 * cloth * Math.sin(theta * 4 + 7 * y) + 0.09 * gathers
      position.setXYZ(i, x * r, y + 0.024 * cloth * Math.cos(theta * 2 + 8 * y), z * r)
      const light = 1 - 0.37 * fold + 0.18 * Math.min(gathers, 0)
      color.setXYZ(i, color.getX(i) * light, color.getY(i) * light, color.getZ(i) * light)
    }
    mesh.geometry.computeVertexNormals()
    if (leather) {
      mesh.material.specular.setHex(m === 4 ? 0x685e56 : 0x483a35)
      mesh.material.shininess = 28
    }
  }
  return mesh
}

export function raisedWaist(p: Outfit, lite: boolean, m = -1) {
  const b = new Shape(lite)
  b.loft(
    [
      [0, 0.141, 0.095],
      [0.13, 0.148, 0.1],
      [0.48, 0.142, 0.094],
      [0.81, 0.139, 0.093],
      [1, 0.146, 0.1],
    ],
    p.pants,
    lite ? 12 : 20,
    0.88
  )
  b.loft(
    [
      [0.693, 0.143, 0.097],
      [0.73, 0.143, 0.097],
      [0.777, 0.143, 0.097],
    ],
    shade(p.pants, 0.63),
    lite ? 12 : 20,
    0.88
  )
  const mesh = b.mesh('Waist')
  if (m === 7) mesh.geometry.scale(0.88, 1, 0.89)
  return mesh
}

function footwear(b: Shape, m: number, x: number, n: number) {
  const white = m === 4,
    sport = white || m === 1,
    house = m === 3
  const leather = white ? 0xfff3d9 : sport ? 0x25353d : house ? 0x393136 : 0x302a2a
  const sole = white ? 0xe7d2ab : house ? 0x99805d : 0x171719
  b.loft(
    [
      [0.006, 0.061, 0.116, x, 0.419],
      [0.011, 0.068, 0.13, x, 0.418],
      [0.026, 0.069, 0.132, x, 0.417],
      [0.033, 0.067, 0.129, x, 0.415],
    ],
    sole,
    n,
    0.77
  )
  b.loft(
    [
      [0.027, 0.067, 0.128, x, 0.415],
      [0.038, 0.067, 0.128, x, 0.415],
      [0.054, 0.067, 0.127, x, 0.412],
      [0.073, 0.064, 0.107, x, 0.396],
      [0.093, 0.062, 0.083, x, 0.375],
      [0.119, 0.057, 0.058, x, 0.354],
      [0.135, 0.055, 0.055, x, 0.354],
    ],
    leather,
    n,
    0.85
  )
  if (sport) {
    b.loft(
      [
        [0.025, 0.069, 0.132, x, 0.417],
        [0.034, 0.069, 0.131, x, 0.416],
      ],
      white ? 0xfff5dd : 0xc3b995,
      n,
      0.77
    )
    for (let j = 0; j < 3; j++) {
      const dz = 0.015 * j
      b.tube(
        [
          [x + Math.sign(x) * 0.061, 0.078, 0.405 + dz],
          [x + Math.sign(x) * 0.067, 0.037, 0.382 + dz],
        ],
        0.0033,
        white ? 0x6a685f : 0xe0ded8,
        4,
        1
      )
    }
  }
  if (!house && !b.lite) {
    for (let i = 0; i < 4; i++) {
      const z = 0.412 + i * 0.017,
        y = 0.125 - i * 0.009
      b.tube(
        [
          [x - 0.036, y - 0.012, z],
          [x, y, z + 0.006],
          [x + 0.036, y - 0.012, z],
        ],
        0.0028,
        sport ? 0xeee5d3 : 0x665a50,
        4,
        4
      )
    }
  }
}

export function lower(m: number, p: Outfit, lite: boolean, restDepth = 0) {
  const b = new Shape(lite)
  const n = lite ? 12 : 18
  const slim = m === 7
  const kneeX = slim ? 0.073 : 0.137
  const hipX = slim ? 0.076 : 0.083
  // The train passenger sits farther back. Follow the offset of the
  // bomber jacket at the hips without displacing either foot.
  const back = slim && restDepth ? 0.046 : 0
  const hipZ = -0.033 - back
  b.loft(
    slim ? [
      // Milltina_Body, seated. Fit the 440 mm hip section to the bench
      // and taper into the existing bomber hem at the same belt height.
      [0.446, 0.112, 0.073, 0, -back],
      [0.452, 0.132, 0.085, 0, -back],
      [0.465, 0.144, 0.092, 0, -back],
      [0.483, 0.148, 0.095, 0, -back],
      [0.514, 0.146, 0.097, 0, -back],
      [0.565, 0.139, 0.089, 0, -back],
    ] : [
      [0.442, 0.131, 0.1],
      [0.461, 0.169, 0.126],
      [0.514, 0.173, 0.129],
      [0.58, 0.164, 0.109],
    ],
    p.pants,
    n,
    0.87
  )
  const belt = b.vertexCount
  // The body mesh collapses below the upper thigh. Recover the silhouette
  // from the matching leg in mesh 1, then blend back into the body above
  // 840 mm. Each row gives the four diagonal radii as deviations (%) from
  // an ellipse: front inside/outside, back inside/outside. The woven cloth
  // softens these contours, especially over the tibia and the kneecap.
  const diagonals = slim ? [
    [-1, -3, -5, -11], [-3, -4, -3, -5], [-4, -7, 0, -2],
    [-2, -9, 5, -6], [2, -13, 8, -3], [-4, -15, 3, 4],
    [-10, -6, -7, 6], [-9, -3, -6, 6], [4, -6, 0, 5],
    [6, -11, 3, 4], [4, -8, 4, 4], [1, -5, 4, 3], [6, -5, 8, -5],
  ] : []
  const legs: { side: number; rings: { start: number; count: number; row: number }[] }[] = []
  for (const s of both) {
    const knee = kneeX * s
    // One fabric surface passes over the kneecap from hip to ankle.
    // The first rows use the trouser profile, the last follow the thigh.
    const leg: Band[] = slim ? [
      [0.103, 0.038, 0.042, knee, 0.353],
      [0.122, 0.038, 0.043, knee, 0.353],
      [0.137, 0.042, 0.046, knee, 0.352],
      [0.150, 0.039, 0.044, knee, 0.351],
      // Sections at 240, 300, 400, 480, 540 and 580 mm. Keep a little
      // ease below the calf so the trouser cuff covers the shoe collar.
      [0.179, 0.035, 0.041, knee, 0.350],
      [0.230, 0.037, 0.045, 0.077 * s, 0.349],
      [0.307, 0.047, 0.054, 0.084 * s, 0.340],
      [0.367, 0.054, 0.056, 0.088 * s, 0.338],
      [0.413, 0.051, 0.054, 0.086 * s, 0.341],
      [0.448, 0.047, 0.055, 0.081 * s, 0.345],
    ] : [
      [0.103, 0.058, 0.06, knee, 0.353],
      [0.122, 0.062, 0.069, knee, 0.353],
      [0.137, 0.067, 0.066, knee, 0.352],
      [0.15, 0.06, 0.062, knee, 0.351],
      [0.179, 0.065, 0.067, knee, 0.35],
      [0.23, 0.063, 0.065, knee, 0.35],
      [0.307, 0.069, 0.072, knee, 0.347],
      [0.367, 0.068, 0.073, knee, 0.348],
      [0.427, 0.065, 0.071, knee, 0.359],
      [0.455, 0.073, 0.079, knee, 0.352],
    ]
    // At the knee the depth axis turns up over the thigh. Retain the
    // distinct width and depth of each section through the bend.
    const thigh = slim ? [
      [0.482, 0.342, kneeX, 0.048, 0.25, 0.056],
      [0.497, 0.317 - back * 0.07, 0.073, 0.049, 0.52, 0.056],
      [0.513, 0.275 - back * 0.18, 0.076, 0.050, 0.87, 0.060],
      [0.527, 0.214 - back * 0.34, 0.079, 0.057, 1.31, 0.068],
      [0.532, 0.153 - back * 0.50, 0.080, 0.064, 1.53, 0.073],
      [0.528, 0.068 - back * 0.73, 0.078, 0.068, 1.60, 0.071],
      [0.519, hipZ, hipX, 0.068, 1.66, 0.064],
      // Keep the open edge inside the waistband even during a half-rise.
      [0.510, hipZ - 0.014, hipX, 0.036, 1.74, 0.036],
    ] : [
      [0.482, 0.342, kneeX, 0.075, 0.25],
      [0.497, 0.317, 0.135, 0.079, 0.52],
      [0.513, 0.275, 0.132, 0.081, 0.87],
      [0.527, 0.214, 0.12, 0.086, 1.31],
      [0.532, 0.153, 0.11, 0.088, 1.53],
      [0.528, 0.068, 0.094, 0.091, 1.6],
      [0.519, hipZ, hipX, 0.09, 1.66],
    ]
    const tape = slim ? trouserSeam(n, s) : undefined
    const count = tape?.length ?? n
    const rings = Array.from({ length: leg.length + thigh.length }, (_, row) => ({
      start: b.vertexCount + row * count,
      count,
      row,
    }))
    legs.push({ side: s, rings })
    b.surface(count, leg.length + thigh.length, (u, v) => {
      const thread = tape?.[Math.round(u * count)]
      const i = Math.round(v * (leg.length + thigh.length - 1)),
        t = thread?.angle ?? 2 * pi * u
      const sn = Math.sin(t),
        cs = Math.cos(t)
      const stripe = thread?.stripe && i > 1 && i < 16 ? 0x716478 : p.pants
      const section = diagonals[i - 4]
      const quadrant = (cs < 0 ? 2 : 0) + (sn * s > 0 ? 1 : 0)
      const drape = section ? 1 + 0.006 * section[quadrant] * (2 * sn * cs) ** 2 : 1
      if (i < leg.length) {
        const [y, rx, rz, x, z] = leg[i]
        return [x! + sn * rx * drape, y, z! + cs * rz * drape, stripe]
      }
      const [y, z, x, rx, bend, rz = rx] = thigh[i - leg.length]
      const inner = cs < 0 ? 1 + 0.51 * cs * Math.sin(2 * bend) : 1
      const depth = cs * rz * inner * drape
      return [s * x + sn * rx * drape, y + depth * Math.sin(bend), z + depth * Math.cos(bend), stripe]
    })
    if (slim) {
      mioShoes(b, knee, n)
      continue
    }
    b.loft(
      [
        [0.107, 0.061, 0.065, knee, 0.352],
        [0.12, 0.064, 0.071, knee, 0.353],
      ],
      shade(p.pants, 0.79),
      n
    )
    if (m === 1 || m === 4) {
      const stripe = m === 4 ? 0x35312e : p.trim
      for (const j of [-1, 0, 1]) {
        const offset = j * 0.013
        const stripePath = leg
          .slice(1, 10)
          .map(([y, r, rz, x, z]): XYZ => [x! + s * r * Math.sqrt(1 - (offset / rz) ** 2), y, z! + offset])
        stripePath.push([0.212 * s, 0.496 + offset * 0.57, 0.355 + offset * 0.78])
        stripePath.push(
          [0.211 * s, 0.513 + offset, 0.312],
          [0.203 * s, 0.531 + offset, 0.193],
          [0.184 * s, 0.53 + offset, 0.067]
        )
        // The braid follows the same bend as the trouser panel below it.
        const steps = stripePath.length + 2
        const rows = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10.5, 11, 13, 15]
        for (let k = 0; k <= steps; k++) {
          const t = (k / steps) * (rows.length - 1)
          const i = Math.floor(t)
          const row = mix(rows[i], rows[i + 1] ?? rows[i], t - i)
          rings.push({ start: b.vertexCount + k * 4, row, count: 4 })
        }
        b.tube(stripePath, 0.0043, stripe, 4, steps)
        rings.push(
          { start: b.vertexCount - 2, row: rows[0], count: 1 },
          { start: b.vertexCount - 1, row: rows[rows.length - 1], count: 1 }
        )
      }
    }
    footwear(b, m, knee, n)
  }
  const mesh = b.mesh('Legs')
  const { position, normal } = mesh.geometry.attributes
  const rest = position.array.slice()
  const normals = normal.array.slice()
  for (const a of [position, normal]) if ('setUsage' in a) a.setUsage(DynamicDrawUsage)
  mesh.geometry.computeBoundingSphere()
  mesh.geometry.boundingSphere!.radius += 0.27

  // Solve the two rigid links from the planted ankle to the moving hip.
  // Using the seated knee as the pole keeps each leg in its own plane as
  // the passenger shifts weight sideways to hand over the bottle.
  const solve = legs.map(({ side, rings }) => {
    const ankle = new Vector3(side * kneeX, 0.103, 0.353)
    const knee = new Vector3(side * kneeX, 0.482, 0.342)
    const hip = new Vector3(side * hipX, 0.519, hipZ)
    const calf = knee.distanceTo(ankle)
    const thigh = hip.distanceTo(knee)
    const shinAxis = knee.clone().sub(ankle).normalize()
    const thighAxis = hip.clone().sub(knee).normalize()
    const axis = new Vector3(), joint = new Vector3(), v = new Vector3()
    const shinTurn = new Quaternion(), thighTurn = new Quaternion(), turn = new Quaternion()
    return (move: Vector3) => {
      axis.copy(hip).add(move).sub(ankle)
      const length = axis.length()
      axis.divideScalar(length)
      const along = (length * length + calf * calf - thigh * thigh) / (2 * length)
      const radius = Math.sqrt(Math.max(0, calf * calf - along * along))
      joint.copy(shinAxis).addScaledVector(axis, -shinAxis.dot(axis)).setLength(radius)
      joint.addScaledVector(axis, along).add(ankle)
      shinTurn.setFromUnitVectors(shinAxis, v.copy(joint).sub(ankle).normalize())
      thighTurn.setFromUnitVectors(thighAxis, v.copy(hip).add(move).sub(joint).normalize())
      // Rotate each complete cross-section. Linear skin weights at the
      // knee would pinch the fabric as the leg straightens.
      for (const { start, row, count } of rings) {
        const w = MathUtils.smoothstep(row, 7, 14)
        turn.slerpQuaternions(shinTurn, thighTurn, w)
        const cuff = MathUtils.smoothstep(row, 1, 5)
        for (let i = start; i < start + count; i++) {
          v.fromArray(rest, i * 3).sub(knee).applyQuaternion(turn).add(joint)
          if (cuff < 1) v.lerp(axis.fromArray(rest, i * 3), 1 - cuff)
          position.setXYZ(i, v.x, v.y, v.z)
          v.fromArray(normals, i * 3).applyQuaternion(turn)
          normal.setXYZ(i, v.x, v.y, v.z)
        }
      }
    }
  })
  const previous = new Vector3(), move = new Vector3()
  const vertical = new Vector3(0, 1, 0)
  function rise(offset: Vector3, yaw = 0) {
    // At a diagonal seat, keep the shoes square to the bench. Following
    // the chest would wedge one knee against the seat and the other
    // against the underside of the table.
    const turn = yaw - Math.round(yaw / pi) * pi
    mesh.rotation.y = -turn
    move.copy(offset).applyAxisAngle(vertical, turn)
    if (previous.equals(move)) return
    previous.copy(move)
    if (move.lengthSq()) {
      for (let i = 0; i < belt; i++) {
        position.setXYZ(i, rest[i * 3] + move.x, rest[i * 3 + 1] + move.y, rest[i * 3 + 2] + move.z)
      }
      for (const bend of solve) bend(move)
    } else {
      position.array.set(rest)
      normal.array.set(normals)
    }
    position.needsUpdate = normal.needsUpdate = true
  }
  return { mesh, rise }
}
