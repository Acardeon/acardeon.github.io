import { BufferGeometry, Color, Float32BufferAttribute, MathUtils, ShapeUtils, Vector2, Vector3 } from 'three'
import { FOOD_PORTIONS } from '../../../../shared/food.js'

const count = FOOD_PORTIONS.herring
const smooth = MathUtils.smoothstep
export const sliceDepth = 0.034

// Measure the entire fish along one spine. Every serving samples the same
// surface and its derivatives at the cut, including the base of the tail.
export function section(u: number) {
  const fin = Math.max(0, u - 1) * 4
  const body = Math.min(1, u)
  const width = 0.045 + 0.0065 * smooth(body, 0, 0.27) - 0.038 * smooth(u, 0.36, 1.05) + 0.028 * smooth(fin, 0.06, 1)
  const height = 0.029 - 0.013 * smooth(u, 0.6, 1.06) - 0.014 * smooth(fin, 0, 0.49)
  // Follow the well of the plate, curling back up at the rim.
  const center = height - 0.029 + 0.015 * smooth(fin, 0.14, 0.9)
  return { width, height, center, fin }
}

function surface(u: number, x: number, y: number) {
  const { width, height, center, fin } = section(u)
  const fork = fin * fin * (0.025 * (1 - Math.sqrt(x * x + 0.016)) + 0.007 * x ** 12)
  return new Vector3(x * width, center + y * height, u * count * sliceDepth - fork)
}

const back = new Color(0x244562),
  silver = new Color(0x9eb7c5),
  pearl = new Color(0xf4e4c6)
const tailBlue = new Color(0x365877),
  ray = new Color(0x9cb6bd),
  meat = new Color(0xe4aa88)

function skin(u: number, x: number, y: number) {
  const c = back
    .clone()
    .lerp(silver, smooth(x, -0.93, 0.04))
    .lerp(pearl, smooth(x, -0.12, 0.95))
  const sheen = Math.cos(47 * u + 2.8 * x) * Math.sin(17 * x + 2 * y)
  c.multiplyScalar(1 + 0.06 * sheen + 0.07 * Math.cos(20 * x))
  const ribs = 0.24 + 0.21 * Math.cos(23 * x)
  return c.lerp(tailBlue.clone().lerp(ray, ribs), smooth(u, 0.95, 1.1))
}

export function herringSurface(index: number, outline: number[][], arc: number, lite: boolean) {
  const tail = index === count - 1
  const end = tail ? 1.25 : (index + 1) / count
  const cuts = lite ? 2 : 4
  const rows = Array.from({ length: cuts + 1 }, (_, j) => (index + j / cuts) / count)
  if (tail) {
    const rays = lite ? 7 : 12
    for (let j = 1; j <= rays; j++) rows.push(1 + j / (4 * rays))
  }
  const pos: number[] = [],
    normals: number[] = [],
    colors: number[] = [],
    faces: number[] = []
  function add(p: Vector3, n: Vector3, c: Color) {
    pos.push(p.x, p.y, p.z - (index + 0.5) * sliceDepth)
    normals.push(n.x, n.y, n.z)
    colors.push(c.r, c.g, c.b)
  }
  const eps = 0.0001
  for (const u of rows) {
    for (let i = 0; i < outline.length; i++) {
      const [rawX, y] = outline[i]
      const isSkin = i <= arc
      const x = isSkin ? rawX : MathUtils.lerp(rawX, outline[0][0], smooth(u, 1, 1.25))
      const along = surface(u + eps, x, y).sub(surface(u - eps, x, y))
      const around = surface(u, x - eps * y, y + eps * x).sub(surface(u, x + eps * y, y - eps * x))
      add(
        surface(u, x, y),
        isSkin ? around.cross(along).normalize() : new Vector3(-1, 0, 0),
        isSkin ? skin(u, x, y) : meat
      )
      if (u === rows[0] || i === 0) continue
      const d = pos.length / 3 - 1,
        b = d - outline.length
      faces.push(b - 1, b, d, b - 1, d, d - 1)
    }
  }
  // Flat, independent cut faces stop the peach flesh rounding into the skin.
  const polygon = outline.slice(0, -1).map(([x, y]) => new Vector2(x, y))
  const triangles = ShapeUtils.triangulateShape(polygon, [])
  for (const side of [-1, 1]) {
    const u = side < 0 ? rows[0] : end
    const base = pos.length / 3
    for (const { x, y } of polygon) add(surface(u, x, y), new Vector3(0, 0, side), u > 1 ? tailBlue : meat)
    if (u > 1) {
      // Join each pair of dorsal/ventral vertices across the thin trailing
      // edge. A planar cap would bridge the fork between the two lobes.
      for (let j = 0; j < arc / 2; j++) {
        const low = base + j
        const high = base + ((arc - j) % polygon.length)
        if (j || polygon.length !== arc) faces.push(low, low + 1, high)
        if (j + 1 < arc / 2) faces.push(low + 1, base + arc - j - 1, high)
      }
    } else for (const [a, b, c] of triangles) faces.push(base + a, base + (side < 0 ? c : b), base + (side < 0 ? b : c))
  }
  const body = new BufferGeometry()
  body.setAttribute('position', new Float32BufferAttribute(pos, 3))
  body.setAttribute('normal', new Float32BufferAttribute(normals, 3))
  body.setAttribute('color', new Float32BufferAttribute(colors, 3))
  body.setIndex(faces)
  return body.toNonIndexed()
}
