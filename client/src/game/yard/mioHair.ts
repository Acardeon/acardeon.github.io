import {
  BufferAttribute, BufferGeometry, Color, DynamicDrawUsage, Mesh, MeshPhongMaterial,
  Quaternion, Vector3, type Object3D,
} from 'three'
import { clamp } from './mesh.js'
import { step } from './throw.js'

const { cos, sin, PI } = Math
type Arm = { upper: Object3D; lower: Object3D }

// Blend out a constraint over the last few millimetres of clearance.
function above(value: number, floor: number, margin = 0.009) {
  const d = value - floor
  if (d >= margin) return value
  if (d <= -margin) return floor
  return floor + (d + margin) ** 2 / (4 * margin)
}

const mix = (a: number, b: number, u: number) => a + (b - a) * u

// Each lock is an oval sweep. Scalp coordinates follow the skull, two
// guides route the hair round the collar and the loose ends trail the
// shoulders. All locks share a single indexed mesh and material.
export function mioHair(chest: Object3D, neck: Object3D, head: Object3D, lite: boolean) {
  const edges = lite ? 5 : 8
  const divisions = lite ? 2 : 3
  const segments = 8 * divisions
  const locks: {
    sign: number, angle: number, outer: number, front: boolean, width: number, depth: number, length: number
  }[] = []
  for (const sign of [-1, 1]) {
    const count = lite ? 6 : 9
    for (let i = 0; i < count; i++) {
      const u = (i + 0.5) / count
      locks.push({
        sign, angle: 1.60 + u * (PI - 1.60), outer: 1 - u, front: false,
        width: (lite ? 0.031 : 0.022) * (1 + 0.1 * cos(4 * i)), depth: 0.014,
        length: 0.598 + 0.054 * cos(i * 1.94 + sign) + 0.058 * sin(PI * u),
      })
    }
    for (let i = 0; i < (lite ? 2 : 3); i++) {
      locks.push({
        sign, angle: [1.052, 1.144, 0.982][i], outer: [0.42, 0.98, 0.08][i], front: true,
        width: [0.012, 0.006, 0.0019][i], depth: [0.008, 0.004, 0.0015][i],
        length: [0.359, 0.291, 0.225][i] + 0.051 * sign,
      })
    }
  }
  const geo = new BufferGeometry()
  const size = locks.length * (segments + 1) * edges
  const points = new BufferAttribute(new Float32Array(size * 3), 3).setUsage(DynamicDrawUsage)
  const normals = new BufferAttribute(new Float32Array(size * 3), 3).setUsage(DynamicDrawUsage)
  const colors = new BufferAttribute(new Float32Array(size * 3), 3)
  const indices = []
  const ring = Array.from({ length: edges }, (_, i) => [cos(2 * PI * i / edges), sin(2 * PI * i / edges)])
  const crown = new Color(0xcebed1)
  const shade = new Color(0x927c9f)
  let index = 0
  for (const [k, lock] of locks.entries()) {
    const tone = new Color([0xd8c8d8, 0xe7dbe3, 0xbbaac4, 0xd3c2d7, 0xd1bbd1][k % 5])
    const gleam = new Color(0xfffaff)
    for (let row = 0; row <= segments; row++) {
      const u = row / segments
      for (let j = 0; j < edges; j++, index++) {
        const [x, z] = ring[j]
        const c = tone.clone().multiplyScalar(0.62 + 0.28 * Math.abs(z) + 0.09 * cos(9 * u + k))
        const band = Math.exp(-(((u - 0.39 + 0.027 * x + 0.037 * sin(k)) / 0.046) ** 2))
        c.lerp(gleam, (0.04 + 0.27 * band + (j === 1 ? 0.17 : 0)) * (0.67 + 0.3 * sin(k + 4 * u)))
        const shadow = 1 - step(0.26, 0.58, u)
        c.lerp(shade, (lock.front ? 0.25 : 0.39) * shadow + Math.abs(x) ** 6 * 0.19)
        c.lerp(crown, (1 - step(0.14, 0.33, u)) * 0.92)
        colors.setXYZ(index, c.r, c.g, c.b)
        if (row === segments) continue
        const next = index + (j === edges - 1 ? 1 - edges : 1)
        indices.push(index, next, index + edges, next, next + edges, index + edges)
      }
    }
  }
  geo.setAttribute('position', points)
  geo.setAttribute('normal', normals)
  geo.setAttribute('color', colors)
  geo.setIndex(indices)
  const hair = new Mesh(geo, new MeshPhongMaterial({ vertexColors: true, specular: 0x403341, shininess: 53 }))
  hair.name = 'MioHair'
  hair.frustumCulled = false
  chest.add(hair)

  const guides = Array.from({ length: 9 }, () => new Vector3())
  const rot = new Quaternion(), inverse = new Quaternion(), origin = new Vector3(), forward = new Vector3(), gravity = new Vector3()
  const temple = new Vector3(), scalpNormal = new Vector3(), crownCenter = new Vector3(), n = new Vector3()
  const tangent = new Vector3(), widthAxis = new Vector3(), normalAxis = new Vector3(), center = new Vector3()
  const lag = new Vector3(), speed = new Vector3(), goal = new Vector3(), spring = new Vector3()
  const centers = Array.from({ length: segments + 1 }, () => new Vector3())
  const lift = new Quaternion(), high = new Quaternion(), low = new Quaternion(), scalpSide = new Vector3()
  const limit = new Vector3(), chin = new Vector3()
  const limbs = Array.from({ length: 4 }, () => ({
    from: new Vector3(), delta: new Vector3(), length2: 1, radius: 0,
  }))
  let arms: readonly Arm[] = []
  function sleeves() {
    for (let i = 0; i < arms.length; i++) {
      const arm = arms[i]
      for (let j = 0; j < 2; j++) {
        const c = limbs[2 * i + j]
        const bone = j ? arm.lower : arm.upper
        c.from.subVectors(bone.position, chest.position).applyQuaternion(inverse)
        c.delta.set(0, bone.scale.y, 0).applyQuaternion(bone.quaternion).applyQuaternion(inverse)
        c.length2 = Math.max(0.001, c.delta.lengthSq())
        c.radius = j ? 0.065 : 0.058
      }
    }
  }

  // Guide the tresses across the collar before allowing them to fall.
  // Tilting the chin upwards raises the path over the nape, rather than
  // rotating the back of the hair through the shoulder seam.
  function clearCollar(c: Vector3, r: number) {
    const top = 1.051 + r
    const front = Math.abs(c.z) - r
    const lift = 1 - step(0.078, 0.111, front)
    c.y += lift * (above(c.y, top, 0.017) - c.y)
  }

  function clearHead(c: Vector3, pivot: Vector3, radius: number) {
    const dy = c.y - pivot.y
    const need = radius * radius - dy * dy
    if (need <= 0) return
    const x = c.x - pivot.x, z = c.z - pivot.z
    const length = Math.max(0.0001, Math.hypot(x, z))
    const offset = above(length, Math.sqrt(need)) / length - 1
    c.x += x * offset
    c.z += z * offset
  }

  function clearSleeves(c: Vector3, r: number) {
    for (let i = 0; i < 2 * arms.length; i++) {
      const l = limbs[i]
      limit.subVectors(c, l.from)
      const t = clamp(limit.dot(l.delta) / l.length2, 0, 1)
      limit.addScaledVector(l.delta, -t)
      const m = l.radius + r + 0.008
      // The tresses lie between the sleeves. Let them slide inwards
      // when an elbow swings behind the waist or across the chest.
      const offset2 = limit.y ** 2 + limit.z ** 2
      if (offset2 >= (m + 0.044) ** 2 || Math.abs(limit.x) > m + 0.08) continue
      const axis = limit.x * (i < 2 ? 1 : -1)
      const need = Math.sqrt(above(m * m - offset2, 0, 0.0015))
      const pull = (above(axis, need, 0.016) - axis) * step(m + 0.044, m, Math.sqrt(offset2))
      c.x += i < 2 ? pull : -pull
    }
  }
  let time = -1, active = 0
  function pose(t: number, clear: number, rig?: readonly Arm[]) {
    if (rig) arms = rig
    const dt = t - time
    active = clamp(clear, 0, 1)
    time = t
    follow(dt)
  }

  // A second head solve (following a card in the same frame) must not
  // advance the spring again. Reset on pause, seeks or a suspended tab.
  function follow(dt = 0) {
    rot.copy(neck.quaternion).multiply(head.quaternion)
    origin.copy(head.position).applyQuaternion(neck.quaternion).add(neck.position)
    forward.set(0, 0, 1).applyQuaternion(rot)
    const yaw = Math.atan2(forward.x, forward.z)
    gravity.set(0, -1, 0).applyQuaternion(inverse.copy(chest.quaternion).invert())
    // Pivot the flowing lengths over the crown when looking up. Only
    // the roots turn fully with the head, keeping the nape uncreased.
    const tip = step(0, 0.85, forward.y)
    const turnAmount = step(0.19, 0.86, Math.max(Math.abs(forward.x), -forward.y))
    // Distances on the skull scale with the model. The extra clearance
    // for the thickness of a lock and the collar stays in chest space.
    const headSize = Math.max(head.scale.x, head.scale.y, head.scale.z) / 1.13
    lift.set(0, Math.sin(yaw / 2), 0, Math.cos(yaw / 2))
    high.copy(rot).slerp(lift, tip * 0.35)
    low.copy(rot).slerp(lift, tip * 0.84)
    chin.set(0, -0.044, 0.043).multiply(head.scale).applyQuaternion(rot).add(origin)
    crownCenter.set(0, 0.025, -0.005).multiply(head.scale).applyQuaternion(rot).add(origin)
    sleeves()
    goal.set(0.051 * forward.x + 0.095 * gravity.x, 0.018 * forward.y, 0.024 * gravity.z - 0.036 * forward.y)
    if (time === 0 || dt < 0 || dt > 0.25) {
      lag.copy(goal)
      speed.setScalar(0)
    } else if (dt > 0) {
      const n = Math.ceil(100 * dt), h = dt / n
      for (let i = 0; i < n; i++) {
        spring.subVectors(goal, lag).multiplyScalar(68).addScaledVector(speed, -11)
        speed.addScaledVector(spring, h)
        lag.addScaledVector(speed, h)
      }
    }
    const dx = clamp(lag.x - goal.x, -0.058, 0.058)
    const dz = clamp(lag.z - goal.z, -0.031, 0.031)
    index = 0
    for (const [k, lock] of locks.entries()) {
      const { sign, angle, front, outer, length } = lock
      const a = angle * sign
      temple.set(cos(a), 0, -sin(a)).applyQuaternion(rot)
      const scalp = (i: number, y: number, radius: number) =>
        guides[i].set(sin(a) * radius, y, cos(a) * (radius + 0.012) - 0.005)
          .multiply(head.scale).applyQuaternion(front || i === 0 ? rot : i === 1 ? high : low).add(origin)
      if (front) {
        scalp(0, 0.067, 0.095)
        scalp(1, 0.022, 0.106)
        scalp(2, -0.044, 0.103)
      } else {
        scalp(0, 0.106, 0.068)
        scalp(1, 0.048 + 0.008 * sin(3.71 * k), 0.096 + 0.004 * tip)
        scalp(2, -0.034, 0.103 + 0.003 * turnAmount)
      }
      // Stay outside the cheeks as the head turns. The roll of the
      // shoulder takes over gradually from the rotation of the skull.
      const turn = a + yaw * (front ? 0.69 : 0.52) + (front ? -0.04 : 0.42 * outer) * sign
      guides[3].set(0.127 * sin(turn) + 0.65 * origin.x, 1.054 + 0.33 * (guides[2].y - 1.1),
        0.126 * cos(turn) + (front ? 0.56 : 0.13) * origin.z)
      const wave = 0.008 * sin(time * 1.9 + outer + sign) + 0.005 * sin(time * 3.1 + k)
      for (let i = 4; i <= 8; i++) {
        const f = (i - 4) / 4
        const y = mix(1.012, 1.156 - length, f)
        const drift = f * (0.038 * gravity.x + 1.24 * dx + f * wave)
        const lift = f * (lag.y - goal.y + 0.013 * cos(1.38 * time + k))
        if (front) {
          const x = 0.068 + 0.037 * outer - sin(f * PI) * (0.014 + 0.014 * active) + f * (0.012 * sign + 0.004 * sin(k))
          const cloth = step(0.982, 0.88, y) * step(0.73, 0.835, y)
          const z = 0.118 - 0.013 * outer + 0.023 * sin(f * PI) + 0.043 * f + 0.013 * cloth
          guides[i].set(sign * x + 0.35 * drift, y + lift,
            z + Math.max(0, 0.076 * gravity.z) * f + 0.39 * dz * f)
        } else {
          const flow = sin(PI * f) * (0.025 + 0.027 * sin(time * 1.36 + 4 * outer + sign * 2))
          const x = (0.136 + 0.035 * f + flow) * outer + f * f * 0.029 * sin(4 * k) + 0.013 * f * sin(6 * f + 4 * outer + sign)
          const z = -0.134 + 0.016 * outer ** 2 - 0.032 * f - 0.018 * sin(PI * f)
            - 0.007 * sin(4 * k + f * 3) + 0.028 * f * f * cos(4 * k + time * 1.2)
          guides[i].set(sign * x + drift, y + lift, z + dz * f + 0.027 * gravity.z * f)
        }
      }
      // Smooth the corner over the shoulder, especially in profile.
      guides[3].multiplyScalar(0.56).addScaledVector(guides[2], 0.22).addScaledVector(guides[4], 0.22)
      guides[4].multiplyScalar(0.92).addScaledVector(guides[5], 0.08)
      for (let row = 0; row <= segments; row++) {
        const u = row / segments
        const i = Math.min(7, Math.floor(row / divisions))
        const v = row / divisions - i, vv = v * v, vvv = v * vv
        const b = guides[i], c = guides[i+1], p = guides[Math.max(0,i-1)], q = guides[Math.min(8,i+2)]
        // Constrain the Catmull-Rom centre, then fit a frame to the corrected curve.
        center.copy(b).multiplyScalar(1 - 2.5 * vv + 1.5 * vvv)
          .addScaledVector(c, 0.5 * v + 2 * vv - 1.5 * vvv)
          .addScaledVector(p, -0.5 * v + vv - 0.5 * vvv).addScaledVector(q, 0.5 * (vvv - vv))
        const r = (front ? lock.width : 0.021) * step(0.1, 0.35, u)
        if (u > 0.14 && u <= 0.57) {
          clearCollar(center, r)
          const guard = step(0.14 - 0.044 * tip, 0.27, u)
          const radius = front
            ? 0.105 * headSize + (0.014 + 0.01 * tip + 0.021 * step(0.35, 0.76, -forward.y)) * guard
            : (0.106 + 0.006 * tip) * headSize + (0.009 + 0.005 * cos(a) ** 2 + tip * 0.008) * guard
          clearHead(center, origin, radius)
          if (front) clearHead(center, chin, 0.089 * headSize + 0.01 * guard)
          clearCollar(center, r)
          if (!front) clearHead(center, origin, radius)
        }
        if (u > 0.44) clearSleeves(center, r)
        centers[row].copy(center)
      }
      // Relax local kinks between contacts. The denser desktop mesh
      // needs more passes for the same physical smoothing distance.
      for (let pass = lite ? 1 : 4; pass > 0; pass--) {
        tangent.copy(centers[0])
        for (let row = 1; row < segments; row++) {
          const prev = centers[row]
          center.copy(prev).multiplyScalar(0.5).addScaledVector(tangent, 0.25).addScaledVector(centers[row + 1], 0.25)
          tangent.copy(prev)
          prev.copy(center)
        }
      }
      for (let row = 0; row <= segments; row++) {
        const u = row / segments
        center.copy(centers[row])
        // Attach the first cross-section rigidly to the scalp. Relaxing
        // the adjacent row must not move the root as the gaze changes.
        if (row === 0) tangent.set(sin(a), front ? -4 : -2, cos(a)).applyQuaternion(rot)
        else tangent.subVectors(centers[Math.min(row + 1, segments)], centers[row - 1])
        // Bias the section downwards over the shoulder so its frame
        // never flips when a lock flattens against the collar.
        tangent.y -= (0.084 / divisions) * step(0.13, 0.3, u) * step(0.63, 0.49, u)
        tangent.normalize()
        const twist = mix(a + yaw, front ? sign * 0.18 : sign * (PI - 0.26 * outer), step(0.13, 0.63, u))
        widthAxis.set(cos(twist), 0, -sin(twist)).lerp(temple, 1 - step(0.13, 0.39, u))
        normalAxis.crossVectors(tangent, widthAxis).normalize()
        if (u > 0.17 && u < 0.57) {
          const pivot = step(0.17, 0.29, u) * step(0.57, 0.44, u)
          scalpSide.subVectors(center, origin).normalize()
          normalAxis.lerp(scalpSide, pivot * 0.68)
        }
        widthAxis.crossVectors(normalAxis, tangent).normalize()
        normalAxis.crossVectors(tangent, widthAxis)
        const taper = (1 - 0.988 * step(0.66 + 0.11 * sin(k), 1, u)) * (0.12 + 0.88 * step(0, 0.155, u))
        const blend = 1 - step(0.14, 0.32, u)
        const w = lock.width * taper * (1 - 0.31 * step(0.4, 0, u))
        const d = lock.depth * taper * (0.24 + 0.76 * step(0.15, 0.3, u))
        for (const [x, z] of ring) {
          const px = center.x + w * x * widthAxis.x + d * z * normalAxis.x
          const py = center.y + w * x * widthAxis.y + d * z * normalAxis.y
          const pz = center.z + w * x * widthAxis.z + d * z * normalAxis.z
          points.setXYZ(index, px, py, pz)
          const inv = 1 / Math.sqrt(d*d*x*x + w*w*z*z)
          n.set(
            inv * (d*x*widthAxis.x + w*z*normalAxis.x),
            inv * (d*x*widthAxis.y + w*z*normalAxis.y),
            inv * (d*x*widthAxis.z + w*z*normalAxis.z))
          // Match the crown lighting across the full width of a root.
          // A single normal per ring makes the back look faceted.
          if (blend) {
            scalpNormal.set(px, py, pz).sub(crownCenter).normalize()
            n.lerp(scalpNormal, blend).normalize()
          }
          normals.setXYZ(index++, n.x, n.y, n.z)
        }
      }
    }
    points.needsUpdate = normals.needsUpdate = true
  }
  return { pose, follow }
}
