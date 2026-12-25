import {
  Vector3,
  InstancedMesh,
  Object3D,
  DoubleSide,
  MeshLambertMaterial,
  AdditiveBlending,
  BufferGeometry,
  CanvasTexture,
  Color,
  DirectionalLight,
  Float32BufferAttribute,
  FogExp2,
  HemisphereLight,
  Mesh,
  MeshBasicMaterial,
  PlaneGeometry,
  PointLight,
  Points,
  PointsMaterial,
  Scene,
  Sprite,
  SpriteMaterial,
  SRGBColorSpace,
} from 'three'
import { Blocks, random } from './mesh.js'

const snow = 0xcadcf4,
  iron = 0x33394c,
  rust = 0x9a5941
const lampX = 2.66,
  lampZ = -14.62
const playLamp = [10.35, 0.37, -Math.PI / 2] as const
const bench = [7.05, 8.05] as const
const sidePath = (x: number) => 1.65 + 0.48 * Math.sin(x * 0.67 + 0.2) + Math.max(0, x - 12) * 0.43

// Foot traffic connects the entrances, the table, swings and slide. A
// quadratic centreline lets the tracks bend around the benches and trees.
const paths = [
  [-21, -6.9, -11.2, -3.1, -3.4, -2.9],
  [-3.4, -2.9, -0.8, -2.4, 3.8, -3.4],
  [-2.7, -2.75, -1.1, -1.65, -2.95, 1.6],
  [-2.95, 1.6, -6.75, 4.65, -7.9, 8.7],
  [-7.9, 8.7, -11.35, 12.5, -15.75, 16.03],
  [-7.9, 8.7, -15.3, 10.58, -27, 9.5],
  [-13.12, 9.62, -17.9, 3.76, -17.56, -5.46],
  [-7.9, 8.7, -1.2, 6.55, 3.5, 6.15],
  [3.5, 6.15, 7.24, 11.6, 8.45, 19.47],
  [3.55, 6.2, 9, 8.8, 14.35, 4.46],
  [14.35, 4.46, 16, 2.85, 16.35, 3.16],
  [1.32, 1.34, 3.18, 2.18, 5.1, 1.54],
  [4.1, -3.26, 11.5, -0.7, 13.66, -1.9],
  [13.66, -1.9, 12.64, -8.97, 12.4, -14.1],
  [-3.4, -2.9, -6.98, -9.32, -4.54, -13.1],
  [-4.54, -13.1, -2.1, -15.62, -1.9, -24.3],
  [-4.54, -13.1, -12.56, -10.58, -21.87, -19.8],
] as const

// Groups along the paths leave the entrances and the foreground clear.
const thickets = [
  [-4.2, 1.05], [-5.55, 2.22], [-7.9, 6.37], [-11.2, 8.33], [-14.45, 11.8],
  [-18.8, 8.47], [-13, 14.62], [-10.2, 17.9], [-5.9, 12.77], [-1.52, 9.3],
  [0.58, 5.32], [1.86, 11.66], [6.8, 14.25], [11.3, 15.9], [9.56, 9.05],
  [6.48, 4.25], [10.47, 6.99], [15.69, 6.58], [18.43, 2.47], [21.64, 10.32],
  [8.14, 0.03], [10.6, -2.79], [15.42, -4.86], [14.82, -7.26], [9.87, -12.8],
  [6.55, -6.03], [1.01, -8.7], [-5.25, -10.85], [-8.31, -8.72], [-10.04, -6.42],
  [-14.3, -6.35], [-19.56, -9.9], [-14.36, -2.42], [-9.62, -1.45], [-5.84, -0.89],
  [-19.96, 1.32], [-8.64, -15.24], [-15.36, -17.3], [-9.8, -21.7],
] as const

function footpaths(ctx: CanvasRenderingContext2D) {
  const rand = random(154)
  // Stroke each layer in one pass so there are no rings at junctions.
  ctx.save()
  ctx.lineCap = 'round'
  ctx.beginPath()
  for (const [x, z, cx, cz, endX, endZ] of paths) {
    ctx.moveTo(x, z)
    ctx.quadraticCurveTo(cx, cz, endX, endZ)
  }
  for (const [width, color] of [
    [1.32, '#c6ddff1c'], [1.16, '#24334f34'], [1.02, '#24334f43'], [0.86, '#45496172'],
  ] as const) {
    ctx.lineWidth = width
    ctx.strokeStyle = color
    ctx.stroke()
  }
  ctx.restore()
  for (const [x, z, cx, cz, endX, endZ] of paths) {
    const length = Math.hypot(x - cx, z - cz) + Math.hypot(endX - cx, endZ - cz)
    const width = 0.79 + rand() * 0.22
    const steps = Math.ceil(length / 0.37)
    for (let i = 0; i < steps; i++) {
      const t = i / steps, u = 1 - t
      const dx = (cx - x) * u + (endX - cx) * t
      const dz = (cz - z) * u + (endZ - cz) * t
      ctx.save()
      ctx.translate(x * u * u + cx * 2 * u * t + endX * t * t, z * u * u + cz * 2 * u * t + endZ * t * t)
      ctx.rotate(Math.atan2(dz, dx))
      for (let n = 0; n < 36; n++) {
        const d = rand() - 0.5
        const side = Math.sign(d)
        const edge = Math.abs(d) > 0.37
        ctx.fillStyle = edge ? '#d6e5ff55' : n % 2 ? '#202d4d43' : '#a1acc53b'
        ctx.fillRect(rand() * 0.42, (d + side * (edge ? 0.18 : 0)) * width, 0.045 + rand() * 0.16, 0.018 + rand() * 0.064)
      }
      const foot = (i % 2 ? 0.09 : -0.09) + 0.115 * Math.sin(i / 4) + (rand() - 0.5) * 0.07
      ctx.fillStyle = '#1f304e99'
      ctx.fillRect(0, foot, 0.081, 0.099)
      ctx.fillRect(0.103, foot, 0.137, 0.103)
      ctx.restore()
    }
  }
}

function paint(size: number) {
  const page = document.createElement('canvas')
  page.width = page.height = size
  return page.getContext('2d')!
}

// Bake the snow, slush and pools of light into a single surface. The two
// wheel ruts curve around the table and meet the road by the entrance.
const road = (z: number) => 4.1 + Math.sin(z * 0.36 + 0.97) * 1.24 - Math.min(1, Math.max(0, (-z - 10) * 0.24)) * 1.72
function ground(lite: boolean) {
  const rand = random(1963)
  const ctx = paint(lite ? 1536 : 2560)
  const scale = ctx.canvas.width / 54
  ctx.translate(ctx.canvas.width / 2, ctx.canvas.height / 2)
  ctx.scale(scale, scale)
  ctx.fillStyle = '#617597'
  ctx.fillRect(-27, -27, 54, 54)
  function pool(x: number, z: number, r: number, color: string) {
    const glow = ctx.createRadialGradient(x, z, 0, x, z, r)
    glow.addColorStop(0, color)
    glow.addColorStop(1, '#00000000')
    ctx.fillStyle = glow
    ctx.fillRect(x - r, z - r, r * 2, r * 2)
  }
  for (let i = 0; i < 440; i++)
    pool(rand() * 47 - 23.5, rand() * 47 - 23.5, rand() * 2 + 0.7, rand() < 0.5 ? '#3043665c' : '#d7e5ff45')
  for (let i = 0; i < 5900; i++) {
    const z = rand() * 39 - 21
    const x = road(z) + (rand() - 0.5) * 3
    ctx.fillStyle = i % 2 ? '#25345132' : '#55596b48'
    ctx.fillRect(x, z, 0.13 + rand() * 0.28, 0.14 + rand() * 0.22)
    if (i % 4 === 0) {
      ctx.fillStyle = '#1f2c437c'
      ctx.fillRect(road(z) + (rand() < 0.5 ? -0.66 : 0.66) + rand() * 0.09, z, 0.2, rand() * 0.19)
    }
  }
  for (let i = 0; i < 6600; i++) {
    const x = rand() * 36 - 18,
      z = -13.84 + 2.1 * Math.sin(x * 0.29) + (rand() - 0.5) * 1.7
    ctx.fillStyle = rand() > 0.5 ? '#37456351' : '#7b849566'
    ctx.fillRect(x, z, 0.19, rand() * 0.16)
  }
  for (let i = 0; i < 96000; i++) {
    ctx.fillStyle = i % 2 ? '#d8e6ff3a' : '#14203928'
    ctx.fillRect(rand() * 36 - 18, rand() * 36 - 18, rand() * 0.17, 0.018 + rand() * 0.065)
  }
  for (const s of [-1, 1]) {
    for (let i = 1; i < 42; i++) {
      const z = -i * 0.34
      ctx.fillStyle = '#23385369'
      ctx.fillRect(0.24 * s + Math.sin(z * 0.63) * 0.71 + rand() * 0.15, z + s * 0.14, 0.12, 0.19)
    }
  }
  footpaths(ctx)
  for (const [x, z] of thickets) pool(x, z, 1.42, '#182543bb')
  pool(lampX + 0.36, lampZ, 6.55, '#ffb35aa3')
  pool(12.03, -13.6, 4.4, '#ffebc5aa')
  pool(-7.3, 9.3, 5.7, '#ffb56a91')
  for (let i = 0; i < 1340; i++) {
    const z = lampZ + (rand() - 0.16) * 11
    ctx.fillStyle = i % 3 ? '#ffac4e71' : '#ffcd79ca'
    ctx.fillRect(
      (lampX + 0.77) * 0.57 + road(z) * 0.43 + (rand() - 0.5) * rand() * 2.26,
      z,
      rand() * 0.26,
      0.018 + rand() * 0.037
    )
  }
  for (const [x, z, r] of [
    [0, 0, 2.6],
    [7.2, -13.2, 2.92],
    [-1.79, -1.2, 2.44],
    [-1.8, -12.58, 2.32],
  ]) {
    pool(x, z, r, '#101932da')
  }
  for (let i = 0; i < 2400; i++) {
    const z = rand() * 32 - 18,
      x = road(z) + (rand() < 0.5 ? -1 : 1) * (1.44 + rand() * 0.96)
    ctx.fillStyle = rand() < 0.5 ? '#abbfdb68' : '#dae5fa40'
    ctx.fillRect(x, z, 0.035 + rand() * 0.26, 0.044 + rand() * 0.147)
  }
  // A trampled shortcut from the wheel ruts past the playground.
  for (let i = 0; i < 4100; i++) {
    const x = 4.9 + rand() * 21
    const d = (rand() + rand() - 1) * 1.12
    ctx.fillStyle = Math.abs(d) > 0.72 ? '#c1d9fa68' : i % 2 ? '#202e4957' : '#5557695e'
    ctx.fillRect(x, sidePath(x) + d, 0.13 + rand() * 0.23, 0.055 + rand() * 0.13)
  }
  pool(playLamp[0], playLamp[1] + 0.95, 6.65, '#ffb162b5')
  for (let i = 0; i < 54; i++) {
    const x = 5.4 + i * 0.36
    ctx.fillStyle = '#28375180'
    ctx.fillRect(x, sidePath(x) + (i % 2 ? 0.06 : -0.17) + rand() * 0.08, 0.23, 0.093)
  }
  for (const [x, z, r] of [
    [11.7, 4.1, 2.64],
    [...bench, 1.64],
    [playLamp[0], playLamp[1], 0.7],
    [13.1, 10.1, 2.4],
    [16.4, -0.88, 2.7],
    [-20.25, 6.69, 2.8],
  ])
    pool(x, z, r, '#16223bcd')
  const map = new CanvasTexture(ctx.canvas)
  map.colorSpace = SRGBColorSpace
  map.anisotropy = 8
  const mesh = new Mesh(new PlaneGeometry(54, 54), new MeshBasicMaterial({ map }))
  mesh.rotation.x = -Math.PI / 2
  mesh.position.y = -0.009
  return mesh
}

function housing(g: Blocks, lights: Blocks, x: number, z: number, yaw: number, seed: number, bays = 4) {
  const width = (2 * bays + 1) * 2.96 + 0.16
  const rand = random(seed)
  g.frame(x, z, yaw)
  lights.frame(x, z, yaw)
  const box = g.box.bind(g)
  const concrete = 0x5c6171,
    trim = 0x495163
  box(0, 7, -2.31, width, 14.2, 4.5, 0x2d3144)
  for (let floor = 0; floor < 5; floor++)
    for (let col = -bays; col <= bays; col++) {
      const y = 1.49 + floor * 2.8,
        u = col * 2.96
      box(u, y, -0.04, 2.917, 2.753, 0.164, concrete, 0.74 + rand() * 0.26)
      if (!col && !floor) continue
      const warm = (floor === 0 && col === (seed % 2 ? -1 : 2)) || rand() < 0.129
      box(u, y, 0.08, 1.73, 1.79, 0.124, 0x36394a)
      box(u, y, 0.154, 1.56, 1.59, 0.07, 0x60697c)
      if (warm) {
        lights.box(u, y, 0.195, 1.45, 1.48, 0.04, rand() < 0.53 ? 0xffbe70 : 0xffda97)
        lights.box(u - 0.49, y, 0.23, 0.42, 1.46, 0.036, 0xe68c47)
        for (let n = 0; n < 3; n++)
          box(u + 0.49 - n * 0.22, y - 0.66, 0.276, 0.145, 0.16 + rand() * 0.29, 0.052, 0x57413e)
      } else box(u, y, 0.195, 1.465, 1.48, 0.045, rand() < 0.5 ? 0x151d2d : 0x233145)
      box(u - 0.186, y, 0.249, 0.073, 1.52, 0.07, trim)
      box(u - 0.49, y + 0.343, 0.243, 0.552, 0.056, 0.071, trim)
      box(u, y - 0.86, 0.218, 1.79, 0.091, 0.35, snow)
      if (Math.abs(col) === 2 || col === 4 || Math.abs(col) === 6) {
        const siding = rand() < 0.5 ? 0x535f73 : 0x738091
        box(u, y - 1.228, 0.7, 2.74, 0.19, 1.39, trim)
        box(u, y - 0.735, 1.307, 2.54, 0.902, 0.114, siding)
        for (const s of [-1, 1]) box(u + s * 1.225, y - 0.735, 0.67, 0.085, 0.93, 1.25, siding)
        box(u, y - 0.266, 1.285, 2.68, 0.084, 0.173, snow)
        if (rand() < 0.74) {
          box(u, y + 0.485, 1.25, 2.56, 1.4, 0.109, 0x384353)
          for (let i = -2; i <= 2; i++) box(u + i * 0.62, y + 0.479, 1.316, 0.064, 1.43, 0.101, 0x606673)
          for (const s of [-1, 1]) box(u + 1.212 * s, y + 0.478, 0.646, 0.077, 1.415, 1.24, 0x35485d)
        }
      }
    }
  for (const side of [-1, 1]) {
    const x = side * 5.92
    box(x, 14.43, 0, 0.063, 0.87, 0.069, iron)
    for (let i = 0; i < 4; i++) box(x, 14.5 + i * 0.106, -0.01, 1.46 - i * 0.28, 0.033, 0.062, iron)
    box(side * 4.095, 7.14, 0.186, 0.126, 14.23, 0.134, 0x353d4c)
  }
  box(0, 14.17, 0.085, width + 0.09, 0.16, 0.51, snow)
  box(0, 0.248, 0.041, width - 0.03, 0.49, 0.179, 0x393e4c)
  box(0, 1.31, 0.153, 2.45, 2.6, 0.24, 0xb4aea1)
  box(0, 1.233, 0.294, 1.53, 2.16, 0.145, 0x394945)
  box(-0.174, 1.26, 0.381, 0.052, 2.16, 0.05, iron)
  box(0.012, 1.29, 0.416, 0.068, 0.37, 0.075, 0xb49978)
  box(0, 2.753, 0.63, 2.93, 0.19, 1.48, trim)
  box(0, 2.9, 0.63, 2.98, 0.108, 1.51, snow)
  lights.box(0, 2.59, 0.66, 0.85, 0.085, 0.28, 0xffefb7, 2.2)
  for (let i = 0; i < 4; i++) {
    box(0, 0.315 - i * 0.096, 0.485 + i * 0.3, 2.48, 0.164, 0.37, trim)
    box(0, 0.397 - i * 0.096, 0.491 + i * 0.3, 2.456, 0.057, 0.36, snow)
  }
  for (const s of [-1, 1]) {
    box(s * 1.14, 0.47, 1.49, 0.059, 0.92, 0.07, 0x254942)
    g.beam([s * 1.14, 0.909, 1.51], [s * 1.14, 1.32, 0.37], 0.081, 0x254942)
  }
}

function sedan(g: Blocks) {
  g.frame(6.99, -13.12, 0.6)
  const box = g.box.bind(g)
  const paint = 0xb9ae9d,
    tyre = 0x191b25,
    glass = 0x29354a
  box(0, 0.408, 0, 1.57, 0.344, 3.79, 0x585160)
  box(0, 0.634, 0, 1.64, 0.375, 3.97, paint)
  box(0, 0.85, 0, 1.648, 0.095, 3.97, snow)
  box(0, 1.078, -0.16, 1.51, 0.558, 2.12, glass)
  for (let i = 0; i < 6; i++) {
    box(0, 0.91 + i * 0.078, 0.97 - 0.082 * i, 1.46, 0.097, 0.475, glass)
    box(0, 0.901 + i * 0.078, -1.198 + 0.058 * i, 1.48, 0.103, 0.313, 0x8795a7)
  }
  for (const s of [-1, 1]) {
    for (const z of [-1.23, 1.23]) {
      box(s * 0.748, 0.297, z, 0.251, 0.567, 0.426, tyre)
      box(s * 0.752, 0.292, z, 0.247, 0.401, 0.568, tyre)
      box(s * 0.88, 0.288, z, 0.024, 0.293, 0.277, 0x62697c)
      box(s * 0.898, 0.288, z, 0.022, 0.172, 0.182, iron)
    }
    for (const z of [-1.143, -0.247, 0.825]) box(s * 0.758, 1.09, z, 0.07, 0.513, 0.074, paint)
    g.beam([s * 0.722, 1.332, 0.75], [s * 0.75, 0.864, 1.2], 0.085, paint)
    box(s * 0.823, 0.545, 0, 0.026, 0.043, 3.939, 0x5d5552)
    box(s * 0.923, 0.905, 0.919, 0.244, 0.132, 0.193, iron)
    for (const z of [-1.017, 0.02]) box(s * 0.833, 0.748, z, 0.026, 0.038, 0.21, iron)
    box(s * 0.61, 0.653, 2.001, 0.314, 0.256, 0.11, tyre)
    box(s * 0.61, 0.659, 2.067, 0.226, 0.196, 0.059, 0xe7d5ab)
    box(s * 0.57, 0.592, -2, 0.44, 0.156, 0.06, 0x772d27)
  }
  box(0, 1.368, -0.146, 1.58, 0.108, 1.969, paint)
  box(0, 1.454, -0.165, 1.586, 0.095, 1.986, snow)
  box(0, 1.516, -0.164, 1.3, 0.048, 1.68, snow)
  box(0, 0.643, 1.998, 0.908, 0.293, 0.057, tyre)
  for (let i = 0; i < 5; i++) box(0, 0.543 + i * 0.05, 2.038, 0.929, 0.017, 0.024, 0x747981)
  box(0, 0.425, 2, 1.73, 0.112, 0.196, 0x979eaa)
  box(0, 0.386, 2.113, 0.515, 0.114, 0.03, 0xd4d3bf)
}

function swings(g: Blocks) {
  g.frame(-1.58, -12.48, -0.12)
  const box = g.box.bind(g)
  const metal = 0x307086
  for (const side of [-1, 1]) {
    for (const dir of [-1, 1]) {
      g.beam([side * 1.55, 0, dir * 0.855], [side * 1.48, 2.27, 0], 0.099, metal)
      box(side * 0.615 + dir * 0.294, 1.37, 0, 0.028, 1.756, 0.03, iron)
      box(side * 0.615 + dir * 0.294, 2.222, 0, 0.081, 0.217, 0.092, rust)
    }
    box(side * 0.615, 0.471, 0, 0.684, 0.081, 0.347, 0x83533d)
    box(side * 0.615, 0.527, 0, 0.659, 0.038, 0.345, snow)
    box(side * 1.48, 2.266, 0, 0.209, 0.154, 0.181, rust)
  }
  box(0, 2.267, 0, 3.11, 0.1, 0.105, metal)
  box(0, 2.33, 0, 3.145, 0.05, 0.106, snow)
}

function playground(g: Blocks) {
  const box = g.box.bind(g)
  const blue = 0x327d96,
    red = 0xb44e36,
    ochre = 0xe9a957
  // Steel slide, plank steps, handrails and a shallow run-out.
  g.frame(11.65, 4.14, -2.04)
  for (const s of [-1, 1]) {
    const z = s * 0.407
    for (const x of [-0.46, 0.46]) box(x, 1.22, z, 0.093, 2.46, 0.098, blue)
    for (const x of [-0.24, 0, 0.24]) box(x, 2.04, z, 0.067, 0.68, 0.074, ochre)
    box(0, 2.39, z, 1.05, 0.094, 0.12, red)
    box(0, 2.47, z, 1.04, 0.074, 0.108, snow)
    g.beam([-1.83, 0.04, z], [-0.46, 1.65, z], 0.102, blue)
    g.beam([-1.83, 0.76, z], [-0.46, 2.39, z], 0.087, red)
    box(-1.83, 0.39, z, 0.085, 0.82, 0.086, blue)
    g.beam([0.46, 1.81, z], [2.91, 0.39, z], 0.149, red)
    box(3.21, 0.39, z, 0.68, 0.142, 0.142, red)
    box(2.94, 0.146, z, 0.12, 0.302, 0.124, blue)
  }
  box(0, 1.619, 0, 1.04, 0.105, 0.92, ochre)
  box(0, 1.693, 0, 1, 0.056, 0.77, snow)
  for (let i = 1; i <= 7; i++) {
    const x = -0.46 - 0.17 * i
    box(x, 1.62 - 0.2 * i, 0, 0.175, 0.088, 0.8, ochre)
    box(x, 1.682 - 0.2 * i, 0, 0.169, 0.046, 0.74, snow)
  }
  for (let i = 0; i < 30; i++) {
    const t = (i + 0.5) / 30
    box(0.47 + t * 2.44, 1.648 - t * 1.42, 0, 0.085, 0.133, 0.75, 0xa2b9cb)
  }
  box(3.21, 0.227, 0, 0.676, 0.122, 0.77, 0xb0cbdf)
  // Slatted bench facing the path.
  g.frame(...bench, -2.82)
  for (const s of [-1, 1]) {
    box(s * 0.84, 0.46, -0.22, 0.086, 0.944, 0.079, blue)
    box(s * 0.84, 0.2, 0.21, 0.083, 0.46, 0.083, blue)
    box(s * 0.84, 0.388, 0, 0.08, 0.082, 0.553, iron)
  }
  for (let i = 0; i < 3; i++) {
    box(0, 0.46, i * 0.16 - 0.14, 2.16, 0.07, 0.142, 0x894637)
    box(0, 0.652 + i * 0.126, -0.16, 2.16, 0.106, 0.064, 0x994e37)
  }
  box(0, 0.537, 0.02, 2.15, 0.094, 0.458, snow)
  box(0, 0.989, -0.17, 2.152, 0.078, 0.124, snow)
}

// Irregular forks stay crisp against the sky. Build the angular branches
// into one static mesh, with a cap of snow on each upward-facing limb.
function linden(lite: boolean, shrub = false) {
  const rand = random(shrub ? 876 : 228)
  const points: number[] = [],
    colors: number[] = []
  const tri = (a: Vector3, b: Vector3, c: Vector3, color: Color) => {
    for (const v of [a, b, c]) {
      points.push(v.x, v.y, v.z)
      colors.push(color.r, color.g, color.b)
    }
  }
  const up = new Vector3(0, 1, 0)
  function limb(a: Vector3, b: Vector3, w: number, taper: number) {
    const dir = b.clone().sub(a).normalize()
    const right = dir.clone().cross(up)
    if (right.length() < 0.001) right.set(1, 0, 0)
    right.normalize()
    const top = right.clone().cross(dir)
    const v = (p: Vector3, r: number, angle: number) =>
      p
        .clone()
        .addScaledVector(right, Math.cos(angle) * r)
        .addScaledVector(top, Math.sin(angle) * r)
    const sides = w > 0.19 ? 10 : w > 0.056 ? 6 : 3
    for (let i = 0; i < sides; i++) {
      const angle = (Math.PI * 2 * i) / sides,
        next = (Math.PI * 2 * (i + 1)) / sides
      const icy = w > 0.036 && Math.sin((angle + next) * 0.5) * top.y > 0.62
      const col = new Color(icy ? snow : rand() < 0.3 ? 0x493b3b : 0x28252c).multiplyScalar(rand() * 0.36 + 0.68)
      const r = icy ? w * 1.14 : w
      const v1 = v(a, r, angle),
        v2 = v(a, r, next),
        v3 = v(b, r * taper, next),
        v4 = v(b, r * taper, angle)
      tri(v1, v4, v3, col)
      tri(v1, v3, v2, col)
    }
  }
  function fork(p: Vector3, yaw: number, tilt: number, length: number, w: number, level: number) {
    const part = level < 1 ? 1 : 3
    let a = p
    for (let i = 0; i < part; i++) {
      const h = tilt + (rand() - 0.5) * 0.49
      const d = yaw + (rand() - 0.5) * 0.38
      const dir = new Vector3(Math.cos(d) * Math.cos(h), Math.sin(h), Math.sin(d) * Math.cos(h))
      const q = a.clone().addScaledVector(dir, length / part)
      limb(a.clone().addScaledVector(dir, -w * 0.53), q, w * (1 - (0.23 * i) / part), level ? 0.88 : 0.26)
      if (level > 1 && i === 1) fork(q, yaw + 0.93, tilt + rand() - 0.45, length * 0.45, w * 0.35, level - 2)
      a = q
    }
    if (level > 0)
      for (const s of [-1, 1]) {
        fork(
          a,
          yaw + s * (0.18 + rand() * 0.84),
          tilt * 0.73 + rand() * 0.93 - 0.36,
          length * (0.55 + rand() * 0.28),
          w * (0.48 + rand() * 0.27),
          level - 1
        )
      }
  }
  if (shrub) {
    for (let i = 0; i < 10; i++)
      fork(
        new Vector3(rand() * 0.34, 0, rand() * 0.3),
        rand() * 6.28,
        rand() * 0.7 + 0.46,
        0.41 + rand() * 0.5,
        0.014,
        2
      )
  } else {
    const p0 = new Vector3(0, -0.24, 0),
      p1 = new Vector3(0.21, 1.48, -0.17),
      p2 = new Vector3(0.39, 2.24, -0.14)
    limb(p0, p1, 0.41, 0.77)
    limb(new Vector3(0.192, 1.35, -0.166), p2, 0.326, 0.78)
    for (let i = 0; i < 6; i++)
      limb(new Vector3(0.05, 0.46, 0), new Vector3(Math.cos(i) * 0.67, -0.05, Math.sin(i) * 0.66), 0.182, 0.55)
    for (let i = 0; i < 7; i++) {
      const start = p1.clone().lerp(p2, 0.62 + rand() * 0.38)
      const angle = i === 0 ? 0 : (i + 0.3) * 0.95
      fork(
        start,
        angle,
        i === 0 ? 0.34 : 0.33 + rand() * 1.23,
        1.13 + rand() * 0.72,
        0.126 + rand() * 0.093,
        lite ? 3 : 4
      )
    }
  }
  const shape = new BufferGeometry()
  shape.setAttribute('position', new Float32BufferAttribute(points, 3))
  shape.setAttribute('color', new Float32BufferAttribute(colors, 3))
  shape.computeVertexNormals()
  return new Mesh(shape, new MeshLambertMaterial({ vertexColors: true, side: DoubleSide }))
}

function halo() {
  const ctx = paint(128)
  const light = ctx.createRadialGradient(64, 64, 0, 64, 64, 64)
  for (const [p, c] of [
    [0, '#fff6b8ff'],
    [0.085, '#ffb450bd'],
    [0.25, '#ff8b2d60'],
    [0.6, '#ff741b1a'],
    [1, '#ff731700'],
  ] as const)
    light.addColorStop(p, c)
  ctx.fillStyle = light
  ctx.fillRect(0, 0, 128, 128)
  const map = new CanvasTexture(ctx.canvas)
  map.colorSpace = SRGBColorSpace
  return new SpriteMaterial({ map, transparent: true, blending: AdditiveBlending, depthWrite: false, fog: false })
}

export function winterCourt(scene: Scene, lite: boolean) {
  scene.background = new Color(0x415679)
  scene.fog = new FogExp2(0x42587a, 0.021)
  const sky = new HemisphereLight(0xacc7ff, 0x8195bc, 1.55)
  const rim = new DirectionalLight(0xffb069, 1.78)
  rim.position.set(1.7, 2.8, -5.75)
  const bounce = new DirectionalLight(0xffdfc5, 1.05)
  bounce.position.set(-2.2, 2.9, 3.6)
  scene.add(sky, rim, bounce, ground(lite))
  const g = new Blocks(),
    lights = new Blocks()
  const rand = random(1988)
  const box = g.box.bind(g)
  // The footpath opens into a long view. Keep the end block in the
  // distance, leave a gap in the skyline and angle the near facade away.
  const row = -1.24
  const avenue = (x: number, z: number, yaw: number, seed: number) => {
    housing(g, lights, x, z, yaw, seed)
    housing(g, lights, x - 26.76 * Math.cos(yaw), z + 26.76 * Math.sin(yaw), yaw, seed + 21)
  }
  avenue(13.71, -14.5, row, 97)
  const backdrop = new Blocks(),
    panes = new Blocks()
  housing(backdrop, panes, -26.5, -50.7, 0.095, 138)
  housing(backdrop, panes, -8.6, -67, -0.13, 305)
  const blocks = backdrop.mesh('Distant houses')
  const farLights = panes.mesh('Distant windows')
  const glow = new Mesh(farLights.geometry, new MeshBasicMaterial({ vertexColors: true }))
  farLights.material.dispose()
  blocks.scale.y = glow.scale.y = 0.68
  scene.add(blocks, glow)
  housing(g, lights, -22.3, -6.8, 1.48, 234)
  housing(g, lights, -16.3, 17.4, 2.68, 27)
  housing(g, lights, 8.48, 20.78, Math.PI, 12)
  // Add real bays so that the window and balcony proportions stay the
  // same right across the gap behind the playground.
  housing(g, lights, 37.2, 11.6, -1.97, 427, 7)
  housing(g, lights, -32, 11.2, 1.9, 694, 2)
  housing(g, lights, -32, -34, 0.75, 583, 3)
  const outer = new Mesh(new PlaneGeometry(138, 138), new MeshBasicMaterial({ color: 0x627591 }))
  outer.rotation.x = -Math.PI / 2
  outer.position.y = -0.086
  scene.add(outer)
  sedan(g)
  swings(g)
  playground(g)
  const aura = halo()
  for (const placement of [[lampX, lampZ, 0], [-7.3, 9.3, Math.PI / 2], playLamp]) {
    const [x, z, yaw] = placement
    g.frame(x, z, yaw)
    lights.frame(x, z, yaw)
    box(0, 2.508, 0, 0.106, 5.08, 0.11, iron)
    box(0, 0.332, 0, 0.162, 0.683, 0.161, 0x423e47)
    g.beam([0, 5.03, 0], [0.28, 5.225, 0], 0.081, iron)
    box(0.58, 5.225, 0, 0.69, 0.066, 0.081, iron)
    box(0.949, 5.196, 0, 0.432, 0.096, 0.237, 0x433745)
    box(0.949, 5.259, 0, 0.426, 0.04, 0.221, snow)
    lights.box(0.944, 5.116, 0, 0.31, 0.079, 0.212, 0xffca74, 3.1)
    const glow = new Sprite(aura)
    glow.position.set(x + 0.935 * Math.cos(yaw), 5.08, z - 0.935 * Math.sin(yaw))
    glow.scale.set(6.25, 6.25, 1)
    scene.add(glow)
    if (lite && placement === playLamp) continue
    const lamp = new PointLight(0xff9a3e, 38, 10)
    lamp.position.copy(glow.position)
    lamp.position.y = 4.9
    scene.add(lamp)
  }
  g.frame()
  lights.frame()
  const welcome = new PointLight(0xffedb5, 8, 4.1)
  welcome.position.set(12.31, 2.35, -14.08)
  scene.add(welcome)
  const tree = linden(lite),
    distant = linden(true)
  tree.position.set(-1.866, 0, -1.27)
  tree.scale.set(1.28, 1.425, 1.28)
  scene.add(tree)
  for (const [x, z, size] of [
    [-8.6, -19.8, 2],
    [-13, -11.9, 1.65],
    [-8.75, -28, 1.28],
    [4.9, -25.1, 1.0],
    [8.62, -19.46, 1.32],
    [11.35, -4.21, 1.53],
    [12.8, -10.65, 1.61],
    [4.7, 8.8, 1.76],
    [-8.9, 4.86, 1.55],
    [-14.3, 3, 1.83],
    [-3.9, 11.86, 1.67],
    [-4.6, -5.7, 1.31],
  ]) {
    const clone = distant.clone()
    clone.position.set(x, 0, z)
    clone.scale.set(size * 0.78, size, size * 0.78)
    clone.rotation.y = rand() * Math.PI
    scene.add(clone)
  }
  const bush = linden(true, true)
  // One draw for all low clusters. Reuse the same twig geometry as
  // the bigger bushes so it costs no additional mesh buffers.
  const scatter = random(416)
  const perGroup = lite ? 2 : 3
  const hedge = new InstancedMesh(bush.geometry, bush.material, thickets.length * perGroup)
  const sprig = new Object3D()
  let index = 0
  for (const [x, z] of thickets) {
    const angle = scatter() * Math.PI
    for (let i = 0; i < perGroup; i++) {
      const offset = (i - (perGroup - 1) / 2) * 0.59
      sprig.position.set(x + offset * Math.cos(angle), -0.02, z + offset * Math.sin(angle))
      sprig.rotation.y = scatter() * 2 * Math.PI
      const size = 0.53 + scatter() * 0.63
      sprig.scale.set(size, size * (0.62 + scatter() * 0.24), size)
      sprig.updateMatrix()
      hedge.setMatrixAt(index++, sprig.matrix)
    }
  }
  scene.add(hedge)
  for (const [x, z, size] of [
    [-2.85, -19.5, 1.73],
    [-5.21, -21, 2.1],
    [0.85, -22.3, 1.98],
    [-1.42, -3.58, 1.06],
    [-1.43, -4.33, 0.87],
    [-3, -7, 1.25],
    [-3.8, -7, 1.42],
    [-0.1, -15, 0.92],
    [3.32, -18, 1.49],
    [8.81, -7.3, 0.74],
    [12.48, -11.1, 0.94],
  ]) {
    const clone = bush.clone()
    clone.position.set(x, 0, z)
    clone.scale.setScalar(size)
    scene.add(clone)
  }
  for (let i = 0; i < 17; i++) {
    const tree = distant.clone()
    const size = 0.6 + rand() * 0.67
    tree.position.set(-14 + i * 1.28, 0, -29 - rand() * 12)
    tree.scale.set(0.52 * size, 1.1 * size, 0.52 * size)
    tree.rotation.y = rand() * Math.PI
    scene.add(tree)
  }
  // Keep the walk to the far entrance open. The west tree is framed by
  // the two doorways seen from the opposite end of the table.
  for (const [x, z, size, angle] of [
    [-20.25, 6.69, 1.86, 2.2],
    [16.4, -0.88, 1.82, 0.76],
    [13.1, 10.1, 1.67, 1.56],
    [20.4, 8.84, 1.37, 2.93],
    [24.9, 3.1, 1.69, 4.78],
    [28.2, 15.1, 1.93, 1.96],
    [31.3, 6.35, 1.19, 0.17],
    [31.7, 18.9, 1.41, 5.42],
  ]) {
    const clone = distant.clone()
    clone.position.set(x, 0, z)
    clone.scale.set(size * 0.66, size, size * 0.66)
    clone.rotation.y = angle
    scene.add(clone)
  }
  // Patchy snow banks along the track, kept low and away from the table.
  for (let i = 0; i < (lite ? 105 : 240); i++) {
    const z = rand() * 31 - 18
    const x = road(z) + (rand() < 0.5 ? -1 : 1) * (1.65 + rand() * 1.8)
    if (Math.hypot(x, z) < 2.9 || (Math.abs(x - 7.23) < 1.9 && Math.abs(z + 13.12) < 2.5)) continue
    const w = rand() * 0.31 + 0.079
    box(x, 0.002, z, w, 0.019 + rand() * 0.076, w * 0.73, 0x91aace, 0.68 + rand() * 0.34)
  }
  scene.add(g.mesh('Snowbound courtyard'))
  const windows = lights.mesh('Lit windows')
  scene.add(new Mesh(windows.geometry, new MeshBasicMaterial({ vertexColors: true })))
  windows.material.dispose()

  const count = lite ? 780 : 1950
  const geometry = new BufferGeometry()
  const seed = Array.from({ length: count }, () => {
    if (rand() < 0.15)
      return {
        x: lampX + 0.9 + rand() * 2.58 - 1.29,
        z: lampZ + rand() * 2 - 1,
        y: rand() * 6,
        rate: 0.48 + rand() * 0.43,
      }
    const a = rand() * Math.PI * 2,
      r = 2.1 + rand() * 17
    return { x: Math.cos(a) * r, z: Math.sin(a) * r, y: rand() * 6, rate: 0.28 + rand() * 0.41 }
  })
  geometry.setAttribute(
    'color',
    new Float32BufferAttribute(
      seed.flatMap((p) =>
        Math.abs(p.x - lampX - 1) < 1.6 && Math.abs(p.z - lampZ) < 1.6 ? [1, 0.49, 0.11] : [0.77, 0.88, 1]
      ),
      3
    )
  )
  const pos = new Float32BufferAttribute(new Float32Array(count * 3), 3)
  geometry.setAttribute('position', pos)
  const flakes = new Points(
    geometry,
    new PointsMaterial({ vertexColors: true, transparent: true, depthWrite: false, opacity: 0.75, size: 0.024 })
  )
  flakes.frustumCulled = false
  scene.add(flakes)
  function wind(t: number) {
    for (let i = 0; i < count; i++) {
      const { x, y, z, rate } = seed[i]
      pos.setXYZ(i, x + Math.sin(t * 0.72 + y) * 0.27, 5.93 - ((y + t * rate) % 6), z + Math.sin(t * 0.6 + i) * 0.086)
    }
    pos.needsUpdate = true
  }
  wind(0)
  return { scene, wind }
}
