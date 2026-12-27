import { DynamicDrawUsage, Mesh, Quaternion, Vector3 } from 'three'

// In the bind pose each limb is a cylinder along +Y. Its two open ends
// share the same ring. Deform the last half of each bone into the bend,
// including the fabric trim. The common contour follows the bisector rather
// than overlapping two hard caps. Source vertices are never re-sampled.
const cache = new WeakMap<Mesh, ReturnType<typeof bind>>()
function bind(mesh: Mesh, top: boolean) {
  const pos = mesh.geometry.getAttribute('position')
  const normal = mesh.geometry.getAttribute('normal')
  const pivot = top ? 1 : 0
  const indices: {
    i: number
    d: number
    s: number
    w: number
    x: number
    z: number
    nx: number
    ny: number
    nz: number
  }[] = []
  for (let i = 0; i < pos.count; i++) {
    const d = pos.getY(i) - pivot
    if (Math.abs(d) > 0.64) continue
    const t = Math.max(0, 1 - Math.abs(d) / 0.56)
    const w = t * t * (3 - 2 * t)
    const x = pos.getX(i),
      z = pos.getZ(i)
    const l = Math.hypot(x, z) || 1
    indices.push({
      i,
      d,
      s: t * t,
      w,
      x,
      z,
      nx: normal.getX(i) * (1 - w) + (x / l) * w,
      ny: normal.getY(i) * (1 - w),
      nz: normal.getZ(i) * (1 - w) + (z / l) * w,
    })
  }
  mesh.geometry.computeBoundingSphere()
  mesh.geometry.boundingSphere!.radius += 0.33
  for (const attr of [pos, normal]) if ('setUsage' in attr) attr.setUsage(DynamicDrawUsage)
  return (hx: number, hz: number, cos: number, sin: number, radius: number) => {
    const scale = mesh.scale.x,
      length = Math.max(0.001, mesh.scale.y)
    // Component towards the inside crease. Preserve volume at the point
    // of the elbow but draw in the inner fold at high flexion.
    for (const { i, d, s, w, x, z, nx, ny, nz } of indices) {
      const along = x * hx + z * hz
      const taper = 1 + w * (radius / scale - 1)
      // Blend the longitudinal tangent as well as the normal. At the
      // seam both sides leave in the same direction. Near full flexion
      // compress only the inside crease before it meets the other side.
      const offset = along * scale * taper,
        distance = Math.abs(d) * length
      let across = offset * (1 + (cos - 1) * w) - distance * sin * s
      let alongBone = distance * (1 + (cos - 1) * s) + offset * sin * w
      const gap = alongBone * cos - across * sin
      const pad = (0.042 + 0.088 * w) * distance
      const press = Math.max(0, pad - gap)
      across -= press * sin
      alongBone += press * cos
      const k = across / scale - along * taper
      pos.setXYZ(i, x * taper + hx * k, pivot + ((top ? -1 : 1) * alongBone) / length, z * taper + hz * k)
      const tint = nx * hx + nz * hz
      normal.setXYZ(
        i,
        nx + hx * tint * (cos - 1) * w,
        ny + ((top ? -1 : 1) * tint * sin * w * length) / scale,
        nz + hz * tint * (cos - 1) * w
      )
    }
    pos.needsUpdate = normal.needsUpdate = true
  }
}

function skin(mesh: Mesh, top: boolean) {
  let deform = cache.get(mesh)
  if (!deform) {
    deform = bind(mesh, top)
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
export function bendLimb(a: Mesh, b: Mesh) {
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
  skin(a, true)(axis.x, axis.z, cosine, sine, radius)
  skin(b, false)(axis.x, axis.z, cosine, sine, radius)
}
