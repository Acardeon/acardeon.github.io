import {
  CatmullRomCurve3,
  CylinderGeometry,
  DoubleSide,
  Group,
  LatheGeometry,
  Mesh,
  MeshBasicMaterial,
  MeshPhongMaterial,
  Quaternion,
  TorusGeometry,
  TubeGeometry,
  Vector2,
  Vector3,
  type Material,
} from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { step, type WristPose } from './throw.js'

const pi = Math.PI
const up = new Vector3(0, 1, 0)
const right = new Vector3(1, 0, 0)
const ease = (t: number, a: number, b: number, c: number, d: number) => step(a, b, t) - step(c, d, t)

// The origin is at the centre of the rim. The near lip, loop and spoon
// all keep fixed positions relative to it, including during the sip.
export function teaGlass(lite: boolean) {
  const cup = new Group()
  cup.name = 'Tea in a silver holder'
  const silver = new MeshPhongMaterial({ color: 0xb6aca1, specular: 0xf8e4c9, shininess: 32, side: DoubleSide })
  const pewter = new MeshPhongMaterial({ color: 0x5f5146, specular: 0x95816f, shininess: 18, side: DoubleSide })
  const glass = new MeshPhongMaterial({
    color: 0xc9e3ec,
    transparent: true,
    opacity: 0.124,
    depthWrite: false,
    shininess: 92,
    side: DoubleSide,
  })
  const n = lite ? 24 : 40
  function lathe(profile: number[][], material: Material) {
    const mesh = new Mesh(
      new LatheGeometry(
        profile.map(([r, y]) => new Vector2(r, y)),
        n
      ),
      material
    )
    cup.add(mesh)
    return mesh
  }
  lathe(
    [
      [0, -0.139],
      [0.047, -0.139],
      [0.049, -0.137],
      [0.048, -0.134],
      [0.042, -0.13],
      [0.04, -0.121],
      [0.041, -0.116],
      [0.043, -0.114],
      [0.041, -0.112],
      [0.041, -0.064],
      [0.038, -0.064],
    ],
    silver
  )
  lathe(
    [
      [0.041, -0.116],
      [0.0416, -0.113],
      [0.0416, -0.063],
      [0.04, -0.061],
    ],
    pewter
  )
  lathe(
    [
      [0.038, -0.114],
      [0.038, 0],
      [0.036, 0],
      [0.036, -0.104],
    ],
    glass
  )
  const rim = new Mesh(
    new TorusGeometry(0.0374, 0.0011, 6, n),
    new MeshPhongMaterial({ color: 0xe6e5d9, transparent: true, opacity: 0.73 })
  )
  rim.rotation.x = pi / 2
  cup.add(rim)
  const liquid = lathe(
    [
      [0.0356, -0.112],
      [0.0356, -0.022],
    ],
    new MeshPhongMaterial({ color: 0x6a1905, emissive: 0x480d00, side: DoubleSide })
  )
  const surface = lathe(
    [
      [0.0356, -0.022],
      [0.033, -0.022],
      [0, -0.022],
    ],
    new MeshPhongMaterial({ color: 0x571900, specular: 0xffbc56, shininess: 21, side: DoubleSide })
  )
  // Keep the liquid level under gravity. Both the meniscus and the
  // cylinder share the sloped cut, so nothing protrudes through the glass.
  function level(slope: number) {
    const depth = Math.max(0.022, 0.0356 * Math.abs(slope))
    for (const mesh of [liquid, surface]) {
      const p = mesh.geometry.attributes.position
      for (let j = mesh === liquid ? 1 : 0; j < p.count; j += mesh === liquid ? 2 : 1)
        p.setY(j, -depth - p.getZ(j) * slope)
      p.needsUpdate = true
    }
    surface.geometry.computeVertexNormals()
  }
  const relief: TubeGeometry[] = []
  const tube = (points: Vector3[], radius: number, segments: number) =>
    relief.push(new TubeGeometry(new CatmullRomCurve3(points), segments, radius, lite ? 4 : 6))
  const polar = (a: number, y: number, r = 0.0422) => new Vector3(Math.sin(a) * r, y, Math.cos(a) * r)
  for (const height of [-0.114, -0.094, -0.062]) {
    tube(
      Array.from({ length: 41 }, (_, j) =>
        polar((j * pi) / 20, height + (height === -0.062 ? 0.004 * Math.cos(j * pi * 0.4) : 0))
      ),
      0.0017,
      64
    )
  }
  for (let i = 0; i < 24; i++) {
    const a = (pi * i) / 12
    tube(
      [
        polar(a - 0.093, -0.114),
        polar(a - 0.09, -0.101),
        polar(a, -0.097),
        polar(a + 0.09, -0.101),
        polar(a + 0.093, -0.114),
      ],
      0.00125,
      7
    )
  }
  for (let i = 0; i < 8; i++) {
    const a = (pi * i) / 4
    for (const s of [-1, 1]) {
      tube([polar(a, -0.061), polar(a + s * 0.154, -0.071), polar(a + s * 0.316, -0.08), polar(a, -0.093)], 0.0014, 7)
      tube([polar(a, -0.092), polar(a + s * 0.122, -0.082), polar(a, -0.07)], 0.0011, 5)
    }
  }
  // Loop wide enough to fit the index and middle fingers.
  tube(
    [
      [-0.04, -0.071],
      [-0.068, -0.046],
      [-0.087, -0.048],
      [-0.094, -0.071],
      [-0.078, -0.103],
      [-0.041, -0.126],
    ].map(([x, y]) => new Vector3(x, y, 0)),
    0.0036,
    22
  )
  tube(
    [new Vector3(0.009, -0.092, 0.007), new Vector3(0.021, -0.011, 0.016), new Vector3(0.032, 0.036, 0.023)],
    0.0024,
    7
  )
  const teaspoon = new Mesh(relief.pop()!, silver)
  cup.add(teaspoon)
  const filigree = new Mesh(mergeGeometries(relief), silver)
  filigree.name = 'Chased metal, handle and teaspoon'
  cup.add(filigree)
  for (const g of relief) g.dispose()
  const shadow = new Mesh(
    new CylinderGeometry(0.052, 0.052, 0.0003, 24),
    new MeshBasicMaterial({ color: 0x180b08, transparent: true, opacity: 0.56, depthWrite: false })
  )
  let lastSlope = 0
  function pose(home: Vector3, t: number, mouth?: Vector3, face?: Quaternion): WristPose | undefined {
    const lift = mouth ? ease(t, 0.18, 0.415, 0.668, 0.852) : 0
    const tip = mouth ? ease(t, 0.395, 0.514, 0.603, 0.718) : 0
    const close = mouth ? ease(t, 0.273, 0.445, 0.64, 0.78) : 0
    const tilt = 0.23 * lift + 0.27 * tip
    const rotation = cup.quaternion.setFromAxisAngle(right, -tilt)
    if (face) rotation.premultiply(new Quaternion().slerp(face, close))
    const pos = cup.position.copy(home)
    if (mouth) {
      // A short vertical lift before pulling inward clears the ashtray.
      const pivot = new Vector3(0, -0.003, 0.042).applyQuaternion(rotation).add(mouth)
      pos.lerp(pivot, lift)
      pos.y += 0.057 * Math.sin(lift * pi)
      pos.x -= 0.056 * Math.sin(lift * pi)
      pos.z += 0.049 * Math.sin(lift * pi)
    }
    shadow.position.set(home.x, 0.758, home.z)
    shadow.material.opacity = 0.56 * (1 - step(0, 0.27, lift))
    const { x, y, z, w } = rotation
    const slope = (2 * (y * z - w * x)) / (1 - 2 * (x * x + z * z))
    if (slope !== lastSlope) level((lastSlope = slope))
    // Swing the loop slightly forward on pickup so the forearm clears
    // the chest. Spin the holder about the glass, preserving its lip.
    filigree.rotation.y = -1.09 + 1.72 * lift
    if (!mouth) return
    const reach = ease(t, 0, 0.155, 0.872, 1)
    const grip = rotation.clone().multiply(filigree.quaternion)
    const wristRotation = grip.clone().multiply(new Quaternion().setFromAxisAngle(up, pi))
    const handle = new Vector3(-0.092, -0.079, 0).applyQuaternion(grip).add(pos)
    const wrist = handle.sub(new Vector3(-0.047, 0.015, -0.069).applyQuaternion(wristRotation))
    return {
      position: wrist,
      rotation: wristRotation,
      scale: 1,
      reach,
      gesture: 'tea',
      grip: ease(t, 0.077, 0.179, 0.854, 0.961),
      curl: 0,
      opening: 0,
    }
  }
  return { cup, shadow, pose }
}
