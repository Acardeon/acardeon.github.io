import { DynamicDrawUsage, MathUtils, Mesh, Quaternion, Vector3 } from 'three'
import { surfaceNormals } from './skin.js'

// In the bind pose each limb is a cylinder along +Y. Its two open ends
// share the same ring. Deform the last half of each bone into the bend,
// including the fabric trim. The common contour follows the bisector rather
// than overlapping two hard caps. Source vertices are never re-sampled.
const cache = new WeakMap<Mesh, ReturnType<typeof bind>>()
function bind(mesh: Mesh, top: boolean, knee: boolean) {
  const pos = mesh.geometry.getAttribute('position')
  const normal = mesh.geometry.getAttribute('normal')
  const pivot = top ? 1 : 0
  const sleeve = mesh.userData.sleeve,
    bare = mesh.userData.bare
  const indices: {
    i: number
    d: number
    t: number
    falloff: number
    w: number
    x: number
    z: number
    amplitude: number
  }[] = []
  const seam = new Vector3()
  const normals = surfaceNormals(mesh, (i) => {
    const d = Math.abs(pos.getY(i) - pivot)
    return d > 1e-6 && d <= 0.64
  })
  for (let i = 0; i < pos.count; i++) {
    const d = pos.getY(i) - pivot
    if (Math.abs(d) > 0.64) continue
    const t = Math.max(0, 1 - Math.abs(d) / 0.56)
    const w = t * t * (3 - 2 * t)
    const x = pos.getX(i),
      z = pos.getZ(i)
    const l = Math.hypot(x, z) || 1
    // Keep the first ring on either side of the common contour free
    // of wrinkles. The fabric gathers farther up on the upper arm.
    const u = Math.min(1, Math.max(0, (Math.abs(d) - 0.06) / 0.58))
    const envelope = sleeve ? Math.sin(Math.PI * u) ** 2 : 0
    const frequency = top ? 32 : 38
    const phase = frequency * d + 1.75 * (x / l) + 1.8 * (z / l)
    const gain = envelope * (sleeve?.stiff ? 0.086 : 0.113) * (top ? 1 : 0.42)
    const muscle = (u - (top ? 0.74 : 0.39)) / 0.31
    const bulge = (top ? 0.076 : 0.043) * envelope * Math.exp(-muscle * muscle)
    indices.push({
      i,
      d,
      // Only round the centreline at the elbow itself. The cross-section
      // still rotates over a longer span to make space on the inside.
      t,
      falloff: knee ? t * t : t ** 6 * (1 + 3.5 * (1 - t)),
      w,
      x,
      z,
      amplitude: bare ? bulge : gain * (Math.cos(phase) - 0.28),
    })
  }
  mesh.geometry.computeBoundingSphere()
  mesh.geometry.boundingSphere!.radius += 0.33
  for (const attr of [pos, normal]) if ('setUsage' in attr) attr.setUsage(DynamicDrawUsage)
  return (hx: number, hz: number, cos: number, sin: number, radius: number) => {
    const scale = mesh.scale.x,
      length = Math.max(0.001, mesh.scale.y)
    const pull = Math.min(0.8, Math.max(-0.45, (length - (top ? 0.31 : 0.302)) * 11))
    // At extreme camera angles the first-person hand can come almost
    // back to the shoulder. Beyond 152° ease the fold wider so triangles
    // inside the elbow don't turn over as the bones become parallel.
    const folded = knee ? 0 : 1 - MathUtils.smoothstep(cos, 0.13, 0.24)
    // Component towards the inside crease. Preserve volume at the point
    // of the elbow but draw in the inner fold at high flexion.
    for (const { i, d, t, falloff, w, x, z, amplitude } of indices) {
      const s = falloff + (t - falloff) * folded
      const along = x * hx + z * hz
      const inside = Math.min(1, Math.max(0, 0.49 + 9 * along))
      const gather = sin * (0.13 + 0.87 * inside * inside) - 0.26 * pull
      const taper = 1 + w * (radius / scale - 1) + amplitude * gather
      // Blend the longitudinal tangent as well as the normal. At the
      // seam both sides leave in the same direction. Near full flexion
      // compress only the inside crease before it meets the other side.
      const offset = along * scale * taper,
        distance = Math.abs(d) * length
      let across = offset * (1 + (cos - 1) * w) - distance * sin * s
      let alongBone = distance * (1 + (cos - 1) * s) + offset * sin * w
      const gap = alongBone * cos - across * sin
      const pad = (0.042 + 0.088 * w - 0.02 * folded) * distance
      const press = Math.max(0, pad - gap)
      across -= press * sin
      alongBone += press * cos
      const k = across / scale - along * taper
      pos.setXYZ(i, x * taper + hx * k, pivot + ((top ? -1 : 1) * alongBone) / length, z * taper + hz * k)
      if (Math.abs(d) <= 1e-6) {
        const turn = along * (cos - 1)
        seam.set(x + hx * turn, ((top ? -1 : 1) * along * sin * length) / scale, z + hz * turn).normalize()
        normal.setXYZ(i, seam.x, seam.y, seam.z)
      }
    }
    normals()
    pos.needsUpdate = normal.needsUpdate = true
  }
}

function skin(mesh: Mesh, top: boolean, knee: boolean) {
  let deform = cache.get(mesh)
  if (!deform) {
    deform = bind(mesh, top, knee)
    cache.set(mesh, deform)
  }
  return deform
}

const up = new Vector3(0, 1, 0),
  first = new Quaternion(),
  second = new Quaternion()
const inverse = new Quaternion(),
  delta = new Quaternion(),
  axis = new Vector3()
export function bendLimb(a: Mesh, b: Mesh, joint: 'elbow' | 'knee' = 'elbow') {
  if (a.parent === b.parent) {
    first.copy(a.quaternion)
    second.copy(b.quaternion)
  } else {
    a.getWorldQuaternion(first)
    b.getWorldQuaternion(second)
  }
  // Parallel transport from the upper arm. Rotating about local Y leaves
  // the measured elbow and both grip sockets exactly where IK put them.
  axis.copy(up).applyQuaternion(second).applyQuaternion(inverse.copy(first).invert())
  const cosine = Math.sqrt(Math.max(0, (1 + axis.y) * 0.5))
  const sine = Math.sqrt(Math.max(0, (1 - axis.y) * 0.5))
  delta.setFromUnitVectors(up, axis)
  b.quaternion.multiply(inverse.copy(second).invert().multiply(first).multiply(delta)).normalize()
  axis.y = 0
  axis.normalize()
  const radius = (a.scale.x + b.scale.x) * 0.5
  skin(a, true, joint === 'knee')(axis.x, axis.z, cosine, sine, radius)
  skin(b, false, joint === 'knee')(axis.x, axis.z, cosine, sine, radius)
}
