import { DynamicDrawUsage, MathUtils, Matrix3, Matrix4, Mesh, Object3D, Quaternion, Vector3 } from 'three'

// Cache only faces touching the moving surface. Accumulating oriented
// triangle areas in mesh space lets the normal matrix handle unequal bone
// scales. Leave shared contours to their analytic seam constraints.
export function surfaceNormals(mesh: Mesh, include: (i: number) => boolean) {
  const { position, normal } = mesh.geometry.attributes
  const indices = mesh.geometry.index!.array
  const active = new Uint8Array(position.count)
  const vertices: number[] = [],
    faces: number[] = []
  for (let i = 0; i < position.count; i++) {
    if (!include(i)) continue
    active[i] = 1
    vertices.push(i)
  }
  for (let i = 0; i < indices.length; i += 3) {
    if (active[indices[i]] || active[indices[i + 1]] || active[indices[i + 2]]) faces.push(i)
  }
  const a = new Vector3(),
    b = new Vector3(),
    c = new Vector3()
  return () => {
    const n = normal.array
    for (const i of vertices) normal.setXYZ(i, 0, 0, 0)
    for (const i of faces) {
      a.fromBufferAttribute(position, indices[i])
      b.fromBufferAttribute(position, indices[i + 1]).sub(a)
      c.fromBufferAttribute(position, indices[i + 2]).sub(a)
      b.cross(c)
      for (let m = i; m < i + 3; m++) {
        const j = indices[m]
        if (!active[j]) continue
        n[3 * j] += b.x
        n[3 * j + 1] += b.y
        n[3 * j + 2] += b.z
      }
    }
    for (const i of vertices) {
      a.fromBufferAttribute(normal, i).normalize()
      normal.setXYZ(i, a.x, a.y, a.z)
    }
  }
}

// Bind once in model space. Keeping the rest data independent of the last
// frame prevents drift on replay, fast-forward and seat changes.
function tissue(mesh: Mesh) {
  const pos = mesh.geometry.getAttribute('position'),
    normal = mesh.geometry.getAttribute('normal')
  const rest = pos.array.slice(),
    direction = normal.array.slice()
  mesh.geometry.computeBoundingSphere()
  mesh.geometry.boundingSphere!.radius += 0.18
  for (const a of [pos, normal]) if ('setUsage' in a) a.setUsage(DynamicDrawUsage)
  return {
    pos,
    normal,
    rest,
    direction,
    commit() {
      pos.needsUpdate = normal.needsUpdate = true
    },
  }
}
const ease = MathUtils.smoothstep

// The first rows of the portrait continue into the collar. The mandible is
// the last fixed ring. There is no second surface inside the head. Only
// recompute normals near the moving part, using the same neighbours on
// either side of the jaw. All coordinates here are in portrait millimetres.
export function neckline(mesh: Mesh, head: Object3D, count: number, rows: number, width: number) {
  const pos = mesh.geometry.getAttribute('position'),
    normal = mesh.geometry.getAttribute('normal')
  const verts = (rows + 1) * count
  const rest = pos.array.slice(0, 3 * verts)
  const center = new Vector3(),
    q = new Quaternion(),
    inverse = new Quaternion()
  const p = new Vector3(),
    bottom = new Vector3(),
    middle = new Vector3(),
    crown = new Vector3()
  const across = new Vector3(),
    up = new Vector3(),
    tmp = new Vector3()
  for (const attr of [pos, normal]) if ('setUsage' in attr) attr.setUsage(DynamicDrawUsage)
  const cut = Array.from({ length: count }, (_, j) => {
    const angle = (Math.PI * 2 * j) / count
    const a = angle - 0.57 * Math.sin(angle)
    return { s: Math.sin(a), c: Math.cos(a) }
  })
  mesh.geometry.computeBoundingSphere()
  mesh.geometry.boundingSphere!.radius += 94
  return (collar: number, neck?: Object3D) => {
    center.copy(head.position)
    q.copy(head.quaternion)
    if (neck) {
      center.applyQuaternion(neck.quaternion).add(neck.position)
      q.premultiply(neck.quaternion)
    }
    inverse.copy(q).invert()
    const scale = 1000 / head.scale.x
    // Follow the yaw at the base to avoid twisting an elliptical neck
    // down to a point when a neighbour turns towards the card.
    p.set(0, 0, 1).applyQuaternion(q)
    const yaw = Math.atan2(p.x, p.z)
    const sin = Math.sin(yaw),
      cos = Math.cos(yaw)
    for (let j = 0; j < count; j++) {
      const { s, c } = cut[j]
      crown.fromArray(rest, (rows * count + j) * 3)
      bottom
        .set((s * cos + c * sin) * width, collar, 0.005 + (c * cos - s * sin) * width * 0.95)
        .sub(center)
        .multiplyScalar(scale)
        .applyQuaternion(inverse)
      // A quadratic curve pulls the throat under the chin, keeping
      // the back of the neck close to the mastoid behind each ear.
      middle.lerpVectors(bottom, crown, 0.59)
      middle.x -= s * 6.5
      middle.z -= c * 5.8
      middle.y -= 5.8 * Math.max(0, c)
      for (let i = 0; i < rows; i++) {
        const w = i / rows,
          k = 1 - w,
          t = k * k
        p.copy(bottom)
          .multiplyScalar(t)
          .addScaledVector(middle, 2 * w * k)
          .addScaledVector(crown, w * w)
        const clavicle = 12 * Math.max(0, 1 - w * 2.7) ** 2
        const tendon =
          2.7 * Math.max(0, c) * Math.sin(Math.PI * w) * Math.exp(-((Math.abs(s) - 0.33 - 0.47 * w) ** 2) / 0.035)
        p.x += s * (clavicle + tendon)
        p.z += c * (clavicle * 0.42 + tendon)
        pos.setXYZ(i * count + j, p.x, p.y, p.z)
      }
    }
    for (let i = 0; i <= rows; i++)
      for (let j = 0; j < count; j++) {
        const k = i * count + j
        across
          .fromBufferAttribute(pos, j === count - 1 ? k + 1 - count : k + 1)
          .sub(tmp.fromBufferAttribute(pos, j ? k - 1 : k + count - 1))
        up.fromBufferAttribute(pos, k + count).sub(tmp.fromBufferAttribute(pos, i ? k - count : k))
        across.cross(up).normalize()
        normal.setXYZ(k, across.x, across.y, across.z)
      }
    pos.needsUpdate = normal.needsUpdate = true
  }
}

// Evaluate the same curved surface in rib-cage space on both sides of the
// armhole. A soft falloff preserves the folds under the arm and at the neck.
function blendShoulder(n: Vector3, work: Vector3, side: number, x: number, y: number, z: number) {
  const weight = ease(x, -0.105, -0.056) * (1 - ease(x, 0.008, 0.065)) * ease(y, -0.122, -0.033)
  if (weight <= 0) return
  const out = Math.max(0, x + 0.057)
  work.set(side * (0.008 + 8.5 * out * out), Math.max(-0.02, y + 0.014), z * 0.76).normalize()
  n.lerp(work, weight).normalize()
}

// Soft weights for the lumbar spine, ribcage and clavicles. Garment
// stitching and buttons have the same weights as the surrounding cloth.
export function suit(mesh: Mesh, width: number, collar = 0.94, belt = 0.56) {
  const bind = tissue(mesh)
  const { pos, normal, rest, direction } = bind
  const influence: {
    left: boolean
    upper: number
    lower: number
    chest: number
    tension: number
    fold: number
    slope: number
  }[] = []
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i),
      y = pos.getY(i)
    const side = ease(Math.abs(x) / width, 0.39, 1)
    const upper = side * ease(y, collar - 0.115, collar + 0.05)
    const lower = 1 - ease(y, belt, collar - 0.047)
    const chest = ease(y, belt + 0.045, collar - 0.03) * (1 - ease(y, collar - 0.03, collar + 0.063))
    // Broad bias folds run from the waist to the raised arm. Bind the
    // lapels, zips and decorative panels to the same material coordinates.
    const tension =
      ease(Math.abs(x) / width, 0.075, 0.83) *
      ease(y, belt + 0.08, collar - 0.14) *
      (1 - ease(y, collar - (mesh.userData.bare ? 0.2 : 0.096), collar - (mesh.userData.bare ? 0.085 : 0.012)))
    const phase = 69 * (y - collar) - 36 * Math.abs(x) - 1.76 * Math.sin(15 * x)
    const weight = tension * ease(Math.abs(pos.getZ(i)), 0.014, 0.096) * Math.sign(pos.getZ(i))
    const fold = weight * Math.sin(phase)
    const slope = weight * Math.cos(phase)
    influence.push({ left: x > 0, upper, lower, chest, tension, fold, slope })
  }
  const lift = new Quaternion(),
    offset = new Vector3(),
    p = new Vector3(),
    n = new Vector3()
  const pivot = new Vector3(0, belt, 0)
  return (rotation: Quaternion, left: number, right: number, inhale: number) => {
    lift.identity().slerp(rotation, 0.61).invert()
    for (let i = 0; i < pos.count; i++) {
      const { upper, lower, chest, left: side, tension, fold, slope } = influence[i]
      const pull = side ? left : right
      p.fromArray(rest, 3 * i)
      n.fromArray(direction, 3 * i)
      if (lower > 0) {
        p.lerp(offset.copy(p).sub(pivot).applyQuaternion(lift).add(pivot), lower)
        n.lerp(offset.copy(n).applyQuaternion(lift), lower).normalize()
      }
      p.y += upper * pull * 0.019 + chest * inhale * 0.36
      p.z += upper * pull * 0.018 + chest * inhale
      p.x *= 1 + chest * inhale * 1.35
      if (tension > 0) {
        const sign = side ? 1 : -1
        const strain = pull - 0.21 * (side ? right : left)
        p.y += tension * strain * 0.011
        p.x += sign * tension * strain * 0.004
        p.z += (fold * 0.0039 + slope * 0.0016 * pull) * strain
        const gradient = (slope * 0.0039 - fold * 0.0016 * pull) * strain * n.z
        n.x += 36 * sign * gradient
        n.y -= 69 * gradient
        n.normalize()
      }
      if (collar === 0.94 && p.y > collar - 0.122 && Math.abs(p.x) > width - 0.11) {
        blendShoulder(n, offset, side ? 1 : -1, Math.abs(p.x) - width, p.y - collar, p.z)
      }
      pos.setXYZ(i, p.x, p.y, p.z)
      normal.setXYZ(i, n.x, n.y, n.z)
    }
    bind.commit()
  }
}

// Blend each deltoid into the armhole with the shoulder's own frame.
// The forearm solver owns the remaining vertices near the elbow.
const shoulders = new WeakMap<Mesh, ReturnType<typeof shoulderBind>>()
function shoulderBind(mesh: Mesh) {
  const skin = tissue(mesh)
  const { pos, normal, rest, direction } = skin
  const vertices: { i: number; w: number }[] = []
  for (let i = 0; i < pos.count; i++) {
    const w = 1 - ease(pos.getY(i), -0.175, 0.31)
    if (w) vertices.push({ i, w })
  }
  const relative = new Quaternion(),
    back = new Quaternion(),
    p = new Vector3(),
    n = new Vector3(),
    surface = new Vector3()
  const stripes: number[] = mesh.userData.stripes ?? []
  return (body: Quaternion, side: number) => {
    relative.copy(body).invert().multiply(mesh.quaternion)
    back.copy(relative).invert()
    const lift = ease(p.set(0, 1, 0).applyQuaternion(relative).y, -0.96, 0.21)
    const length = Math.max(0.001, mesh.scale.y)
    for (const { i, w } of vertices) {
      p.fromArray(rest, 3 * i)
      n.fromArray(direction, 3 * i)
      p.y *= length
      p.applyQuaternion(relative)
      n.y /= length
      n.applyQuaternion(relative).normalize()
      // Fit the cap to the slope of the clavicle. Shape this region
      // in chest space so it stays smooth even as the arm swings up.
      const k = w * (1 - 0.35 * lift)
      p.x -= side * 0.023 * k
      p.y += 0.009 * k
      const x = side * p.x
      const across = ease(x, -0.067, 0.064)
      const curve = 0.086 + 0.015 * lift - 0.033 * across - 3.4 * p.z * p.z
      const shoulder = ease(p.y, 0.018, 0.059) * w * (1 - ease(x, 0.002, 0.071))
      p.y += (curve - p.y) * shoulder * 0.86
      surface.set(side * 0.32, 1, 6.8 * p.z).normalize()
      n.lerp(surface, shoulder * 0.88)
      blendShoulder(n, surface, side, x, p.y, p.z)
      p.applyQuaternion(back)
      n.applyQuaternion(back)
      n.y *= length
      n.normalize()
      pos.setXYZ(i, p.x, p.y / length, p.z)
      normal.setXYZ(i, n.x, n.y, n.z)
    }
    // The woven stripes form one ribbon from the cuff to the collar.
    // Anchor the inner edge at the neck as the outer edge rolls with the arm.
    for (const start of stripes) {
      for (let j = 0; j < 4; j++) {
        const end = start + 16 + j
        surface.fromBufferAttribute(pos, end)
        surface.y *= length
        surface.applyQuaternion(relative)
        const z = -rest[end * 3 + 2] + 0.012
        for (let row = 0; row < 4; row++) {
          const t = row / 4
          const i = start + 4 * row + j
          p.set(-side * 0.129, 0.082, z).lerp(surface, t)
          p.y += (0.0015 + 0.004 * lift) * Math.sin(Math.PI * t)
          p.z += (surface.z - z) * t * (1 - t) * 0.67
          p.applyQuaternion(back)
          n.set(0.16 * side, 1, z * 4)
            .normalize()
            .applyQuaternion(back)
          n.y *= length
          n.normalize()
          pos.setXYZ(i, p.x, p.y / length, p.z)
          normal.setXYZ(i, n.x, n.y, n.z)
        }
      }
    }
    skin.commit()
    // A long reach can load the shoulder even below chest height.
    return lift + (1 - lift) * 0.56 * ease(length, 0.308, 0.348)
  }
}
export function armhole(mesh: Mesh, body: Quaternion, side: number) {
  let deform = shoulders.get(mesh)
  if (!deform) {
    deform = shoulderBind(mesh)
    shoulders.set(mesh, deform)
  }
  return deform(body, side)
}

// Solve in the forearm's frame with equal units along its three axes.
// A fan can be attached to a camera and the open left hand is reflected,
// so neither a single wrist rotation nor the bone's Y scale suffices.
const sleeves = new WeakMap<Mesh, ReturnType<typeof bindCuff>>()
function bindCuff(arm: Mesh) {
  const { pos, normal, rest, direction, commit } = tissue(arm)
  const { n, rows, side } = arm.userData.sleeve
  const bare = arm.userData.bare
  const seam = (rows - 1) * n
  // The heel can draw the cuff towards the elbow on a bent wrist.
  // Refresh the transition after placing the hand, including the last
  // fixed ring but leaving the ribbed facing and palm boundary intact.
  const normals = surfaceNormals(arm, (i) => {
    const t = pos.getY(i)
    return t > 0.6 && (bare ? i < seam : t < 0.844)
  })
  const vertices: { i: number; t: number; w: number }[] = []
  for (let i = 0; i < pos.count; i++) {
    const t = pos.getY(i)
    if (t <= 0.64 || (bare && i >= seam)) continue
    vertices.push({ i, t, w: ease(t, 0.64, bare ? 0.91 : 0.846) })
  }
  const p = new Vector3(),
    v = new Vector3(),
    vertical = new Vector3(),
    push = new Vector3()
  function pose(length: number, heel: Vector3, across: Vector3, flex: Vector3, size: number, phase: number) {
    // Stretch along the outside of the bend, compress and roll up inside.
    // The piping, ribs and folded facing share the same deformation.
    const shift = heel.y - 0.91 * length
    const stretch = MathUtils.clamp((arm.scale.y - 0.295) * 9, -0.5, 1)
    const twist = bare ? phase : 0.17 * flex.dot(across)
    // The hand is planted by IK. Compress the underside of the cuff
    // against the tabletop without moving the fingers or the elbow.
    // A hand reaching down beside the seat leaves the support plane.
    const m = arm.matrixWorld.elements
    const tip = m[13] + m[5]
    const contact = bare || side > 0 ? 0 : ease(tip, 0.754, 0.782) * (1 - ease(tip, 0.821, 0.868))
    if (contact) {
      vertical.set(m[1], m[5], m[9])
      push.copy(vertical).divide(arm.scale).divide(arm.scale)
    }
    for (const { i, t, w } of vertices) {
      p.fromArray(rest, 3 * i)
      v.fromArray(direction, 3 * i)
      const cs = Math.cos(twist * w),
        sn = Math.sin(twist * w)
      const x = p.x * cs + p.z * sn,
        z = p.z * cs - p.x * sn
      const u = x * across.x + z * across.z
      const fold = flex.x * x + flex.z * z
      const pressure = Math.max(0, fold) * 22
      const ridge = bare ? 0 : (0.008 + 0.062 * pressure - 0.025 * stretch) * (1 - w)
      const waves = Math.sin(63 * t + 45 * u)
      const narrow = bare ? 1 - 0.022 / 0.03 : 0.12
      const width = 1 + w * (size - 1 + (bare ? 0 : 0.025) + ridge * waves)
      const depth = width - w * narrow
      const px = x * depth + u * across.x * w * narrow
      const pz = z * depth + u * across.z * w * narrow
      const along = bare ? 0 : 0.23 * fold + 0.0028 * stretch + 0.002 * pressure
      const y = t * length + w * (shift - along + (t - 0.91) * (Math.min(length, 0.32) - length))
      p.set(px + heel.x * w, y / length, pz + heel.z * w)
      const nx = v.x * cs + v.z * sn,
        nz = v.z * cs - v.x * sn
      const dot = nx * across.x + nz * across.z
      v.set(nx * width - dot * across.x * w * narrow, v.y, nz * width - dot * across.z * w * narrow)
      v.y -= w * (1 - w) * (nx * heel.x + nz * heel.z) * 22
      v.y -= w * ridge * 2.5 * Math.cos(63 * t + 45 * u)
      if (contact) {
        const height = p.dot(vertical) + m[13] - 0.758
        if (height < 0.025) {
          // Smooth the first five millimetres and transport the normal
          // by the inverse transpose of the local compression.
          const r = Math.hypot(height, 0.005)
          const load = 0.5 * contact * (1 - ease(height, 0.008, 0.025))
          p.addScaledVector(push, load * (r - height))
          const slope = 1 - load * (1 - height / r)
          v.addScaledVector(vertical, v.dot(push) * (1 / slope - 1))
        }
      }
      pos.setXYZ(i, p.x, p.y, p.z)
      v.normalize()
      normal.setXYZ(i, v.x, v.y, v.z)
    }
    if (bare) pos.setXYZ(seam + n, heel.x, (heel.y - 0.005) / length, heel.z)
    commit()
  }
  return { pose, seam, pos, normal, normals }
}

const up = new Vector3(0, 1, 0)
export function palmSeam(hand: Mesh, span: number, wristScale = 1) {
  const { position: pos, normal } = hand.geometry.attributes
  for (const a of [pos, normal]) if ('setUsage' in a) a.setUsage(DynamicDrawUsage)
  if (!hand.geometry.boundingSphere) {
    hand.geometry.computeBoundingSphere()
    hand.geometry.boundingSphere!.radius += 0.13
  }
  let shaded = false
  const target = new Matrix4(),
    inverse = new Matrix4(),
    normalToHand = new Matrix3()
  const swing = new Quaternion()
  const x = new Vector3(),
    z = new Vector3(),
    axis = new Vector3()
  const end = new Vector3(),
    heel = new Vector3(),
    point = new Vector3()
  const origin = new Vector3(),
    tip = new Vector3(),
    v = new Vector3()
  const quarter = span / 10
  // These are the last fixed ring on the palm and its four mobile neighbours.
  const limit = 4 * span
  function read(out: Vector3, j: number) {
    return out.fromBufferAttribute(pos, limit + j).applyMatrix4(target)
  }
  const angles = Array.from({ length: span }, (_, i) => {
    const a = 2 * Math.PI * (i / span - 0.2)
    return { sin: Math.sin(a), cos: Math.cos(a) }
  })
  // Keep the analytic palm boundary shared with the wrist.
  const normals = surfaceNormals(hand, (i) => i >= span && i < limit)
  return (arm: Mesh) => {
    let cuff = sleeves.get(arm)
    if (!cuff) {
      cuff = bindCuff(arm)
      sleeves.set(arm, cuff)
    }
    if (!shaded && arm.userData.bare && !Array.isArray(hand.material) && !Array.isArray(arm.material)) {
      // Continue the same grazing highlight from the forearm across the palm.
      hand.material.onBeforeCompile = arm.material.onBeforeCompile
      hand.material.needsUpdate = true
      shaded = true
    }
    hand.updateWorldMatrix(true, false)
    arm.updateWorldMatrix(true, false)
    const length = arm.scale.y / arm.scale.x
    target
      .copy(arm.matrixWorld)
      .invert()
      .multiply(hand.matrixWorld)
      .premultiply(inverse.makeScale(1, length, 1))
    inverse.copy(target).invert()
    normalToHand.setFromMatrix4(target).transpose()
    const side = target.determinant() < 0 ? -1 : 1
    read(x, 3 * quarter).sub(read(v, quarter))
    read(z, 2 * quarter).sub(read(v, 7 * quarter))
    end.copy(v).addScaledVector(z, 0.5)
    const depth = z.length() / 2
    axis.crossVectors(z, x).normalize().multiplyScalar(side)
    const size = wristScale * MathUtils.clamp(x.length() / 0.033, 0.94, 1.16)
    // Transport the thumb side along the shortest arc back to the
    // forearm, so that pronation changes the oval without twisting the skin.
    swing.setFromUnitVectors(axis, up)
    x.applyQuaternion(swing).normalize()
    z.crossVectors(x, up).multiplyScalar(side)
    heel.copy(end).addScaledVector(axis, -0.029)
    heel.y = 0
    heel.clampLength(0, 0.016)
    // When the camera turns, a thick packet can put the near edge of
    // the palm behind its centre. Let the cuff slide back along the arm.
    const clearance = 0.048 + Math.max(0, depth - 0.022) * (1.24 - axis.y) * 1.86
    heel.y = Math.max(0.748 * length, Math.min(length - 0.026, end.y - clearance))
    const phase = Math.atan2(z.x, z.z)
    const step = (2 * Math.PI) / span
    const first = Math.round(phase / step)
    cuff.pose(length, heel, x, axis, size, phase - first * step)
    const rx = 0.03 * size,
      rz = 0.022 * size
    for (let j = 0; j < span; j++) {
      const { sin, cos } = angles[j]
      origin
        .copy(heel)
        .addScaledVector(x, rx * sin)
        .addScaledVector(z, rz * cos)
      v.copy(x)
        .multiplyScalar(sin / rx)
        .addScaledVector(z, cos / rz)
        .normalize()
      v.y = 0.059
      if (arm.userData.bare) {
        const k = cuff.seam + ((first + side * (j - 2 * quarter) + span * 2) % span)
        cuff.pos.setXYZ(k, origin.x, origin.y / length, origin.z)
        cuff.normal.setXYZ(k, v.x, v.y * length, v.z)
      }
      v.applyNormalMatrix(normalToHand)
      normal.setXYZ(j, v.x, v.y, v.z)
      read(tip, j)
      const run = origin.distanceTo(tip)
      // Hermite rails start parallel to the forearm and arrive along
      // the metacarpals. Leave the thumb saddle and all contact points fixed.
      for (let row = 0; row < 4; row++) {
        const t = row / 4
        const base = t * (1 - t)
        point.copy(origin).lerp(tip, t * t * (3 - 2 * t))
        point.y += run * base * (1 - t)
        point.addScaledVector(axis, -run * base * t)
        point.applyMatrix4(inverse)
        pos.setXYZ(j + row * span, point.x, point.y, point.z)
      }
    }
    cuff.normals()
    normals()
    pos.needsUpdate = normal.needsUpdate = true
    if (hand.geometry.boundingBox) hand.geometry.computeBoundingBox()
  }
}
