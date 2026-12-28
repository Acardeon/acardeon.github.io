import {
  BufferAttribute, DynamicDrawUsage, Matrix4, Mesh, Quaternion, Vector3, type Object3D,
} from 'three'
import { mioLengths } from './mioLocks.js'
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

// Bind the original vertices to the two temple locks and two ponytails.
// All seams, including duplicated UVs, use the same height-based weights.
// The first station on each curve is rigidly attached to the crown.
function guide(front: boolean, sign: number, lite: boolean) {
  const count = (front ? 16 : 24) * (lite ? 1 : 2)
  const top = front ? -0.007 : 0.064, bottom = front ? -0.31 : -0.66
  const rows = Array.from({ length: count + 1 }, (_, j) => {
    const y = mix(top, bottom, j / count)
    const x = front ? 0.097 - 0.015 * step(0, -0.08, y) + 0.016 * step(-0.2, -0.28, y)
      : 0.14 - 0.015 * step(0.06, -0.05, y) + 0.057 * step(-0.074, -0.32, y)
    const z = front ? 0.031 + 0.072 * step(-0.01, -0.09, y) + 0.03 * step(-0.12, -0.28, y)
      : -0.096 - 0.075 * step(0.08, -0.061, y) - 0.02 * step(-0.11, -0.32, y)
    return {
      rest: new Vector3(x * sign, y, z), center: new Vector3(), turn: new Quaternion(),
      frame: new Matrix4(),
    }
  })
  return { sign, front, rows, top, count, bottom }
}

export function mioHair(chest: Object3D, neck: Object3D, head: Object3D, lite: boolean) {
  const geo = mioLengths()
  const crown = head.getObjectByName('Crown') as Mesh
  const hair = new Mesh(geo, crown.material)
  hair.name = 'MioHair'
  hair.frustumCulled = false
  chest.add(hair)

  const points = geo.getAttribute('position') as BufferAttribute
  const normals = geo.getAttribute('normal') as BufferAttribute
  points.setUsage(DynamicDrawUsage)
  normals.setUsage(DynamicDrawUsage)
  const position = points.array.slice(), normal = normals.array.slice()
  const locks = [-1, 1].flatMap(sign => [guide(true, sign, lite), guide(false, sign, lite)])
  const frames = locks.flatMap(lock => lock.rows.map(row => row.frame.elements))
  const starts = locks.map(lock => frames.indexOf(lock.rows[0].frame.elements))
  const bone = new Uint8Array(points.count), weight = new Float32Array(points.count)
  for (let i = 0; i < points.count; i++) {
    // Ponytails occupy the top band of the original Sky_Blue UV atlas.
    const id = (points.getX(i) < 0 ? 0 : 2) + (geo.attributes.uv.getY(i) < 0.57 ? 1 : 0)
    const { top, bottom, count } = locks[id]
    const row = clamp((top - points.getY(i) * 0.001) * count / (top - bottom), 0, count)
    const j = Math.min(count - 1, Math.floor(row))
    bone[i] = starts[id] + j
    weight[i] = row - j
  }

  // Blend two adjacent local transforms, including the artist's split
  // normals. Avoid allocating vectors or recalculating faces per vertex.
  function deform() {
    for (let i = 0; i < points.count; i++) {
      const a = frames[bone[i]], b = frames[bone[i] + 1], t = weight[i]
      const k = 3 * i
      const x = position[k] * 0.001, y = position[k + 1] * 0.001, z = position[k + 2] * 0.001
      const nx = normal[k], ny = normal[k + 1], nz = normal[k + 2]
      for (let j = 0; j < 3; j++) {
        const u = mix(a[j], b[j], t), v = mix(a[j + 4], b[j + 4], t), w = mix(a[j + 8], b[j + 8], t)
        points.array[k + j] = u * x + v * y + w * z + mix(a[j + 12], b[j + 12], t)
        normals.array[k + j] = (u * nx + v * ny + w * nz) / head.scale.x
      }
    }
    points.needsUpdate = normals.needsUpdate = true
  }

  // The short wisps at the cheek can brush the raised collar in a deep
  // bow. Curl their ends outwards around the temples as the chin lowers.
  const bangs = crown.geometry.getAttribute('position') as BufferAttribute
  const browNormals = crown.geometry.getAttribute('normal') as BufferAttribute
  const tips: { i: number, x: number, y: number, z: number, amount: number, lift: number, nx: number, nz: number }[] = []
  for (let i = 0; i < bangs.count; i++) {
    const x = bangs.getX(i), y = bangs.getY(i), z = bangs.getZ(i)
    const amount = step(24, -45, y) * step(35, 57, Math.abs(x)) * Math.max(step(74, 83, z), step(-7, -24, y) * step(23, 58, z))
    const lift = step(95, -14, y) * step(53, 24, Math.abs(x)) * step(87, 108, z)
    if (amount || lift) tips.push({ i, x, y, z, amount, lift, nx: browNormals.getX(i), nz: browNormals.getZ(i) })
  }
  let lastBend = 0
  function curl(down: number) {
    const bow = step(0.16, 0.77, down), tuck = step(0.63, 0.92, down)
    if (lastBend === bow + tuck) return
    lastBend = bow + tuck
    for (const { i, x, y, z, amount, lift, nx, nz } of tips) {
      const t = bow * amount
      const angle = 0.63 * t * Math.sign(x), s = sin(angle), c = cos(angle)
      bangs.setXYZ(i, c * x + s * z, y + 28 * t + 42 * lift * tuck, c * z - s * x - 4 * lift * tuck * step(104, 115, z))
      browNormals.setXYZ(i, c * nx + s * nz, browNormals.getY(i), c * nz - s * nx)
    }
    bangs.needsUpdate = browNormals.needsUpdate = true
  }

  const rot = new Quaternion(), inverse = new Quaternion(), origin = new Vector3(), forward = new Vector3(), gravity = new Vector3()
  const target = new Vector3(), offset = new Vector3(), previous = new Vector3()
  const level = new Quaternion(), up = new Vector3(0, 1, 0)
  const lag = new Vector3(), speed = new Vector3(), goal = new Vector3(), spring = new Vector3()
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
    const tip = step(0, 0.85, forward.y)
    const bow = step(0.11, 0.76, -forward.y)
    curl(-forward.y)
    chin.set(0, -0.044, 0.043).multiply(head.scale).applyQuaternion(rot).add(origin)
    sleeves()
    // When the fan comes close to the blouse the front locks slide into
    // the space behind the knuckles instead of curling over the cards.
    const holding = limbs[3]
    const wrist = limit.addVectors(holding.from, holding.delta)
    const wristY = wrist.y
    const tuck = arms.length === 2 ? step(0.237, 0.177, wrist.z) * step(0.135, 0.05, Math.abs(wrist.x)) : 0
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
    for (const { sign, front, rows, count } of locks) {
      for (let j = 0; j <= count; j++) {
        const { rest, center, turn } = rows[j]
        const y = rest.y
        const release = front ? step(-0.012, -0.146, y) : step(0.062, -0.262, y)
        const f = front ? step(-0.073, -0.316, y) : step(-0.035, -0.656, y)
        const wave = 0.008 * sin(time * 1.9 + sign + 2 * f) + 0.005 * sin(time * 3.1 + sign * 2 - f)
        const drift = f * (0.038 * gravity.x + 1.24 * dx + f * wave)
        const lift = f * (lag.y - goal.y + 0.013 * cos(1.38 * time + sign * 2))
        // First unwind pitch and roll, then turn round the cheek or nape.
        // Blending the rotation along the arc avoids cutting through the head.
        level.setFromAxisAngle(up, yaw * (1 - release) + f * (4 * wave + 1.7 * dx))
        turn.copy(rot).slerp(level, release)
        center.copy(rest).multiply(head.scale).applyQuaternion(turn).add(origin)
        if (!j) continue
        if (front) {
          const cloth = step(-0.115, -0.245, y)
          target.set(rest.x - sign * 0.014 * active * sin(f * PI) + 0.35 * drift, 1.156 + y + lift,
            0.132 + 0.042 * cloth + Math.max(0, gravity.z * 0.076) * f + 0.39 * dz * f)
        } else {
          const flow = sin(PI * f) * (0.012 + 0.024 * sin(time * 1.36 + sign * 2))
          target.set(rest.x + sign * flow + drift, 1.156 + y + lift,
            rest.z + dz * f + 0.027 * gravity.z * f + 0.024 * f * f * cos(3 * f + time * 1.2 + sign))
        }
        center.lerp(target, front ? release : step(0.044, -0.217, y))
        const guard = front ? step(-0.008, -0.066, y) : step(0.064, 0, y)
        const radius = front ? 0.02 : 0.033
        if (y > -0.24) {
          clearCollar(center, guard * radius)
          clearHead(center, origin, front ? 0.100 + (0.03 + 0.037 * bow + 0.009 * tip) * step(-0.006, -0.049, y) : 0.164 * guard)
          if (front) clearHead(center, chin, 0.084 + 0.021 * guard)
          clearCollar(center, guard * radius)
        }
        if (y < -0.07) clearSleeves(center, radius)
        if (front && f > 0) {
          const contact = tuck * step(0.15, 0.049, Math.abs(wristY - center.y)) * step(0.05, 0.57, f)
          center.z -= contact * (above(center.z, 0.141) - 0.141)
        }
      }
      // Smooth contact transitions while leaving the seam exactly on the skull.
      for (let pass = front ? (lite ? 1 : 3) : (lite ? 4 : 15); pass > 0; pass--) {
        previous.copy(rows[0].center)
        for (let j = 1; j < count; j++) {
          const c = rows[j].center
          target.copy(c).multiplyScalar(0.5).addScaledVector(previous, 0.25).addScaledVector(rows[j + 1].center, 0.25)
          previous.copy(c)
          c.copy(target)
        }
      }
      for (const { rest, center, turn, frame } of rows) {
        offset.copy(rest).multiply(head.scale).applyQuaternion(turn).negate().add(center)
        frame.compose(offset, turn, head.scale)
      }
    }
    deform()
  }
  return { pose, follow }
}
