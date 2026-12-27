import * as T from 'three'
import { clamp } from './mesh.js'
import { glassWall, liquidShader } from './liquid.js'

const pi = Math.PI
// Interior radius and height, in metres above the bottle base.
const wall = [[.042, .011], [.0435, .017], [.0435, .164], [.041, .177], [.032, .194], [.014, .215], [.011, .312]]

// Clip the liquid to a level plane in world space, even with the neck below
// the base. The last edge of each ring traces a chord on that plane.
function liquid(root: T.Group, n: number, lite: boolean) {
  const mesh = new T.BufferGeometry()
  // Subdivide the closing chord so travelling waves cross the middle of
  // the bottle, including the thin surface exposed near its shoulder.
  const columns = lite ? 4 : 9
  const stride = n + columns
  const rows = 48
  const p = new T.BufferAttribute(new Float32Array(rows * stride * 3), 3)
  mesh.setAttribute('position', p)
  const indices: number[] = []
  for (let i = 1; i < rows; i++) {
    for (let j = 0; j < stride; j++) {
      const a = i * stride + j, b = i * stride + (j + 1) % stride
      indices.push(a, b - stride, b, b - stride, a, a - stride)
    }
  }
  mesh.setIndex(indices)
  mesh.boundingSphere = new T.Sphere(new T.Vector3(0, .159, 0), .166)
  const waves = liquidShader('BOTTLE', lite)
  const body = new T.Mesh(mesh, waves.material)
  body.name = 'Vodka level'
  root.add(body)
  const rotation = new T.Quaternion(), previous = new T.Quaternion()
  const normal = new T.Vector3(), previousTilt = new T.Vector2()
  let amount = -1
  const radius = (y: number) => {
    const i = wall.findIndex(([, h]) => h >= y)
    if (i <= 0) return i === 0 ? wall[0][0] : wall[wall.length - 1][0]
    const [a, low] = wall[i - 1], [b, high] = wall[i]
    return a + (b - a) * (y - low) / (high - low)
  }
  return (fraction: number) => {
    waves.follow(root)
    root.getWorldQuaternion(rotation)
    const { x, y } = waves.kick
    if (amount === fraction && previous.equals(rotation) && previousTilt.x === x && previousTilt.y === y) return
    amount = fraction
    previous.copy(rotation)
    previousTilt.set(x, y)
    body.visible = amount > 0
    if (!body.visible) return
    // Clip against the inertial plane even when the neck is below the
    // base. Small surface waves are added by the shader after clipping.
    normal.set(-x, 1, -y).normalize().applyQuaternion(rotation.invert())
    const slope = Math.max(.001, Math.hypot(normal.x, normal.z)), dy = normal.y
    body.rotation.y = Math.atan2(-normal.z, normal.x)
    const heights = wall.map(([, y]) => y)
    // Insert the intersections of the plane with both sides of the profile,
    // keeping enough points even for a nearly vertical bottle.
    function sample(h: number) {
      const cuts = heights.slice()
      for (const sign of [-1, 1]) {
        for (let i = 1; i < wall.length; i++) {
          const [a, low] = wall[i - 1], [b, high] = wall[i]
          const u = low * dy + sign * a * slope, v = high * dy + sign * b * slope
          if ((h - u) * (h - v) < 0) cuts.push(low + (high - low) * (h - u) / (v - u))
        }
      }
      cuts.sort((a, b) => a - b)
      return cuts
    }
    const cut = (y: number, h: number, r: number) => Math.acos(clamp((dy * y - h) / (r * slope), -1, 1))
    // Integrate circular segments. A full bottle has one litre, with a
    // little air left in the shoulder and in the pour neck.
    let low = -.37, high = .37
    for (let pass = 0; pass < 13; pass++) {
      const h = (low + high) / 2, cuts = sample(h)
      let volume = 0
      for (let i = 1; i < cuts.length; i++) {
        const d = (cuts[i] - cuts[i - 1]) / 4
        for (let j = 0; j < 4; j++) {
          const y = cuts[i - 1] + (j + .5) * d, r = radius(y)
          const a = cut(y, h, r)
          volume += d * r * r * (a - Math.sin(a) * Math.cos(a))
        }
      }
      if (volume < .001 * amount) low = h
      else high = h
    }
    const h = (low + high) / 2, cuts = sample(h)
    let row = 0, surfaceCount = 0
    waves.center.setScalar(0)
    function ring(y: number, end = false) {
      const r = radius(y), arc = cut(y, h, r)
      for (let j = 0; j <= n; j++) {
        const a = (2 * j / n - 1) * arc
        const x = end ? Math.min(0, -r * Math.cos(arc)) : -r * Math.cos(a)
        p.setXYZ(row * stride + j, x, y, end ? 0 : r * Math.sin(a))
      }
      const chord = row * stride + n
      const x = p.getX(chord), z = p.getZ(chord)
      if (!end && arc > 0 && arc < pi) {
        waves.center.x += x
        waves.center.y += y
        surfaceCount++
      }
      for (let j = 1; j < columns; j++)
        p.setXYZ(chord + j, x, y, z * (1 - 2 * j / columns))
      row++
    }
    ring(cuts[0], true)
    ring(cuts[0])
    for (let i = 1; i < cuts.length; i++) {
      const start = cuts[i - 1], span = cuts[i] - start
      const mid = start + span / 2, a = cut(mid, h, radius(mid))
      const count = a > 0 && a < pi ? 5 : 1
      for (let j = 1; j <= count; j++) ring(start + span * j / count)
    }
    ring(cuts[cuts.length - 1], true)
    // Collapse unused rings before normal generation.
    while (row < rows) ring(cuts[cuts.length - 1], true)
    waves.center.divideScalar(Math.max(1, surfaceCount))
    p.needsUpdate = true
    mesh.computeVertexNormals()
  }
}

function label() {
  const canvas = document.createElement('canvas')
  canvas.width = 384
  canvas.height = 512
  const c = canvas.getContext('2d')!
  c.textAlign = 'center'
  c.fillStyle = '#edd7a2'
  c.fillRect(0, 0, 384, 512)
  c.fillStyle = '#b02216'
  for (const [y, height] of [[4, 76], [91, 329], [439, 68]]) c.fillRect(0, y, 384, height)
  c.fillStyle = '#fff2cd'
  c.fillRect(10, 100, 364, 310)
  c.font = 'bold 53px serif'
  c.fillText('СТОЛИЧНАЯ', 192, 61, 355)
  c.fillText('В О Д К А', 192, 491)
  c.fillStyle = '#c9ae7a'
  for (let i = -10; i <= 10; i++) {
    const h = Math.abs(i) < 2 ? 85 : Math.abs(i) < 4 ? 61 : 39
    c.fillRect(192 + i * 12 - 5, 216 - h, 11, h)
  }
  c.fillRect(190, 114, 4, 44)
  c.fillRect(59, 216, 266, 3)
  c.save()
  c.translate(185, 282)
  c.rotate(-.16)
  c.font = 'bold italic 59px serif'
  c.fillStyle = '#a86d23'
  c.fillText('Столичная', 0, 0, 334)
  c.restore()
  c.fillStyle = '#7a3822'
  c.font = 'bold 28px serif'
  c.fillText('1 л     40%', 132, 382)
  for (let i = 0; i < 3; i++) {
    c.beginPath()
    c.arc(248 + i * 29, 351 - 9 * (i % 2), 25, 0, 2 * pi)
    c.fillStyle = '#c7923b'
    c.fill()
    c.lineWidth = 5
    c.strokeStyle = '#b52a14'
    c.stroke()
    c.font = '23px serif'
    c.fillStyle = '#ffe5a0'
    c.fillText('★', 248 + i * 29, 359 - 9 * (i % 2))
  }
  const map = new T.CanvasTexture(canvas)
  map.colorSpace = T.SRGBColorSpace
  map.anisotropy = 4
  return map
}

export function vodkaBottle(lite: boolean) {
  const root = new T.Group()
  root.name = 'Vodka bottle'
  const n = lite ? 20 : 36
  const profile = [
    [0, 0], [.042, 0], [.047, .004], [.047, .164], [.044, .178], [.036, .196],
    [.018, .216], [.015, .225], [.015, .307], [.017, .308], [.017, .315], [.015, .317],
    [.011, .317], [.011, .298]
  ]
  const fill = liquid(root, n, lite)
  const glass = new T.Mesh(
    new T.LatheGeometry(profile.map(([r, y]) => new T.Vector2(r, y)), n),
    glassWall()
  )
  glass.geometry.boundingSphere = new T.Sphere(new T.Vector3(0, .159, 0), .166)
  root.add(glass)
  const gold = new T.MeshPhongMaterial({ color: 0xc98b38, specular: 0xffeb9c, shininess: 40 })
  const seal = new T.Mesh(new T.CylinderGeometry(.016, .016, .009, n, 1, true), gold)
  seal.position.y = .297
  root.add(seal)
  const paper = new T.MeshLambertMaterial({ map: label() })
  const width = 2.56
  for (const angle of [pi / 2, 1.5 * pi]) {
    const band = new T.Mesh(new T.CylinderGeometry(.0473, .0473, .133, n, 1, true, angle - width / 2, width), paper)
    band.position.y = .091
    root.add(band)
  }
  fill(1)
  return { root, fill }
}
