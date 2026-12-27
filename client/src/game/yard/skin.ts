import { DynamicDrawUsage, MathUtils, Mesh, Object3D, Quaternion, Vector3 } from 'three'
import { Shape } from './shape.js'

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

// The base lies below the collar. The upper rings travel with the jaw,
// allowing the head to reach a cup without sliding the neck out of a shirt.
export function neckline(height: number, tint: number, lite: boolean) {
  const shape = new Shape(lite)
  const base = height - 0.096
  shape.surface(lite ? 16 : 28, lite ? 9 : 15, (u, v) => {
    const a = 2 * Math.PI * u,
      y = 0.986 + (base + 0.064 - 0.986) * v
    const front = Math.max(0, Math.cos(a))
    const clavicle = 1 - ease(v, 0, 0.49)
    const tendons = Math.exp(-((Math.abs(Math.sin(a)) - 0.35 - 0.5 * v) ** 2) / 0.024) * front
    const r = 0.056 + 0.028 * clavicle + 0.01 * ease(v, 0.52, 1) + 0.0045 * tendons
    return [Math.sin(a) * r, y, 0.004 + Math.cos(a) * (r * 0.937 + 0.004 * front), tint]
  })
  const mesh = shape.mesh('Nape'),
    skin = tissue(mesh)
  const color = mesh.geometry.getAttribute('color')
  const weights: number[] = []
  for (let i = 0; i < skin.pos.count; i++) {
    const y = skin.pos.getY(i)
    const w = ease(y, 1.008, base + 0.048)
    weights.push(w)
    const occlusion = 0.81 + 0.11 * Math.cos(21 * (y - 1.043)) - 0.105 * w
    color.setXYZ(i, color.getX(i) * occlusion, color.getY(i) * occlusion, color.getZ(i) * occlusion)
  }
  const p = new Vector3(),
    n = new Vector3(),
    d = new Vector3()
  const pivot = new Vector3(0, base, 0.019)
  function pose(neck: Object3D) {
    const { pos, normal, rest, direction } = skin
    for (let i = 0; i < pos.count; i++) {
      const w = weights[i]
      p.fromArray(rest, i * 3)
      d.copy(p).sub(pivot).applyQuaternion(neck.quaternion).add(neck.position)
      p.lerp(d, w)
      n.fromArray(direction, i * 3)
      n.lerp(d.copy(n).applyQuaternion(neck.quaternion), w).normalize()
      pos.setXYZ(i, p.x, p.y, p.z)
      normal.setXYZ(i, n.x, n.y, n.z)
    }
    skin.commit()
  }
  return { mesh, pose }
}

// Soft weights for the lumbar spine, ribcage and clavicles. Garment
// stitching and buttons have the same weights as the surrounding cloth.
export function suit(mesh: Mesh, width: number, collar = 0.94, belt = 0.56) {
  const bind = tissue(mesh)
  const { pos, normal, rest, direction } = bind
  const influence: { left: boolean; upper: number; lower: number; chest: number }[] = []
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i),
      y = pos.getY(i)
    const side = ease(Math.abs(x) / width, 0.39, 1)
    const upper = side * ease(y, collar - 0.115, collar + 0.05)
    const lower = 1 - ease(y, belt, collar - 0.047)
    const chest = ease(y, belt + 0.045, collar - 0.03) * (1 - ease(y, collar - 0.03, collar + 0.063))
    influence.push({ left: x > 0, upper, lower, chest })
  }
  const lift = new Quaternion(),
    offset = new Vector3(),
    p = new Vector3(),
    n = new Vector3()
  const pivot = new Vector3(0, belt, 0)
  return (rotation: Quaternion, left: number, right: number, inhale: number) => {
    lift.identity().slerp(rotation, 0.61).invert()
    for (let i = 0; i < pos.count; i++) {
      const { upper, lower, chest, left: side } = influence[i]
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
      // Share a field of normals on the exposed deltoid and chest. Unlike
      // a jacket, a bare shoulder has no seam in the reflected light.
      if (mesh.userData.bare && Math.abs(p.x) > 0.126 && p.y > collar - 0.115) {
        const k = ease(Math.abs(p.x), 0.126, 0.165) * ease(p.y, collar - 0.115, collar - 0.045)
        offset.set(Math.sign(p.x) * Math.max(0, Math.abs(p.x) - 0.177), p.y - collar, p.z * 0.85).normalize()
        n.lerp(offset, k).normalize()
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
      p.x -= side * 0.039 * k
      p.y += 0.009 * k
      const x = side * p.x
      const across = ease(x, -0.067, 0.064)
      const curve = 0.083 + 0.015 * lift - 0.03 * across - 3.4 * p.z * p.z
      const shoulder = ease(p.y, 0.018, 0.059) * w * (1 - ease(x, 0.002, 0.071))
      p.y += (curve - p.y) * shoulder * 0.86
      surface.set(side * 0.32, 1, 6.8 * p.z).normalize()
      n.lerp(surface, shoulder * 0.88)
      if (mesh.userData.bare) {
        surface.set(side * Math.max(0, x + 0.029), p.y, p.z * 0.85).normalize()
        n.lerp(surface, (1 - ease(x, -0.018, 0.04)) * ease(p.y, -0.097, -0.037))
      }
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
          p.set(-side * 0.129, 0.087, z).lerp(surface, t)
          p.y += (0.0025 + 0.009 * lift) * Math.sin(Math.PI * t)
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
    return lift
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
