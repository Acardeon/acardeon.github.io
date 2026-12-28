import {
  BufferGeometry,
  CatmullRomCurve3,
  Color,
  DoubleSide,
  Euler,
  Float32BufferAttribute,
  Mesh,
  MeshPhongMaterial,
  Vector3,
} from 'three'

export type XYZ = [number, number, number]
export type Band = [y: number, rx: number, rz: number, x?: number, z?: number]
const tau = 2 * Math.PI
const signed = (x: number, power: number) => Math.sign(x) * Math.pow(Math.abs(x), power)

// Bake a rigid part into a single smooth, indexed surface. Circular seams
// reuse their vertices so neither normals nor highlights jump at the join.
export class Shape {
  private positions: number[] = []
  private colors: number[] = []
  private indices: number[] = []
  private pigment = new Color()
  constructor(readonly lite = false) {}
  get vertexCount() {
    return this.positions.length / 3
  }
  private point(x: number, y: number, z: number, paint: number) {
    this.pigment.setHex(paint)
    this.colors.push(this.pigment.r, this.pigment.g, this.pigment.b)
    return this.positions.push(x, y, z) / 3 - 1
  }
  // The leading indices of a fitted panel can refer to an existing edge
  // of the garment. Share these vertices for continuous normals and skinning.
  panel(vertices: XYZ[], triangles: Uint16Array, paint: number, edge: number[]) {
    const indices = edge.slice()
    for (const [x, y, z] of vertices) indices.push(this.point(x, y, z, paint))
    for (const i of triangles) this.indices.push(indices[i])
    return this
  }
  private connect(start: number, n: number, rows: number, close = true, flip = false) {
    for (let i = 0; i < rows - 1; i++)
      for (let j = 0; j < (close ? n : n - 1); j++) {
        const a = start + i * n + j,
          b = start + i * n + ((j + 1) % n)
        if (flip) this.indices.push(a, a + n, b, b, a + n, b + n)
        else this.indices.push(a, b, a + n, b, b + n, a + n)
      }
  }
  private cap(edge: number, n: number, center: number, top: boolean) {
    for (let j = 0; j < n; j++) {
      const a = edge + j,
        b = edge + ((j + 1) % n)
      if (top) this.indices.push(a, b, center)
      else this.indices.push(b, a, center)
    }
  }
  oval(
    x: number,
    y: number,
    z: number,
    rx: number,
    ry: number,
    rz: number,
    color: number,
    rotation?: XYZ,
    segments = this.lite ? 8 : 12
  ) {
    const n = Math.max(4, Math.round(segments))
    const rows = Math.max(3, Math.round(n * 0.55))
    const start = this.positions.length / 3,
      e = rotation && new Euler(...rotation),
      v = new Vector3()
    const emit = (a: number, b: number, c: number) => {
      v.set(a * rx, b * ry, c * rz)
      if (e) v.applyEuler(e)
      return this.point(x + v.x, y + v.y, z + v.z, color)
    }
    for (let i = 1; i <= rows; i++) {
      const t = Math.PI * (i / (rows + 1) - 0.5)
      for (let j = 0; j < n; j++)
        emit(Math.sin((j * tau) / n) * Math.cos(t), Math.sin(t), Math.cos((j * tau) / n) * Math.cos(t))
    }
    this.connect(start, n, rows)
    this.cap(start, n, emit(0, -1, 0), false)
    this.cap(start + (rows - 1) * n, n, emit(0, 1, 0), true)
    return this
  }
  loft(bands: Band[], color: number, segments = this.lite ? 12 : 20, exponent = 1, open?: 'top' | 'bottom') {
    const n = Math.max(4, Math.round(segments)),
      start = this.positions.length / 3
    for (const [y, rx, rz, x = 0, z = 0] of bands)
      for (let j = 0; j < n; j++)
        this.point(
          x + rx * signed(Math.sin((tau * j) / n), exponent),
          y,
          z + rz * signed(Math.cos((tau * j) / n), exponent),
          color
        )
    this.connect(start, n, bands.length)
    for (const i of [0, bands.length - 1]) {
      if (open === (i ? 'top' : 'bottom')) continue
      const [y, , , x = 0, z = 0] = bands[i]
      this.cap(start + i * n, n, this.point(x, y, z, color), !!i)
    }
    return this
  }
  tube(
    points: XYZ[],
    radius: number | number[],
    color: number,
    sides = this.lite ? 5 : 7,
    steps = (points.length - 1) * (this.lite ? 2 : 3)
  ) {
    const n = Math.max(3, Math.round(sides)),
      count = Math.max(1, Math.round(steps))
    const start = this.positions.length / 3
    const path = new CatmullRomCurve3(points.map((p) => new Vector3(...p)))
    const v = new Vector3(),
      normal = new Vector3(),
      across = new Vector3()
    for (let i = 0; i <= count; i++) {
      const t = i / count,
        p = path.getPoint(t),
        axis = path.getTangent(t)
      // Parallel transport keeps a curved finger or lock of hair untwisted.
      if (!i || Math.abs(axis.dot(normal)) > 0.999)
        normal.set(Math.abs(axis.x) < 0.8 ? 1 : 0, Math.abs(axis.x) < 0.8 ? 0 : 1, 0)
      across.crossVectors(axis, normal).normalize()
      normal.crossVectors(across, axis)
      const k = t * (points.length - 1),
        a = Math.floor(k)
      const r = typeof radius === 'number' ? radius : radius[a] + ((radius[a + 1] ?? radius[a]) - radius[a]) * (k - a)
      for (let j = 0; j < n; j++) {
        v.copy(p)
          .addScaledVector(normal, r * Math.cos((tau * j) / n))
          .addScaledVector(across, r * Math.sin((tau * j) / n))
        this.point(v.x, v.y, v.z, color)
      }
    }
    this.connect(start, n, count + 1)
    this.cap(start, n, this.point(...points[0], color), false)
    this.cap(start + count * n, n, this.point(...points[points.length - 1], color), true)
    return this
  }
  patch(grid: XYZ[][], color: number, flip = false) {
    const start = this.positions.length / 3
    for (const row of grid) for (const point of row) this.point(...point, color)
    this.connect(start, grid[0].length, grid.length, false, flip)
    return this
  }
  // Ring data with per-vertex tints for smoothly painted skin and cloth.
  surface(
    n: number,
    rows: number,
    vertex: (u: number, v: number) => [number, number, number, number],
    close = true,
    flip = false
  ) {
    const start = this.positions.length / 3
    for (let i = 0; i < rows; i++)
      for (let j = 0; j < n; j++) this.point(...vertex(j / (close ? n : n - 1), i / (rows - 1)))
    this.connect(start, n, rows, close, flip)
    return this
  }
  mesh(name: string) {
    const geo = new BufferGeometry()
    geo.setIndex(this.indices)
    geo.setAttribute('position', new Float32BufferAttribute(this.positions, 3))
    geo.setAttribute('color', new Float32BufferAttribute(this.colors, 3))
    geo.computeVertexNormals()
    const mat = new MeshPhongMaterial({ vertexColors: true, side: DoubleSide, specular: 0x171310, shininess: 22 })
    // A broad fabric sheen at grazing angles separates overlapping folds.
    // Keep it diffuse and tinted so dark hair stays dark in the night train.
    mat.onBeforeCompile = (shader) => {
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <opaque_fragment>',
        `
        float edge = 1.0 - clamp(dot(normal,normalize(vViewPosition)),0.0,1.0);
        vec3 soft = sqrt(max(diffuseColor.rgb,vec3(0.0)));
        outgoingLight += (0.18 * edge * edge * edge) * soft * vec3(1.0,0.84,0.74);
        #include <opaque_fragment>
      `
      )
    }
    const part = new Mesh(geo, mat)
    part.name = name
    return part
  }
}
