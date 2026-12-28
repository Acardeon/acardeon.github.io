import {
  BufferAttribute, BufferGeometry, Color, DynamicDrawUsage, Mesh, MeshPhongMaterial,
  Quaternion, Vector3, type Object3D,
} from 'three'
import { clamp } from './mesh.js'
import { step } from './throw.js'

const { cos, sin, PI } = Math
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
        sign, angle: [0.889, 0.986, 0.795][i], outer: [0.42, 0.98, 0.08][i], front: true,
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
  const crown = new Color(0xc8b6ce)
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
        c.lerp(crown, (1 - step(0.12, 0.28, u)) * 0.81)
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
  const temple = new Vector3(), scalpNormal = new Vector3(), n = new Vector3()
  const tangent = new Vector3(), widthAxis = new Vector3(), normalAxis = new Vector3(), center = new Vector3()
  const lag = new Vector3(), speed = new Vector3(), goal = new Vector3(), spring = new Vector3()
  let time = -1, active = 0
  function pose(t: number, clear: number) {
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
          .multiplyScalar(head.scale.x).applyQuaternion(rot).add(origin)
      if (front) {
        scalp(0, 0.067, 0.076)
        scalp(1, 0.022, 0.099)
        scalp(2, -0.044, 0.101)
      } else {
        scalp(0, 0.106, 0.068)
        scalp(1, 0.048 + 0.008 * sin(3.71 * k), 0.093)
        scalp(2, -0.034, 0.101)
      }
      // Stay outside the cheeks as the head turns. The roll of the
      // shoulder takes over gradually from the rotation of the skull.
      const turn = a + yaw * 0.69 + (front ? -0.04 : 0.42 * outer) * sign
      guides[3].set(0.127 * sin(turn) + 0.65 * origin.x, 1.054 + 0.33 * (guides[2].y - 1.1),
        0.126 * cos(turn) + 0.56 * origin.z)
      const wave = 0.008 * sin(time * 1.9 + outer + sign) + 0.005 * sin(time * 3.1 + k)
      for (let i = 4; i <= 8; i++) {
        const f = (i - 4) / 4
        const y = mix(0.997, 1.156 - length, f)
        const drift = f * (0.038 * gravity.x + 1.24 * dx + f * wave)
        const lift = f * (lag.y - goal.y + 0.013 * cos(1.38 * time + k))
        if (front) {
          const x = 0.068 + 0.037 * outer - sin(f * PI) * (0.014 + 0.014 * active) + f * (0.012 * sign + 0.004 * sin(k))
          const cloth = step(0.982, 0.88, y) * step(0.73, 0.835, y)
          const z = 0.109 - 0.017 * outer + 0.023 * sin(f * PI) + 0.043 * f + 0.013 * cloth
          guides[i].set(sign * x + 0.35 * drift, y + lift,
            z + Math.max(0, 0.076 * gravity.z) * f + 0.39 * dz * f)
        } else {
          const flow = sin(PI * f) * (0.025 + 0.027 * sin(time * 1.36 + 4 * outer + sign * 2))
          const x = (0.136 + 0.035 * f + flow) * outer + f * f * 0.029 * sin(4 * k) + 0.013 * f * sin(6 * f + 4 * outer + sign)
          const z = -0.132 + 0.036 * outer ** 2 - 0.032 * f - 0.018 * sin(PI * f)
            - 0.007 * sin(4 * k + f * 3) + 0.028 * f * f * cos(4 * k + time * 1.2)
          guides[i].set(sign * x + drift, y + lift, z + dz * f + 0.027 * gravity.z * f)
        }
      }
      // Smooth the corner over the shoulder, especially in profile.
      guides[3].multiplyScalar(0.56).addScaledVector(guides[2], 0.22).addScaledVector(guides[4], 0.22)
      guides[4].multiplyScalar(0.62).addScaledVector(guides[3], 0.22).addScaledVector(guides[5], 0.16)
      for (let row = 0; row <= segments; row++) {
        const u = row / segments
        const i = Math.min(7, Math.floor(row / divisions))
        const v = row / divisions - i, vv = v * v, vvv = v * vv
        const b = guides[i], c = guides[i+1], p = guides[Math.max(0,i-1)], q = guides[Math.min(8,i+2)]
        // Catmull-Rom centre and its analytic derivative.
        center.copy(b).multiplyScalar(1 - 2.5 * vv + 1.5 * vvv)
          .addScaledVector(c, 0.5 * v + 2 * vv - 1.5 * vvv)
          .addScaledVector(p, -0.5 * v + vv - 0.5 * vvv).addScaledVector(q, 0.5 * (vvv - vv))
        tangent.copy(b).multiplyScalar(-5 * v + 4.5 * vv)
          .addScaledVector(c, 0.5 + 4 * v - 4.5 * vv)
          .addScaledVector(p, -0.5 + 2 * v - 1.5 * vv).addScaledVector(q, 1.5 * vv - v).normalize()
        const twist = mix(a + yaw, front ? sign * 0.18 : sign * (PI - 0.26 * outer), step(0.13, 0.63, u))
        widthAxis.set(cos(twist), 0, -sin(twist)).lerp(temple, 1 - step(0.13, 0.39, u))
        normalAxis.crossVectors(tangent, widthAxis).normalize()
        widthAxis.crossVectors(normalAxis, tangent)
        const taper = (1 - 0.988 * step(0.66 + 0.11 * sin(k), 1, u)) * (0.12 + 0.88 * step(0, 0.155, u))
        const blend = 1 - step(0.115, 0.305, u)
        if (blend) scalpNormal.set(0, 0.025, -0.005).multiplyScalar(head.scale.x)
          .applyQuaternion(rot).add(origin).sub(center).negate().normalize()
        const w = lock.width * taper * (1 - 0.24 * step(0.3, 0, u))
        const d = lock.depth * taper
        for (const [x, z] of ring) {
          points.setXYZ(index,
            center.x + w * x * widthAxis.x + d * z * normalAxis.x,
            center.y + w * x * widthAxis.y + d * z * normalAxis.y,
            center.z + w * x * widthAxis.z + d * z * normalAxis.z)
          const inv = 1 / Math.sqrt(d*d*x*x + w*w*z*z)
          n.set(
            inv * (d*x*widthAxis.x + w*z*normalAxis.x),
            inv * (d*x*widthAxis.y + w*z*normalAxis.y),
            inv * (d*x*widthAxis.z + w*z*normalAxis.z))
          if (blend) n.lerp(scalpNormal, blend).normalize()
          normals.setXYZ(index++, n.x, n.y, n.z)
        }
      }
    }
    points.needsUpdate = normals.needsUpdate = true
  }
  return { pose, follow }
}
