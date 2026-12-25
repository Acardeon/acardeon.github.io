import {
  CanvasTexture,
  Color,
  DirectionalLight,
  FogExp2,
  Group,
  HemisphereLight,
  Mesh,
  MeshBasicMaterial,
  PlaneGeometry,
  Scene,
  SRGBColorSpace,
} from 'three'
import { winterCourt } from './winter.js'
import { Blocks, random } from './mesh.js'

// Fixed seed: the entrance, playground, laundry and garages are common landmarks.
export function buildYard(lite: boolean, winter = false, overhead = false) {
  const scene = new Scene()
  scene.background = new Color(0xffe6b6)
  scene.fog = new FogExp2(0xffedcf, 0.022)
  const sun = new DirectionalLight(0xffdeae, 1.54)
  sun.position.set(-5.3, 6.1, 3.8)
  const sky = new HemisphereLight(0xfffaf5, 0xa9bad0, 1.84)
  const rim = new DirectionalLight(0xffe4bd, 1.47)
  rim.position.set(1, 2, -4)
  if (!winter) scene.add(sun, sky, rim)
  const rand = random(6802)
  const pick = (a: number[]) => a[Math.floor(rand() * a.length)]
  const geo = new Blocks(),
    box = geo.box.bind(geo),
    beam = geo.beam.bind(geo)
  const rust = 0x9b5335,
    metal = 0x393e41,
    enamel = 0x315e80,
    leaf = 0x97a43e
  const edge = [0x5786a0, 0x354854, 0x333f44, 0x4c7b9b, rust]
  const wood = winter ? [0x503f3c, 0x645457, 0x494656, 0x565263] : [0x946043, 0xba7545, 0xb27c53, 0xab653c]
  const grass = [0x688541, 0x526d3e, 0x495e32, 0x96a242, 0x81843b]
  // Pressed sheet, folded rim, welded cross, a single pipe and a concrete socket.
  box(0, 0.728, 0, 1.24, 0.059, 1.24, enamel)
  box(0, 0.665, 0, 1.08, 0.065, 0.052, metal)
  box(0, 0.665, 0, 0.052, 0.065, 1.08, metal)
  box(0, 0.623, 0, 0.165, 0.025, 0.165, rust)
  box(0, 0.044, 0, 0.315, 0.094, 0.315, 0x958977)
  for (let i = 0; i < 7; i++) {
    geo.frame(0, 0, (i * Math.PI) / 7)
    box(0, 0.351, 0, 0.11, 0.558, 0.029, i % 3 === 0 ? 0x915837 : 0x694736)
    for (let n = 0; n < 6; n++)
      box(0.056, 0.118 + rand() * 0.45, 0, 0.002, rand() * 0.048, 0.02, pick([rust, 0x523d2d, 0x854d36]))
  }
  for (let side = 0; side < 4; side++) {
    geo.frame(0, 0, (side * Math.PI) / 2)
    box(0, 0.736, 0.62, 1.24, 0.044, 0.009, 0x477495)
    box(0, 0.708, 0.619, 1.227, 0.012, 0.008, 0x332f2c)
    for (let j = 0; j < 85; j++) {
      const x = rand() * 1.23 - 0.615
      box(x, 0.738 + rand() * 0.015, 0.625, rand() * 0.05 + 0.004, 0.004 + rand() * 0.009, 0.002, pick(edge))
      const z = 0.617 - rand() ** 4 * (Math.abs(x) > 0.51 ? 0.094 : 0.037)
      box(x, 0.7585 + rand() * 0.0004, z, 0.004 + rand() * 0.033, 0.001, 0.004 + rand() * 0.007, pick(edge))
    }
    for (const s of [-1, 1]) {
      box(s * 0.599, 0.705, 0.603, 0.041, 0.018, 0.042, rust)
      box(s * 0.485, 0.221, 0.9, 0.047, 0.439, 0.052, 0x4a4b41)
      box(s * 0.485, 0.382, 0.9, 0.059, 0.055, 0.357, 0x383d34)
      box(s * 0.485, 0.028, 0.9, 0.116, 0.048, 0.329, 0x73604b)
    }
    for (let j = 0; j < 3; j++) {
      const z = 0.798 + 0.109 * j
      box(0, 0.424, z, 1.36, 0.043, 0.1, wood[(j + side) % 4])
      for (const s of [-1, 1]) box(s * 0.488, 0.446, z, 0.019, 0.004, 0.019, metal)
      for (let k = 0; k < 15; k++)
        box(rand() * 1.26 - 0.63, 0.4463, z + 0.082 * rand() - 0.04, 0.019 + rand() * 0.1, 0.001, 0.005, pick(wood))
    }
  }
  geo.frame()
  // The top is its own painted surface. The broad shadows are baked once.
  const paint = document.createElement('canvas')
  paint.width = paint.height = 1024
  const ctx = paint.getContext('2d')!
  ctx.fillStyle = '#315e80'
  ctx.fillRect(0, 0, 1024, 1024)
  for (let i = 0; i < 13000; i++) {
    ctx.fillStyle = rand() < 0.5 ? '#cedcc009' : '#120c3108'
    ctx.fillRect(rand() * 1024, rand() * 1024, rand() * 10, rand() * 6)
  }
  for (let i = 0; i < 205; i++) {
    const x = rand() * 1024,
      y = rand() * 1024
    if (x > 175 && x < 850 && y > 152 && y < 890) continue
    ctx.strokeStyle = rand() < 0.5 ? '#96bdd13d' : '#111f3680'
    ctx.lineWidth = 0.6 + rand() * 1.7
    ctx.beginPath()
    ctx.moveTo(x, y)
    ctx.lineTo(x + rand() * 55 - 25, y + rand() * 23 - 12)
    ctx.stroke()
  }
  ctx.strokeStyle = '#99b8c5a6'
  ctx.lineWidth = 1.5
  for (let j = 0; j < 2; j++) {
    ctx.beginPath()
    ctx.moveTo(81, 834 + 29 * j)
    ctx.lineTo(174, 831 + 29 * j)
    ctx.stroke()
    ctx.beginPath()
    ctx.moveTo(112 + j * 29, 806)
    ctx.lineTo(116 + j * 29, 890)
    ctx.stroke()
    ctx.beginPath()
    ctx.moveTo(90, 814 + j * 16)
    ctx.lineTo(106, 829 - j * 16)
    ctx.stroke()
  }
  ctx.beginPath()
  ctx.arc(128, 848, 9, 0, Math.PI * 2)
  ctx.stroke()
  if (winter) {
    ctx.fillStyle = '#061d39a1'
    ctx.fillRect(0, 0, 1024, 1024)
    const light = ctx.createRadialGradient(690, -115, 0, 690, -115, 985)
    light.addColorStop(0, '#ffb96a58')
    light.addColorStop(0.6, '#93b7e409')
    light.addColorStop(1, '#040f272e')
    ctx.fillStyle = light
    ctx.fillRect(0, 0, 1024, 1024)
    for (let i = 0; i < 4; i++) {
      ctx.translate(1024, 0)
      ctx.rotate(Math.PI / 2)
      geo.frame(0, 0, (i * Math.PI) / 2)
      for (let j = 0; j < 320; j++) {
        const x = rand() * 1024,
          d = Math.abs(x - 512) / 512
        ctx.fillStyle = rand() < 0.52 ? '#b4d7f379' : '#ecfaffaf'
        ctx.fillRect(x, rand() ** 3 * (14 + 96 * d ** 9), 1 + rand() * 12, rand() * 5)
      }
      for (const side of [-1, 1]) {
        for (let plank = 0; plank < 3; plank++) {
          const z = 0.798 + 0.109 * plank
          box(side * 0.579, 0.45, z, 0.203, 0.01, 0.095, 0x9fafc9)
          for (let i = 0; i < 25; i++) {
            const x = side * rand() * 0.67
            box(
              x,
              0.449 + rand() * 0.002,
              z + (rand() - 0.5) * 0.084,
              rand() * 0.073 + 0.004,
              0.004 + rand() * 0.006,
              0.009,
              rand() < 0.5 ? 0xabbad3 : 0x7787a7
            )
          }
        }
        for (let nr = 0; nr < 10; nr++) {
          box(
            side * (0.587 + rand() * 0.028),
            0.761,
            0.598 - rand() * 0.082,
            0.026 + rand() * 0.034,
            0.01 + rand() * 0.008,
            0.032,
            0xd3e2f6
          )
          box(
            side * (0.61 + rand() * 0.049),
            0.45,
            0.778 + rand() * 0.27,
            0.083,
            0.012 + rand() * 0.034,
            0.058,
            0xc3d3ee
          )
        }
      }
    }
  }
  const painted = new CanvasTexture(paint)
  painted.anisotropy = 8
  painted.colorSpace = SRGBColorSpace
  const top = new Mesh(new PlaneGeometry(1.237, 1.237), new MeshBasicMaterial({ map: painted }))
  top.rotation.x = -Math.PI / 2
  top.position.y = 0.7579
  scene.add(top)
  if (winter) {
    scene.add(geo.mesh('Winter table'))
    return winterCourt(scene, lite)
  }
  const sunspots = document.createElement('canvas')
  sunspots.width = sunspots.height = 512
  const brush = sunspots.getContext('2d')!
  brush.filter = 'blur(3px)'
  for (let j = 0; j < 24; j++) {
    const x = rand() * 512,
      y = rand() * 512
    brush.fillStyle = x > 100 && x < 412 && y > 125 && y < 378 ? '#c2dbd609' : '#f9eda80e'
    for (let k = 0; k < 42; k++)
      brush.fillRect(x + rand() * 75 - 45, y + rand() * 70 - 40, 9 + rand() * 29, 8 + rand() * 21)
  }
  const dapples = new Mesh(
    new PlaneGeometry(1.2, 1.2),
    new MeshBasicMaterial({ map: new CanvasTexture(sunspots), transparent: true, depthWrite: false })
  )
  dapples.rotation.x = -Math.PI / 2
  dapples.position.y = 0.7596
  scene.add(dapples)

  box(0, -0.106, 0, 70, 0.17, 70, 0x7d843e)
  box(0, -0.042, 0, 16, 0.061, 6.24, 0x8f897e)
  box(0.54, -0.044, -8.6, 2.15, 0.064, 14, 0x949087)
  box(2, -0.051, 8, 2.8, 0.07, 12, 0x918d80)
  box(0, -0.017, 0, 3.13, 0.027, 3.03, 0x78644a)
  for (let i = 0; i < (lite ? 280 : 740); i++) {
    const x = rand() * 14 - 7,
      z = rand() * 12 - 6
    if (Math.abs(x) < 1.53 && Math.abs(z) < 1.5) {
      box(x, 0.001, z, rand() * 0.095, 0.003, 0.034, pick([0x8e7753, 0x88644e, 0x5b4836, 0xc49242, 0x957945]))
    } else if (Math.abs(z) < 3.05 || (x > -0.52 && x < 1.6)) {
      box(
        x,
        -0.009,
        z,
        0.04 + rand() * 0.33,
        0.002,
        0.025 + rand() * 0.118,
        pick([0x68696a, 0x858078, 0x86817b, 0x968878, 0xaba091])
      )
    } else box(x, 0.012, z, 0.04, 0.05 + rand() * 0.148, 0.083, pick(grass))
  }
  for (let j = 0; j < 14; j++) {
    const x = rand() * 11 - 5.5,
      z = rand() * 5.4 - 2.7
    for (let k = 0; k < 10; k++)
      box(x + k * 0.056, -0.006, z + Math.sin(k * 1.4) * 0.03 + k * 0.034, 0.062, 0.003, 0.027, 0x524f4c)
  }
  for (const s of [-1, 1])
    for (let i = -16; i < 16; i++) {
      if ((s === -1 && i >= -1 && i <= 3) || (s === 1 && i >= 1 && i <= 6)) continue
      box(i * 0.52, 0.028, s * 3.12, 0.51, 0.134, 0.138, pick([0xc3b89e, 0xa9a493, 0xd4c9a8]))
    }
  // Hard contact shadows below the table and seating, and scattered cool shade.
  for (let i = 0; i < 44; i++) {
    const x = rand() * 3 - 1.5,
      z = rand() * 2.68 - 1.34
    box(x, 0.002, z, rand() * 0.57, 0.001, rand() * 0.48, pick([0x63533f, 0x72583d, 0x56493d]))
  }
  for (let j = 0; j < 4; j++) {
    geo.frame(0, 0, (j * Math.PI) / 2)
    box(0, 0.003, 0.897, 1.31, 0.001, 0.27, 0x53463a)
  }
  geo.frame()

  function house(x: number, z: number, angle: number, hue: number) {
    geo.frame(x, z, angle)
    box(0, 7.23, -3.15, 32, 14.46, 6.2, 0x807b70)
    for (let i = -5; i <= 5; i++)
      for (let floor = 0; floor < 5; floor++) {
        const dx = i * 2.9,
          y = 1.62 + floor * 2.81
        const light = floor === 0 ? 0.64 : floor === 1 ? 0.9 : 1.09
        const frame = pick([0xeee7d2, 0xd8d1b6, 0xe1ded2, 0xb2a58e])
        const sky = pick([0x8db0bf, 0x668694, 0x708796, 0x527280, 0x5c6e71, 0x203b47, 0x38596b])
        box(dx, y, 0, 2.866, 2.775, 0.113, hue, light)
        if (i === 0 && floor === 0) continue
        const balcony = i % 3 !== 0 && floor > 0
        box(dx, y, 0.08, 1.81, 1.744, 0.125, 0x696b63, light)
        box(dx, y, 0.154, 1.662, 1.606, 0.079, frame, light)
        box(dx, y, 0.209, 1.52, 1.459, 0.056, sky, light)
        box(dx - 0.224, y, 0.248, 0.057, 1.51, 0.053, frame)
        if (!lite || !balcony) {
          box(dx, y - 0.829, 0.215, 1.821, 0.077, 0.32, frame)
          box(dx - 0.495, y + 0.345, 0.253, 0.516, 0.064, 0.059, frame)
          if (rand() < 0.4) box(dx + 0.44, y, 0.244, 0.36, 1.435, 0.02, pick([0xa89b8a, 0xa3a59b, 0xb3b6af]))
          if (rand() < 0.42) box(dx - 0.486, y + 0.562, 0.246, 0.47, 0.302, 0.044, 0x293f47)
        }
        if (balcony) {
          const color = pick([0x70888a, 0xb48b60, 0xe0cfa8, 0x979e87, 0x628982, 0xb6b8a6, 0x909795])
          box(dx, y - 1.097, 0.61, 2.61, 0.146, 1.21, 0x978e7a)
          box(dx, y - 0.628, 1.144, 2.45, 0.86, 0.116, color, light)
          box(dx, y - 0.168, 1.156, 2.52, 0.069, 0.118, metal)
          for (const s of [-1, 1]) box(dx + s * 1.19, y - 0.651, 0.62, 0.094, 0.871, 1.02, color)
          if (rand() < 0.62) {
            box(dx, y + 0.561, 1.105, 2.476, 1.369, 0.08, sky, 0.9)
            for (let k = -2; k <= 2; k++) box(dx + k * 0.608, y + 0.549, 1.183, 0.049, 1.463, 0.066, frame)
            box(dx, y + 1.262, 1.074, 2.59, 0.131, 0.45, frame)
            box(dx, y - 0.075, 1.171, 2.495, 0.1, 0.087, frame)
          } else if (!lite) {
            for (let j = 0; j < 2; j++) {
              box(dx + 0.487 + j * 0.356, y - 0.063, 1.145, 0.307, 0.163, 0.262, 0x9f4f33)
              box(dx + 0.487 + j * 0.356, y + 0.056, 1.145, 0.38, 0.145, 0.32, 0x506323)
            }
          }
        }
      }
    box(0, 14.478, 0, 32.4, 0.33, 0.352, 0x786c5e)
    box(0, 0.2, 0.04, 32, 0.46, 0.133, 0x655e52)
    box(0, 1.31, 0.11, 2.34, 2.626, 0.33, 0x534839)
    box(0, 1.233, 0.316, 1.92, 2.475, 0.11, 0x22544d)
    box(-0.141, 1.206, 0.39, 0.057, 2.401, 0.048, 0x102e2a)
    box(0.057, 1.323, 0.442, 0.068, 0.361, 0.081, 0xbaa86b)
    box(0, 2.728, 0.902, 3.44, 0.282, 2.24, 0x918772)
    box(0, 2.533, 0.928, 0.58, 0.101, 0.355, 0xffdc90)
    box(1.75, 1.889, 0.149, 0.689, 0.45, 0.082, 0x1f5868)
    for (let j = 0; j < 3; j++) box(0, 0.061 + j * 0.131, 1.654 - j * 0.389, 2.9, 0.127, 0.423, 0x8a8172)
    for (const s of [-1, 1]) box(s * 4.3, 7.078, 0.172, 0.143, 14.2, 0.135, 0x786554)
    geo.frame()
  }
  house(0.62, -13, 0, 0xd2c3a7)
  house(-16, 1, Math.PI / 2, 0xc2b6a2)
  house(3, 18, Math.PI, 0xe2be91)

  // Row of garages and a parked boxy saloon.
  for (let j = -3; j <= 3; j++) {
    const z = j * 3.7
    box(14, 1.48, z, 4, 3, 3.65, 0xac9f87)
    box(11.9, 1.328, z, 0.23, 2.67, 3.326, pick([0x46656b, 0x7e4935, 0x416055, 0x606d73]))
    box(11.749, 1.31, z, 0.066, 2.62, 0.039, 0x333538)
    box(11.718, 1.189, z, 0.113, 0.226, 0.389, metal)
    box(13.71, 3.07, z, 4.817, 0.18, 3.72, 0x786b59)
  }
  geo.frame(8.5, -1.7, -1.36)
  box(0, 0.589, 0, 1.754, 0.633, 4.14, 0xb7562b)
  box(0, 1.14, -0.207, 1.6, 0.623, 2.538, 0x47616d)
  box(0, 1.464, -0.203, 1.673, 0.129, 2.601, 0xc65f2e)
  box(0, 0.434, 2.099, 1.837, 0.168, 0.104, 0xb1b5a8)
  box(0, 0.693, 2.093, 0.924, 0.28, 0.069, metal)
  for (const s of [-1, 1]) {
    box(s * 0.675, 0.72, 2.118, 0.341, 0.23, 0.09, 0xffe6b6)
    for (const n of [-1, 1]) {
      box(s * 0.809, 1.149, n * 1.238 - 0.216, 0.073, 0.602, 0.062, 0xa7582e)
      box(s * 0.803, 0.334, n * 1.339, 0.332, 0.628, 0.689, 0x2d2928)
      box(s * 0.974, 0.334, n * 1.339, 0.019, 0.351, 0.402, 0xb3afa1)
    }
    box(s * 0.794, 1.121, -0.152, 0.085, 0.615, 0.108, 0xa95930)
  }
  // Playground and washing lines.
  geo.frame(-3.64, -5.51, -0.16)
  for (const s of [-1, 1]) {
    for (const z of [-1, 1]) beam([s * 1.435, 0.05, z * 0.87], [s * 1.435, 2.57, 0], 0.089, 0x367e82)
    box(s * 0.782, 0.478, 0, 0.753, 0.105, 0.38, 0xc67332)
    for (const n of [-1, 1]) box(s * 0.782 + n * 0.327, 1.541, 0, 0.026, 2.129, 0.026, metal)
  }
  box(0, 2.574, 0, 3.067, 0.106, 0.113, 0xbc4d36)
  geo.frame(3.54, -5.182, 0.23)
  box(0, 0.048, 0, 3.037, 0.116, 2.824, 0xdab576)
  for (const s of [-1, 1]) {
    box(0, 0.154, s * 1.43, 3.187, 0.302, 0.13, 0x518186)
    box(s * 1.54, 0.154, 0, 0.124, 0.301, 2.92, 0xc7693d)
  }
  box(0, 1.128, 0, 0.135, 2.226, 0.145, 0xd5a358)
  for (let i = 0; i < 6; i++)
    box(0, 2.09 + i * 0.105, 0, 2.39 - i * 0.38, 0.116, 2.36 - i * 0.38, i === 0 ? 0xf9c050 : 0xc94827)
  geo.frame(-4.98, 5.013, 0.32)
  for (const s of [-1, 1]) box(s * 1.33, 1.112, 0, 0.076, 2.28, 0.074, 0x4d8078)
  for (let j = 0; j < 2; j++) box(0, 1.428 + j * 0.802, 0, 2.71, 0.075, 0.075, 0x447c76)
  for (let i = -3; i <= 3; i++)
    for (const s of [-1, 1]) {
      beam([i * 0.367, 1.448, 0], [i * 0.367 + s * 0.185, 1.835, 0], 0.039, 0x4d8078)
      beam([i * 0.367, 2.212, 0], [i * 0.367 + s * 0.185, 1.835, 0], 0.039, 0x4d8078)
    }
  geo.frame(1.46, 7.58, 0.08)
  for (let i = 0; i < 3; i++) {
    box(i * 4.5 - 4.5, 1.34, 0, 0.092, 2.68, 0.092, 0x466b69)
    box(i * 4.5 - 4.5, 2.56, 0, 0.103, 0.119, 1.46, 0x426b65)
  }
  for (const j of [-1, 1]) {
    box(0, 2.508, j * 0.611, 9.12, 0.022, 0.022, 0x453e34)
    for (let i = 0; i < 8; i++) {
      const x = -4 + i * 1.134,
        len = 0.65 + rand() * 0.99
      box(x, 2.54 - len * 0.5, j * 0.611, 0.91, len, 0.04, pick([0xfbe4c2, 0xa55443, 0x426b84, 0xeee4d0, 0xdebe8b]))
      for (const s of [-1, 1]) box(x + s * 0.38, 2.536, j * 0.628, 0.037, 0.119, 0.047, wood[1])
    }
  }
  geo.frame()
  for (let j = 0; j < 3; j++) box(-7.12 + j * 1.62, 1.35, 1.58, 0.094, 2.71, 0.094, 0x396c62)
  box(-5.5, 2.69, 1.58, 3.37, 0.085, 0.086, 0x914937)

  const crown = new Blocks()
  function tree(x: number, z: number, height: number, main = false) {
    const w = main ? 0.493 : 0.277
    const bark = pick([0x574633, 0x634b36, 0x584438])
    box(x, height * 0.32, z, w, height * 0.64, w, bark)
    if (main) {
      for (let i = 0; i < 19; i++) {
        const a = (i / 19) * Math.PI * 2
        geo.frame(x, z, a)
        box(0, 1.72, 0.23, 0.098, 3.445, 0.1, pick([0x55422e, 0x69523c, 0x473726]))
        if (i % 3 === 0) beam([0, 0.367, 0.2], [0, 0.018, 0.72 + rand() * 0.36], 0.125, bark)
      }
      geo.frame()
    } else box(x, 0.488, z, w + 0.023, 1.017, w + 0.02, 0xcfc6ab)
    const n = main ? 14 : 7
    for (let j = 0; j < n; j++) {
      const a = (j / n) * 6.28,
        r = main ? 1.32 + rand() * 1.65 : 1.5 * rand()
      const X = x + Math.sin(a) * r,
        Z = z + Math.cos(a) * r
      const Y = main ? 3.5 + rand() * 2.24 : height * (0.73 + rand() * 0.36)
      if (main) beam([x, 2.22 + rand() * 0.71, z], [X, Y, Z], 0.176, bark)
      const palette = j % 3 === 0 ? [0x566924, 0x68792f, leaf, 0xa9ae42] : [0x2e492f, 0x496a38, 0x829440, 0xb7b442]
      const count = main ? 56 : lite ? 11 : 24
      for (let k = 0; k < count; k++) {
        const w = k < 3 ? 1.62 : 0.267 + rand() * 0.662
        const rise = rand() - 0.5
        const x = X + (rand() - 0.5) * 2.12
        const z = Z + (rand() - 0.5) * 2.08
        const shade = palette[Math.min(3, Math.floor((rise + 0.5) * 3 + rand()))]
        // The lobby camera sits inside the linden. Skip only its leaves after
        // sampling them so the seeded courtyard beyond the table stays identical.
        if (main && overhead) continue
        crown.box(x, Y + rise * 2.03, z, w, w * 0.84, w, shade, main ? 0.78 : 1)
      }
    }
  }
  tree(-1.39, 1.357, 5.2, true)
  for (const [x, z, h] of [
    [-8, -7, 7],
    [6, -8, 6],
    [-10, 7, 9],
    [8, 6, 5],
    [-3, 9, 7],
    [11, -8, 8],
    [9, 13, 9],
    [-8, -2, 7],
    [-10, 2, 6],
    [4, 10, 7],
    [-4, -11, 6],
  ])
    tree(x, z, h)
  for (let j = 0; j < 75; j++) {
    const x = rand() * 22 - 11,
      z = rand() * 23 - 11
    if (Math.abs(z) < 3.6 || Math.abs(x) < 2) continue
    const h = 0.28 + rand() * 0.64
    box(x, h * 0.48, z, 0.74, h, 0.55, pick(grass))
    box(x + 0.35, h * 0.34, z + 0.23, 0.55, h * 0.61, 0.63, pick(grass))
    box(x, h * 0.81, z, 0.54, h * 0.56, 0.49, leaf)
  }
  scene.add(geo.mesh('Courtyard'))
  const foliage = crown.mesh('Linden')
  scene.add(foliage)
  const leaves = new Group()
  const drift = new Blocks()
  for (let i = 0; i < 13; i++)
    drift.box(rand() * 8 - 4, rand() * 3.24, rand() * 9 - 4, 0.04, 0.013, 0.032, pick([leaf, 0xd0a241, 0x998432]))
  leaves.add(drift.mesh('Leaves'))
  scene.add(leaves)
  function wind(t: number) {
    foliage.position.x = Math.sin(t * 0.85) * 0.026
    dapples.position.x = Math.sin(t * 0.94) * 0.012
    dapples.position.z = Math.cos(t * 1.1) * 0.01
    leaves.position.set(Math.sin(t * 0.74) * 0.32, -((t * 0.14) % 3.3), Math.cos(t * 0.8) * 0.16)
  }
  return { scene, wind }
}
