import { BufferGeometry, Color, Float32BufferAttribute, Mesh, MeshLambertMaterial, Vector3 } from 'three'

export const rad = Math.PI / 180
export const clamp = (n: number, min: number, max: number) => Math.min(max, Math.max(min, n))
export function random(seed: number) {
  return () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
}
type Point = [number, number, number]
const palette = new Map<number, Color>()
function tint(hex: number) {
  if (!palette.has(hex)) palette.set(hex, new Color(hex))
  return palette.get(hex)!
}

// Bake face shading into vertex colours. One indexed buffer per rigid part.
export class Blocks {
  private p: number[] = []
  private c: number[] = []
  private i: number[] = []
  private tx = 0
  private tz = 0
  private cos = 1
  private sin = 0
  frame(x = 0, z = 0, yaw = 0) {
    this.tx = x
    this.tz = z
    this.cos = Math.cos(yaw)
    this.sin = Math.sin(yaw)
  }
  face(axis: number, sign: number, pos: Point, size: Point, color: number, shade = 1) {
    const index = this.p.length / 3
    const a = (axis + 1) % 3,
      b = (axis + 2) % 3
    const t = tint(color)
    const light = shade * (axis === 1 ? (sign > 0 ? 1.09 : 0.55) : axis === 0 ? 0.87 : 1)
    const point = [...pos]
    for (let k = 0; k < 4; k++) {
      point[a] = pos[a] + (k === 1 || k === 2 ? size[a] : 0)
      point[b] = pos[b] + (k > 1 ? size[b] : 0)
      const [x, y, z] = point
      this.p.push(x * this.cos + z * this.sin + this.tx, y, z * this.cos - x * this.sin + this.tz)
      this.c.push(t.r * light, t.g * light, t.b * light)
    }
    const l = sign > 0 ? 1 : 3,
      r = 4 - l
    this.i.push(index, index + l, index + 2, index, index + 2, index + r)
  }
  box(x: number, y: number, z: number, w: number, h: number, d: number, color: number, shade = 1) {
    const min: Point = [x - w / 2, y - h / 2, z - d / 2],
      size: Point = [w, h, d]
    for (let axis = 0; axis < 3; axis++) {
      this.face(axis, -1, min, size, color, shade)
      min[axis] += size[axis]
      this.face(axis, 1, min, size, color, shade)
      min[axis] -= size[axis]
    }
  }
  // Rasterise a thick, stepped beam between two points.
  beam(from: Point, to: Point, width: number, color: number, step = width * 0.77) {
    const a = new Vector3(...from),
      b = new Vector3(...to)
    const count = Math.ceil(a.distanceTo(b) / step) || 1
    for (let i = 0; i <= count; i++) {
      const v = a.clone().lerp(b, i / count)
      this.box(v.x, v.y, v.z, width, width, width, color)
    }
  }
  mesh(name: string) {
    const g = new BufferGeometry()
    g.setAttribute('position', new Float32BufferAttribute(this.p, 3))
    g.setAttribute('color', new Float32BufferAttribute(this.c, 3))
    g.setIndex(this.i)
    g.computeVertexNormals()
    const result = new Mesh(g, new MeshLambertMaterial({ vertexColors: true, flatShading: true }))
    result.name = name
    return result
  }
}

// Greedy meshing of a 1 cm sculpture. Only exposed faces survive, and
// contiguous rectangles of the same colour become two triangles.
export class Sculpture {
  private data = new Int32Array(40 ** 3)
  private stride = [1, 40, 1600]
  put(x: number, y: number, z: number, color: number) {
    this.data[x + 20 + (y + 16) * 40 + (z + 20) * 1600] = color
  }
  build(blocks: Blocks, unit = 0.01) {
    const mask = new Int32Array(1600)
    for (let axis = 0; axis < 3; axis++) {
      const u = (axis + 1) % 3,
        v = (axis + 2) % 3
      for (let s = 1; s < 39; s++)
        for (const sign of [-1, 1]) {
          for (let j = 0; j < 40; j++)
            for (let i = 0; i < 40; i++) {
              const n = this.stride[axis] * s + this.stride[u] * i + this.stride[v] * j
              mask[j * 40 + i] = this.data[n + sign * this.stride[axis]] ? 0 : this.data[n]
            }
          for (let y = 0; y < 40; y++)
            for (let x = 0; x < 40; ) {
              const start = y * 40 + x,
                color = mask[start]
              if (!color) {
                x++
                continue
              }
              let w = 1,
                h = 1
              while (x + w < 40 && mask[start + w] === color) w++
              rows: while (y + h < 40) {
                for (let t = 0; t < w; t++) if (mask[start + h * 40 + t] !== color) break rows
                h++
              }
              for (let row = 0; row < h; row++) mask.fill(0, start + row * 40, start + row * 40 + w)
              const pos: Point = [-20, -16.5, -20],
                size: Point = [0, 0, 0]
              pos[axis] += s + Number(sign > 0)
              pos[u] += x
              pos[v] += y
              size[u] = w * unit
              size[v] = h * unit
              blocks.face(axis, sign, [pos[0] * unit, pos[1] * unit, pos[2] * unit], size, color)
              x += w
            }
        }
    }
  }
}
