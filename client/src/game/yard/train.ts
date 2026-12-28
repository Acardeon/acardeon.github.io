import * as T from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import { Blocks, random } from './mesh.js'
import { instruments, supper } from './trainProps.js'

// +X faces the corridor, -X the window. The train moves along the Z axis.
const pi = Math.PI
type Paint = CanvasRenderingContext2D
function texture(w: number, h: number, draw: (ctx: Paint) => void) {
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  draw(canvas.getContext('2d')!)
  const map = new T.CanvasTexture(canvas)
  map.colorSpace = T.SRGBColorSpace
  map.anisotropy = 4
  return map
}
function panel(
  root: T.Object3D,
  mat: T.Material,
  x: number,
  y: number,
  z: number,
  width: number,
  height: number,
  yaw = 0,
  tilt = 0
) {
  const m = new T.Mesh(new T.PlaneGeometry(width, height), mat)
  m.position.set(x, y, z)
  m.rotation.set(tilt, yaw, 0, 'YXZ')
  root.add(m)
  return m
}
function grain(ctx: Paint, rand: () => number) {
  for (let i = 0; i < 5200; i++) {
    ctx.fillStyle = rand() < 0.48 ? '#200b0860' : '#f6bc7622'
    ctx.fillRect(rand() * ctx.canvas.width, rand() * ctx.canvas.height, 0.4 + rand() * 1.6, rand() ** 2 * 137 + 3)
  }
}
function pool(ctx: Paint, x: number, y: number, r: number, color: string) {
  const g = ctx.createRadialGradient(x, y, 0, x, y, r)
  g.addColorStop(0, color)
  g.addColorStop(1, color.slice(0, 7) + '00')
  ctx.fillStyle = g
  ctx.fillRect(x - r, y - r, 2 * r, 2 * r)
}
function upholstery(
  root: T.Object3D,
  color: number,
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  d: number,
  radius: number
) {
  const part = new T.Mesh(
    new RoundedBoxGeometry(w, h, d, 1, radius),
    new T.MeshPhongMaterial({ color, shininess: 16, specular: 0x231718 })
  )
  part.position.set(x, y, z)
  root.add(part)
  return part
}
function tabletop(scene: T.Scene, rand: () => number) {
  const frame = new Blocks()
  for (const x of [-0.88, 0.88]) {
    frame.box(x, 0.355, 0, 0.072, 0.71, 0.088, 0x514537)
    frame.box(x, 0.056, 0, 0.105, 0.05, 0.64, 0x756557)
    frame.box(x, 0.679, 0, 0.114, 0.052, 0.96, 0x4f4239)
  }
  scene.add(frame.mesh('Folding supports'))
  upholstery(scene, 0x554339, 0, 0.709, 0, 2.184, 0.064, 1.353, 0.026)
  upholstery(scene, 0xb09772, 0, 0.738, 0, 2.188, 0.032, 1.36, 0.016)
  upholstery(scene, 0x634436, 0, 0.751, 0, 2.17, 0.012, 1.342, 0.006)
  const map = texture(1280, 790, (c) => {
    const tint = c.createLinearGradient(0, 0, 1280, 280)
    tint.addColorStop(0, '#796258')
    tint.addColorStop(0.33, '#83533a')
    tint.addColorStop(0.74, '#764831')
    tint.addColorStop(1, '#563427')
    c.fillStyle = tint
    c.fillRect(0, 0, 1280, 790)
    for (let i = 0; i < 16000; i++) {
      c.fillStyle = rand() < 0.52 ? '#ffd49512' : '#21080722'
      c.fillRect(rand() * 1280, rand() * 790, rand() ** 3 * 108 + 1, rand() * 2)
    }
    pool(c, 185, 390, 430, '#a0bfe745')
    for (const z of [235, 555]) pool(c, 95, z, 156, '#260d0aee')
    for (const x of [248, 1032])
      for (const y of [20, 770]) {
        pool(c, x, y, 220, '#2a0d0891')
        pool(c, x - 85, y, 160, '#f596302f')
      }
    for (const inset of [12, 16, 30, 34]) {
      c.lineWidth = inset % 3 === 0 ? 2 : 1
      c.strokeStyle = '#e6b07592'
      c.strokeRect(inset, inset, 1280 - 2 * inset, 790 - 2 * inset)
    }
    for (let j = 0; j < 4; j++) {
      const len = j % 2 ? 790 : 1280
      for (let x = 45; x < len - 34; x += 17) {
        c.save()
        c.translate(x, 23)
        c.rotate(pi / 4)
        c.fillStyle = '#edb36f7a'
        c.fillRect(-3, -3, 6, 6)
        c.restore()
      }
      c.translate(len, 0)
      c.rotate(pi / 2)
    }
  })
  panel(scene, new T.MeshBasicMaterial({ map }), 0, 0.7575, 0, 2.16, 1.332, 0, -pi / 2)
}
function curtains(scene: T.Scene, rand: () => number) {
  const lace = texture(192, 512, (c) => {
    c.fillStyle = '#cfbfa7'
    c.fillRect(0, 0, 192, 512)
    for (let j = -1; j < 10; j++)
      for (let i = 0; i < 4; i++) {
        c.save()
        c.translate(24 + 48 * i, (j + 0.5 * (i % 2)) * 61)
        for (let k = 0; k < 4; k++) {
          c.rotate(pi * 0.5)
          c.beginPath()
          c.ellipse(0, 10, 4, 9, 0, 0, 2 * pi)
          c.strokeStyle = '#ffefd6bd'
          c.lineWidth = 2
          c.stroke()
          c.fillStyle = '#815a542d'
          c.fill()
        }
        c.restore()
      }
    c.fillStyle = '#fff5dc'
    for (const y of [8, 14, 491, 498, 503]) c.fillRect(0, y, 192, 3)
    for (let i = 0; i < 5500; i++) {
      c.fillStyle = rand() > 0.5 ? '#67322224' : '#fafad550'
      c.fillRect(rand() * 192, rand() * 512, 1, 3)
    }
  })
  for (const s of [-1, 1]) {
    const cloth = new T.PlaneGeometry(1, 1, 44, 10)
    const p = cloth.attributes.position
    for (let i = 0; i < p.count; i++) {
      const u = p.getX(i) + 0.5,
        v = 0.5 - p.getY(i)
      const wave = Math.cos(u * pi * 10 + 0.56 * v)
      p.setXYZ(
        i,
        -1.258 + 0.024 * wave - 0.024 * v * v,
        1.927 - 1.159 * v + 0.013 * wave * v,
        s * (0.676 + 0.098 * v + u * (0.29 + 0.077 * v))
      )
    }
    cloth.computeVertexNormals()
    const curtain = new T.Mesh(cloth, new T.MeshLambertMaterial({ map: lace, side: T.DoubleSide }))
    curtain.name = 'Embroidered curtain'
    scene.add(curtain)
  }
}

function windowFrame(scene: T.Scene, rand: () => number) {
  const contour = (w: number, h: number, r: number) => {
    const a = w / 2,
      b = h / 2
    const path = new T.Shape()
    path.moveTo(-a + r, -b)
    path.lineTo(a - r, -b)
    path.quadraticCurveTo(a, -b, a, -b + r)
    path.lineTo(a, b - r)
    path.quadraticCurveTo(a, b, a - r, b)
    path.lineTo(-a + r, b)
    path.quadraticCurveTo(-a, b, -a, b - r)
    path.lineTo(-a, -b + r)
    path.quadraticCurveTo(-a, -b, -a + r, -b)
    return path
  }
  for (const [w, h, r, border, x, color] of [
    [2.03, 1.42, 0.04, 0.055, -1.373, 0x694430],
    [1.97, 1.36, 0.137, 0.051, -1.357, 0x372721],
    [1.907, 1.297, 0.113, 0.044, -1.345, 0xa89576],
    [1.89, 1.28, 0.101, 0.039, -1.338, 0x433d39],
    [1.85, 1.24, 0.088, 0.034, -1.328, 0x15161e],
    [1.8, 1.19, 0.079, 0.014, -1.321, 0x73777b],
  ]) {
    const shape = contour(w, h, r)
    shape.holes.push(contour(w - 2 * border, h - 2 * border, Math.max(0.017, r - border)))
    const rail = new T.Mesh(new T.ShapeGeometry(shape), new T.MeshPhongMaterial({ color, shininess: 44 }))
    rail.rotation.y = pi / 2
    rail.position.set(x, 1.435, 0)
    scene.add(rail)
  }
  const frost = texture(896, 576, (c) => {
    c.fillStyle = '#a1ccfd0b'
    c.fillRect(0, 0, 896, 576)
    for (let i = 0; i < 15500; i++) {
      const x = rand() * 896,
        y = rand() * 576
      const d = Math.min(x, 896 - x, y, 576 - y)
      if (d > 20 + rand() ** 5 * 50 && rand() > 0.046) continue
      c.fillStyle = d < 37 ? '#bed8ec72' : '#f1f3fc38'
      c.fillRect(x, y, rand() * 2 + 1, rand() * 2.9 + 1)
    }
    for (const x of [130, 685]) {
      pool(c, x + 40, 185, 76, '#ffc07924')
      c.fillStyle = '#ffcf8922'
      c.fillRect(x, 182, 78, 6)
    }
  })
  panel(
    scene,
    new T.MeshBasicMaterial({ map: frost, transparent: true, depthWrite: false }),
    -1.317,
    1.435,
    0,
    1.78,
    1.17,
    pi / 2
  )
  curtains(scene, rand)
}

function interior(scene: T.Scene, glow: T.SpriteMaterial, rand: () => number) {
  const blocks = new Blocks(),
    box = blocks.box.bind(blocks)
  const brass = 0xb08a52,
    iron = 0x423935,
    trim = 0x39211b
  const wood = texture(640, 512, (c) => {
    const g = c.createLinearGradient(0, 0, 0, 512)
    for (const [t, col] of [
      [0, '#261813'],
      [0.3, '#603721'],
      [0.55, '#865136'],
      [1, '#381e16'],
    ] as const)
      g.addColorStop(t, col)
    c.fillStyle = g
    c.fillRect(0, 0, 640, 512)
    for (let i = 0; i < 8; i++) {
      c.fillStyle = '#27110f'
      c.fillRect(i * 80, 0, 3, 512)
      c.fillStyle = '#a16f4d'
      c.fillRect(i * 80 + 3, 0, 1, 512)
    }
    grain(c, rand)
    pool(c, 115, 217, 174, '#ffb74e60')
    pool(c, 534, 217, 159, '#ffb74e52')
  })
  const veneer = new T.MeshLambertMaterial({ map: wood })
  box(0.19, -0.045, 0, 3.21, 0.09, 2.8, 0x312426)
  box(0.19, 2.525, 0, 3.21, 0.07, 2.8, 0x978673)
  for (const s of [-1, 1]) {
    box(0.19, 2.43, 0.57 * s, 3.22, 0.13, 0.115, 0xaf9270)
    box(0.19, 2.369, 0.57 * s, 3.22, 0.018, 0.118, trim)
    panel(scene, veneer, 0.19, 1.25, 1.36 * s, 3.22, 2.5, s === 1 ? pi : 0)
    box(0.19, 1.005, 1.335 * s, 3.19, 0.046, 0.045, trim)
    box(0.19, 0.217, 1.053 * s, 3.17, 0.43, 0.57, 0x46241f)
    box(0.19, 0.35, 0.777 * s, 3.16, 0.031, 0.023, brass)
    upholstery(scene, 0x682f2a, 0.19, 0.405, 1.045 * s, 3.16, 0.092, 0.606, 0.034)
    upholstery(scene, 0x522727, 0.19, 0.779, 1.263 * s, 3.17, 0.697, 0.156, 0.06)
    for (const y of [0.44, 1.086, 1.745])
      box(0.19, y, s * (y < 0.5 ? 0.748 : y > 1.5 ? 0.777 : 1.188), 3.12, 0.009, 0.009, 0xb47651)
    for (let i = 0; i < 9; i++) {
      const x = -1.24 + i * 0.354
      box(x, 0.782, 1.183 * s, 0.009, 0.584, 0.006, 0x402022)
      for (const y of [0.66, 0.91]) box(x + 0.174, y, 1.18 * s, 0.026, 0.026, 0.014, 0x351b1b)
    }
    upholstery(scene, 0x5d2c24, 0.19, 1.812, 1.052 * s, 3.15, 0.167, 0.625, 0.041)
    box(0.19, 1.732, 1.051 * s, 3.11, 0.02, 0.57, 0x77503a)
    upholstery(scene, 0xbaafa1, 0.03, 1.966, 1.086 * s, 2.784, 0.147, 0.48, 0.054)
    upholstery(scene, 0xeee3d1, -0.971, 2.083, 1.08 * s, 0.569, 0.173, 0.404, 0.081).rotation.z = 0.082
    for (const x of [-0.745, 1.092]) {
      box(x, 1.83, 0.736 * s, 0.039, 0.194, 0.015, brass)
      box(x, 1.83, 0.726 * s, 0.017, 0.106, 0.009, trim)
      box(x, 2.11, 1.012 * s, 0.022, 0.508, 0.024, iron)
    }
    box(0.17, 2.28, 1.01 * s, 2.08, 0.03, 0.03, brass)
    for (const x of [-0.98, 1.245]) {
      box(x, 1.421, s * 1.308, 0.29, 0.135, 0.099, iron)
      box(x, 1.421, s * 1.25, 0.236, 0.093, 0.027, brass)
      panel(scene, new T.MeshBasicMaterial({ color: 0xffe6aa }), x, 1.421, s * 1.231, 0.2, 0.064, s === 1 ? pi : 0)
      for (const y of [1.4, 1.44]) box(x, y, s * 1.227, 0.207, 0.005, 0.006, 0x97633b)
      const lamp = new T.Sprite(glow)
      lamp.position.set(x, 1.422, s * 1.196)
      lamp.scale.set(0.74, 0.57, 1)
      scene.add(lamp)
    }
    for (const x of [-0.35, 0.58]) box(x, 1.394, 1.299 * s, 0.022, 0.305, 0.053, brass)
    for (const y of [1.248, 1.541]) box(0.115, y, 1.282 * s, 0.954, 0.016, 0.018, brass)
    for (let k = 0; k < 13; k++)
      for (const dir of [-1, 1]) {
        const x = -0.35 + k * 0.0775
        const end = Math.min(0.175, dir > 0 ? 0.58 - x : x + 0.35)
        if (end > 0)
          blocks.beam([x, 1.25, 1.285 * s], [x + dir * end, 1.25 + 1.66 * end, 1.285 * s], 0.007, 0x412b20, 0.008)
      }
    box(-1.415, 1.25, s * 1.126, 0.077, 2.51, 0.504, 0x563323)
    box(-1.352, 1.25, s * 1.069, 0.052, 2.51, 0.035, trim)
    box(-1.273, 1.956, s * 0.879, 0.02, 0.019, 0.493, brass)
    for (let i = 0; i < 8; i++) box(-1.258, 1.94, s * (0.689 + 0.04 * i), 0.015, 0.043, 0.012, brass)
  }
  box(-1.415, 0.434, 0, 0.077, 0.868, 1.82, 0x593b2d)
  box(-1.415, 2.244, 0, 0.077, 0.51, 1.82, 0x4c3021)
  box(-1.336, 0.714, 0, 0.086, 0.049, 2.061, trim)
  box(-1.307, 0.74, 0, 0.074, 0.009, 2.06, brass)
  box(-1.291, 2.054, 0, 0.053, 0.073, 0.281, iron)
  box(-1.252, 2.044, 0, 0.035, 0.031, 0.213, brass)
  // The door slides inside the partition, leaving a one-metre clear aisle.
  for (const sign of [-1, 1]) {
    panel(scene, veneer, 1.77, 1.25, sign * .935, .87, 2.5, -pi / 2)
    box(1.784, 1.064, sign * .524, .144, 2.128, .048, trim)
    box(1.706, 1.067, sign * .534, .015, 2.134, .011, brass)
  }
  panel(scene, veneer, 1.77, 2.31, 0, 1, .38, -pi / 2)
  box(1.784, 2.148, 0, .144, .056, 1.104, trim)
  box(1.71, 2.148, 0, .012, .012, 1.098, brass)
  box(1.795, .004, 0, .152, .008, 1.002, brass)
  const leaf = new Blocks()
  leaf.box(1.812, 1.08, 0, .047, 2.16, 1.044, 0x69412a)
  leaf.box(1.783, 1.52, 0, .011, .814, .777, brass)
  leaf.box(1.774, 1.52, 0, .009, .769, .731, 0x263346)
  for (const z of [-.286, -.143, 0, .143, .286]) leaf.box(1.764, 1.52, z, .011, .767, .008, 0x968164)
  leaf.box(1.785, .974, .414, .015, .282, .043, brass)
  leaf.box(1.773, .974, .414, .013, .144, .031, iron)
  leaf.box(1.785, .514, 0, .013, .643, .766, 0x4e2f23)
  for (const z of [-.101, .101]) leaf.box(1.785, 2.032, z, .012, .113, .025, brass)
  const door = leaf.mesh('Sliding door')
  door.position.x = .018 // The handle must clear the veneer as the door slides.
  scene.add(door)
  scene.add(blocks.mesh('Sleeper compartment'))
  windowFrame(scene, rand)
  tabletop(scene, rand)
  instruments(scene)
  return door
}

function corridor(root: T.Group) {
  const b = new Blocks()
  const bronze = 0xc49962, trim = 0x403136
  b.box(2.42, -.055, 0, 1.28, .11, 17, trim)
  b.box(2.42, .003, 0, .93, .006, 17, 0x294059)
  b.box(2.42, 2.45, 0, 1.28, .1, 17, 0xd8c6ab)
  for (const s of [-1, 1]) {
    b.box(1.927, 1.2, s * 4.52, .11, 2.4, 8, 0x795442)
    for (const dx of [.397, .424]) b.box(2.42 + dx * s, .007, 0, .009, .002, 17, bronze)
    b.box(2.42 + s * .47, 2.37, 0, .04, .09, 17, bronze)
    b.box(2.42, 1.2, s * 8.44, 1.28, 2.4, .1, 0x705048)
  }
  b.box(3.043, .392, 0, .108, .784, 17, 0x90654b)
  b.box(3.043, 2.239, 0, .108, .398, 17, 0xae855e)
  b.box(2.978, .092, 0, .037, .184, 17, trim)
  for (let j = -4; j <= 4; j++) {
    const z = j * 1.86
    for (const h of [.81, 2.02]) {
      b.box(3.022, h, z, .14, .061, 1.86, trim)
      b.box(2.973, h, z, .075, .017, 1.86, bronze)
    }
    b.box(3.026, 1.407, z + .93, .114, 1.224, .123, 0xb18a61)
    b.box(3.02, 1.407, z + .93, .128, 1.224, .191, trim)
    b.box(2.947, 1.407, z + .93, .022, 1.24, .083, bronze)
    b.box(2.915, .94, z + .93, .163, .042, .046, trim)
    b.box(2.416, 2.367, z, .32, .073, 1.297, trim)
    b.box(2.416, 2.322, z, .243, .021, 1.23, 0xfff0cc)
  }
  for (let j = -21; j <= 21; j++) b.box(2.981, .433, j * .39, .02, .512, .013, 0x73402b)
  b.box(2.936, .781, 0, .167, .046, 17, 0x533f39)
  b.box(2.831, .94, 0, .038, .038, 17, bronze)
  root.add(b.mesh('Carpet, windows and brass handrail'))
}

// Each layer travels at the same speed as the view from the compartment.
// The corridor's windows face the open, snow-covered side of the tracks.
function fields(
  root: T.Group,
  rand: () => number,
  repeat: (section: T.Group, length: number, root: T.Object3D) => void,
  lite: boolean
) {
  const sky = texture(1536, 384, (c) => {
    const g = c.createLinearGradient(0, 0, 0, 384)
    g.addColorStop(0, '#112037')
    g.addColorStop(.64, '#4e6d91')
    g.addColorStop(.85, '#a68d98')
    g.addColorStop(1, '#ffc999')
    c.fillStyle = g
    c.fillRect(0, 0, 1536, 384)
    for (let i = 0; i < 630; i++) {
      const x = rand() * 1536, y = 110 + rand() * 250
      c.fillStyle = i % 3 === 1 ? '#33456917' : '#f7b98410'
      c.beginPath()
      c.ellipse(x, y, 13 + 190 * rand(), 3 * rand(), 0, 0, 2 * pi)
      c.fill()
    }
    for (let x = 0; x < 1536; x++) {
      const y = 362 + Math.sin(x / 54) * 5 + Math.cos(x / 31) * 3 - rand() * 3
      c.fillStyle = '#565976'
      c.fillRect(x, y, 1, 42)
      c.fillStyle = '#384866'
      c.fillRect(x, 373 + Math.sin(x / 23) * 3 - rand() * 5, 1, 21)
      if (rand() > .955) {
        c.fillStyle = '#ffc079'
        c.fillRect(x, 378 - rand() * 4, 1.7, 1.6)
      }
    }
  })
  panel(root, new T.MeshBasicMaterial({ map: sky, fog: false }), 87, 30.65, 0, 350, 64, -pi / 2)
  panel(root, new T.MeshBasicMaterial({ color: 0x94aacc }), 45, -1.34, 0, 85, 350, 0, -pi / 2)

  const meadow = new T.Group()
  const snow = texture(512, 768, (c) => {
    const g = c.createLinearGradient(0, 0, 512, 0)
    g.addColorStop(0, '#657d9c')
    g.addColorStop(.51, '#a8bed6')
    g.addColorStop(1, '#d6c3be')
    c.fillStyle = g
    c.fillRect(0, 0, 512, 768)
    for (let i = 0; i < 80; i++) {
      const x = 18 + i * 6
      c.strokeStyle = i % 11 === 0 ? '#3d587d66' : '#44567725'
      c.lineWidth = i % 11 === 0 ? 2 : 1
      c.beginPath()
      for (let j = 0; j <= 768; j += 12) {
        const bend = Math.sin(j * pi / 384) * 13 + Math.cos(j * pi / 96) * 2
        c.lineTo(x + bend, j)
      }
      c.stroke()
    }
  })
  panel(meadow, new T.MeshBasicMaterial({ map: snow }), 39, -1.32, 0, 72, 96, 0, -pi / 2)
  repeat(meadow, 96, root)

  for (const far of [true, false]) {
    const grove = new T.Group()
    const trees = texture(lite ? 1024 : 2048, 256, (c) => {
      c.scale(c.canvas.width / 2048, 1)
      for (let i = 0; i < (far ? 86 : 11); i++) {
        const h = (far ? 46 : 84) + rand() * (far ? 114 : 144)
        c.fillStyle = far ? '#354466' : '#22364d'
        const x = 56 + rand() * 1936
        c.fillRect(x - 3, 256 - h, 6, h)
        for (let k = 1; k < 15; k++) {
          const y = 256 - h * (1 - k / 18), width = h * (.032 + k * .011)
          c.beginPath()
          c.moveTo(x, y - .125 * h)
          for (let j = -6; j <= 6; j++)
            c.lineTo(x + j * width / 6, y + .021 * h * (Math.abs(j) + rand()))
          c.fill()
        }
      }
    })
    panel(grove, new T.MeshBasicMaterial({ map: trees, alphaTest: .5 }), far ? 53 : 15, far ? 3.64 : 2.64, 0, 86, far ? 10 : 8, -pi / 2)
    repeat(grove, 86, root)
  }

  const pylons = new T.Group()
  const length = 38, x = 31
  const members: T.BufferGeometry[] = []
  type Point = [number, number, number]
  const bar = (a: Point, b: Point, width: number) => {
    const pos = new T.Vector3(...a), end = new T.Vector3(...b)
    const axis = end.clone().sub(pos)
    const shape = new T.BoxGeometry(width, width, axis.length())
    shape.applyQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 0, 1), axis.normalize()))
    pos.lerp(end, .5)
    members.push(shape.translate(pos.x, pos.y, pos.z))
  }
  members.push(new T.BoxGeometry(1.4, .7, 1.81).translate(x, -.99, 0))
  for (const s of [-1, 1]) {
    const a = x + s * .43
    for (const side of [-1, 1]) {
      bar([a, -.64, side * .72], [a, 7.31, side * .185], .115)
      for (let j = 0; j < 5; j++) {
        const w = .72 - j * .107, y = -.64 + j * 1.59
        bar([a, y, side * w], [a, y + 1.59, -side * (w - .107)], .074)
      }
    }
  }
  for (const y of [5.47, 7.16]) {
    members.push(new T.BoxGeometry(3.81, .137, .465).translate(x, y, 0))
    for (const side of [-1, 1]) {
      bar([x + side * .43, y - .7, 0], [x + side * 1.73, y, 0], .095)
      const cable = x + side * 1.75
      members.push(new T.BoxGeometry(.144, .38, .182).translate(cable, y - .155, 0))
      // Sag between pylons, with a low point at both repeat seams.
      const wire = new T.CatmullRomCurve3(Array.from({ length: 17 }, (_, i) => {
        const u = i / 8 - 1
        return new T.Vector3(cable, y - .317 - .92 * (1 - (1 - Math.abs(u)) ** 2), length * u / 2)
      }))
      members.push(new T.TubeGeometry(wire, 16, .038, 4))
    }
  }
  const tower = new T.Mesh(mergeGeometries(members), new T.MeshBasicMaterial({ color: 0x142039 }))
  tower.name = 'Power line pylons'
  pylons.add(tower)
  repeat(pylons, length, root)
}

function landscape(scene: T.Scene, rand: () => number, glow: T.SpriteMaterial, lite: boolean, passage: T.Group) {
  // All scenery advances the same number of metres per second. It is the
  // perspective of the window, not a texture scroll, that gives parallax.
  const scenery: { group: T.Group; length: number }[] = []
  function repeat(section: T.Group, length: number, root: T.Object3D = scene) {
    const group = new T.Group()
    for (let i = -1; i <= 1; i++) {
      const copy = i === 0 ? section : section.clone()
      copy.position.z = i * length
      group.add(copy)
    }
    scenery.push({ group, length })
    root.add(group)
  }
  const sky = texture(768, 512, (c) => {
    const g = c.createLinearGradient(0, 0, 0, 512)
    g.addColorStop(0, '#0f1d34')
    g.addColorStop(0.52, '#304c72')
    g.addColorStop(1, '#5e7194')
    c.fillStyle = g
    c.fillRect(0, 0, 768, 512)
    for (let i = 0; i < 2400; i++) {
      const x = rand() * 768,
        y = rand() * 512
      c.fillStyle = rand() < 0.5 ? '#b9d1ff06' : '#020b190b'
      c.beginPath()
      c.ellipse(x, y, rand() * 49, rand() * 6, 0, 0, pi * 2)
      c.fill()
    }
  })
  panel(scene, new T.MeshBasicMaterial({ map: sky, fog: false }), -90, 38, 0, 480, 100, pi / 2)
  panel(scene, new T.MeshBasicMaterial({ color: 0x5d7396 }), -46, -1.34, 0, 95, 420, 0, -pi / 2)
  const toNight = (group: T.Group, b: Blocks, name: string) => {
    const mesh = b.mesh(name)
    mesh.material.dispose()
    group.add(Object.assign(new T.Mesh(mesh.geometry, new T.MeshBasicMaterial({ vertexColors: true })), { name }))
  }
  const skyline = new T.Group()
  const city = new Blocks()
  for (let i = 0; i < 13; i++) {
    const z = (i - 6) * 22 + rand() * 4
    const x = -35 - rand() * 23
    const n = i % 3 === 0 ? 3 : 4 + Math.floor(rand() * 5)
    const h = n * 2.39
    city.frame(0, z)
    city.box(x - 5, h * 0.5 - 1.6, 0, 10, h, 19, 0x2a364d)
    city.box(x - 5, h - 1.41, 0, 10.25, 0.39, 19.5, 0x6a7892)
    city.box(x - 4, h - 0.98, 2, 2, 0.61, 3, 0x334056)
    if (i % 2) {
      city.box(x - 2, h, 4, 0.09, 3, 0.09, 0x192136)
      for (let j = 0; j < 3; j++) city.box(x - 2, h + 0.65 + j * 0.34, 4, 0.09, 0.06, 0.86 - j * 0.11, 0x192136)
    }
    for (let f = 0; f < n; f++) {
      const y = f * 2.39 - 0.11
      city.box(x + 0.008, y - 1.01, 0, 0.03, 0.063, 19, 0x202c40)
      for (let j = -3; j <= 3; j++) {
        const warm = rand()
        const color = warm < 0.08 ? 0xffab5d : warm < 0.15 ? 0xffdb94 : warm < 0.25 ? 0x536179 : 0x182338
        city.box(x + 0.03, y, 2.52 * j, 0.1, 1.35, 1.38, color)
        if (!lite || warm < 0.15) city.box(x + 0.095, y, 2.52 * j + 0.155, 0.047, 1.36, 0.083, 0x31405a)
        if (j === 2 || j === -2) {
          city.box(x + 0.38, y - 0.65, 2.52 * j, 0.82, 0.874, 2.01, 0x464f63)
          city.box(x + 0.41, y - 0.204, 2.52 * j, 0.85, 0.073, 2.06, 0x94a2b8)
        }
      }
    }
  }
  toNight(skyline, city, 'Apartment blocks')
  repeat(skyline, 286)

  const glowGround = new T.MeshBasicMaterial({ map: glow.map, transparent: true, opacity: 0.91, depthWrite: false })
  const village = new T.Group(),
    sheds = new Blocks()
  for (let i = 0; i < 16; i++) {
    const z = (i - 8) * 7.5
    const x = -16 - rand() * 9
    sheds.frame(x, z, i % 3 === 0 ? 0 : rand() * 0.31)
    if (i % 5 !== 2) {
      sheds.box(-2, 0.04, 0, 4, 2.84, 5.1, i % 3 === 0 ? 0x4c3b3e : 0x273446)
      sheds.box(-2, 1.48, 0, 4.24, 0.23, 5.38, 0xb0c3dd)
      for (const s of [-1, 1]) sheds.box(0.028, 0.01, s * 0.879, 0.079, 2.56, 1.69, 0x263244)
    }
    if (i % 3 === 0) {
      sheds.box(3, 1.83, 0, 0.088, 6.42, 0.09, 0x212435)
      sheds.box(3, 4.98, 1.027, 0.1, 0.091, 2.11, 0x242635)
      sheds.box(3, 4.9, 1.91, 0.37, 0.242, 0.679, 0x302a31)
      sheds.box(3, 4.73, 1.91, 0.351, 0.126, 0.426, 0xffd18a)
      const light = new T.Sprite(glow)
      light.position.set(x + 3.3, 4.72, z + 1.91)
      light.scale.setScalar(6)
      village.add(light)
      panel(village, glowGround, x + 3.3, -1.333, z + 1.91, 8, 8, 0, -pi / 2)
    }
  }
  toNight(village, sheds, 'Garages and lamps')
  repeat(village, 120)

  const grove = new T.Group()
  // Bare birches. Draw thousands of tapered branches in one buffer.
  const branch: number[] = [],
    colors: number[] = []
  function limb(x: number, y: number, z: number, dx: number, dy: number, dz: number, width: number, hex: number) {
    const c = new T.Color(hex)
    const w = width * 0.5
    const v = new T.Vector3(dx, dy, dz).normalize()
    const right = new T.Vector3(1, 0, 0).cross(v).normalize().multiplyScalar(w)
    const side = v.clone().cross(right)
    const a = new T.Vector3(x, y, z),
      b = new T.Vector3(x + dx, y + dy, z + dz)
    for (const dir of [right, side]) {
      const points = [
        a.clone().sub(dir),
        a.clone().add(dir),
        b.clone().addScaledVector(dir, 0.52),
        b.clone().addScaledVector(dir, -0.52),
      ]
      for (const j of [0, 1, 2, 0, 2, 3]) {
        branch.push(...points[j].toArray())
        colors.push(c.r, c.g, c.b)
      }
    }
  }
  for (let i = 0; i < 26; i++) {
    const z = (i - 13) * 3.25 + rand() * 2,
      x = -9 - rand() * 6.7,
      h = 4 + rand() * 8
    const white = i % 4 === 0
    const bark = white ? 0x8795a7 : 0x18243a
    limb(x, -1.36, z, 0, h, 0.28, 0.19, bark)
    if (white)
      for (let j = 0; j < 9; j++) limb(x + 0.008, j * 0.86 - 1, z + (0.28 * j * 0.86) / h, 0, 0.12, 0, 0.207, 0x263345)
    for (let j = 0; j < (lite ? 11 : 21); j++) {
      const angle = j * 2.4,
        u = 0.27 + 0.65 * rand()
      const a = h * u - 1.35,
        b = z + 0.28 * u,
        w = h * (1.24 - u) * 0.27,
        dx = Math.sin(angle) * w,
        dz = Math.cos(angle) * w
      limb(x, a, b, dx, w, dz, 0.085, 0x1e2a41)
      for (const s of [-1, 1]) {
        limb(x + dx * 0.7, a + w * 0.7, b + dz * 0.7, 0.21 * s, w * 0.68, dz * 0.38 + 0.45 * s, 0.042, 0x253349)
        if (!lite) limb(x + dx, a + w, b + dz, -0.14 * s, w * 0.48, dz * 0.22 - 0.28 * s, 0.023, 0x1d2636)
      }
    }
  }
  for (let j = 0; j < 68; j++) {
    const x = -6 - rand() * 12,
      z = rand() * 84 - 42
    for (let k = 0; k < 8; k++)
      limb(x, -1.34, z, rand() - 0.5, 0.36 + rand() * 1.25, rand() * 1.56 - 0.78, 0.042, 0x243146)
  }
  const twigs = new T.BufferGeometry()
  twigs.setAttribute('position', new T.Float32BufferAttribute(branch, 3))
  twigs.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
  grove.add(new T.Mesh(twigs, new T.MeshBasicMaterial({ vertexColors: true, side: T.DoubleSide })))
  repeat(grove, 84.5)

  const track = new T.Group(),
    poles = new Blocks()
  for (let i = 0; i < 2; i++) {
    poles.frame(-5.4, (i - 0.5) * 31)
    poles.box(0, 2.48, 0, 0.162, 7.77, 0.166, 0x2a3446)
    poles.box(0, -0.22, 0, 0.29, 2.1, 0.287, 0x596378)
    for (let j = 0; j < 3; j++) {
      poles.box(0, 3.98 + 0.49 * j, 0, 1.65, 0.094, 0.1, 0x2d394d)
      for (const s of [-1, 1]) poles.box(s * 0.66, 4.09 + 0.49 * j, 0, 0.105, 0.156, 0.101, 0x1f2c42)
    }
  }
  poles.frame()
  for (let j = 0; j < 3; j++) poles.box(-4.74, 4.15 + j * 0.49, 0, 0.029, 0.028, 62, 0x212d43)
  for (let j = 0; j < 595; j++) {
    const z = rand() * 62 - 31,
      x = -2.9 - rand() * 12.1
    poles.box(x, -1.306, z, rand() * 1.23, 0.06 + rand() * 0.22, rand() * 2 + 0.47, j % 3 ? 0x344c6a : 0x8597ae)
  }
  toNight(track, poles, 'Telegraph poles')
  repeat(track, 62)
  const flakes = new T.BufferGeometry()
  const points = []
  for (let j = 0; j < (lite ? 530 : 1170); j++) points.push(-1.85 - rand() * 12, rand() * 8 - 1.35, rand() * 38 - 19)
  flakes.setAttribute('position', new T.Float32BufferAttribute(points, 3))
  const snow = new T.Points(
    flakes,
    new T.PointsMaterial({ color: 0xc2d5ee, size: 0.023, transparent: true, opacity: 0.66, depthWrite: false })
  )
  const originalY = points.filter((_, i) => i % 3 === 1)
  const drift = new T.Group()
  drift.add(snow)
  repeat(drift, 38)
  fields(passage, rand, repeat, lite)
  return (time: number) => {
    for (const { group, length } of scenery) {
      group.position.z = ((time * 10.4 + length / 2) % length) - length / 2
    }
    const pos = flakes.attributes.position
    for (let i = 0; i < pos.count; i++) pos.setY(i, ((originalY[i] + 1.35 + 8 - ((time * 0.53) % 8)) % 8) - 1.35)
    pos.needsUpdate = true
  }
}

export function buildCompartment(lite: boolean) {
  const scene = new T.Scene()
  scene.background = new T.Color(0x516589)
  scene.fog = new T.FogExp2(0x44597a, 0.014)
  const sky = new T.HemisphereLight(0xfff0e2, 0xb89891, 1.47)
  const windowLight = new T.DirectionalLight(0xa6cfff, 1.14)
  windowLight.position.set(-4, 2, 0)
  const warm = new T.DirectionalLight(0xffc28b, 1.18)
  warm.position.set(1, 3, 1.3)
  scene.add(sky, windowLight, warm)
  for (const s of [-1, 1]) {
    const lamp = new T.PointLight(0xffa455, 0.92, 2.22, 1.6)
    lamp.position.set(-0.947, 1.42, s * 0.95)
    scene.add(lamp)
  }
  const glow = new T.SpriteMaterial({
    map: texture(128, 128, (c) => {
      pool(c, 64, 64, 64, '#ff912245')
      pool(c, 64, 64, 37, '#ff95206d')
      pool(c, 64, 64, 17, '#ffbb6e9a')
    }),
    blending: T.AdditiveBlending,
    depthWrite: false,
  })
  const door = interior(scene, glow, random(62049))
  supper(scene, lite)
  const passage = new T.Group()
  passage.name = 'Corridor'
  passage.visible = false
  scene.add(passage)
  corridor(passage)
  const wind = landscape(scene, random(82062), glow, lite, passage)
  function openDoor(fraction: number) {
    door.position.z = -1.032 * T.MathUtils.clamp(fraction, 0, 1)
    passage.visible = door.position.z < 0
  }
  return { scene, wind, openDoor }
}
