import {
  Color, DoubleSide, Group, LatheGeometry, Mesh, Quaternion, ShaderMaterial,
  Vector2, Vector3, Vector4, type BufferAttribute, type InterleavedBufferAttribute,
} from 'three'
import { clamp } from './mesh.js'

// One clock for the whole train. The acceleration of a sinusoidal displacement
// is -omega² times that displacement. The surface rises against acceleration,
// with a slight phase lag as the hull changes direction.
const time = { value: 0 }
const rail = { value: new Vector4(0, 0, 0, 0) }
export function trainLiquids(t: number, enabled: boolean) {
  time.value = enabled ? t : 0
  if (!enabled) {
    rail.value.set(0, 0, 0, 0)
    return
  }
  const a = .72 * Math.sin((t - .12) * 1.78)
  const b = .28 * Math.sin((t - .12) * 3.09 + .5)
  const roll = .009 * (a + b)
  const across = .009 * (a * 1.78 ** 2 + b * 3.09 ** 2)
  const jolt = .0038 * 2.82 ** 2 * Math.sin((t - .075) * 2.82)
    + .0014 * 7.64 ** 2 * Math.sin((t - .075) * 7.64)
  // Exaggerate the few millimetres of movement for the small on-screen glasses.
  rail.value.set(6 * (roll + across / 9.81), .14 * jolt, Math.abs(jolt) * 8.5, 1)
}

const vertexShader = /* glsl */ `
uniform float uTime;
uniform vec4 uRail;
uniform vec3 uKick;
uniform vec3 uCenter;
uniform vec2 uHeights;
varying vec3 vWorld;
varying vec3 vNormalWorld;
varying float vWet;
varying float vWave;

#ifdef BOTTLE
// Inside the shoulder, displacement along the bottle axis must also draw
// the meniscus inward. The profile matches the inner lathe in vodkaBottle.
float inside(float y) {
  if (y < .017) return mix(.042, .0435, (y - .011) / .006);
  if (y < .164) return .0435;
  if (y < .177) return mix(.0435, .041, (y - .164) / .013);
  if (y < .194) return mix(.041, .032, (y - .177) / .017);
  if (y < .215) return mix(.032, .014, (y - .194) / .021);
  return mix(.014, .011, (y - .215) / .097);
}
#endif

void main() {
  vec3 p = position;
  // Use world axes, not seat axes. Even a glass cloned onto the attendant's
  // tray follows the same roll as the glasses on the opposite bench.
  mat3 basis = mat3(modelMatrix);
  vec3 offset = basis * (p - uCenter);
  float nearSurface = 1.0 - smoothstep(.001, .014, abs(offset.y));
  float wet = nearSurface * smoothstep(.0, .006, p.y - uHeights.x);
  float up = basis[1].y;
  float amplitude = .00045 + .00082 * uRail.z + .0008 * uKick.z;
  float wave = sin(dot(offset.xz, vec2(148., 88.)) - 12.7 * uTime);
  #ifndef LITE
    wave = .66 * wave + .34 * sin(dot(offset.xz, vec2(-52., 213.)) - 16.4 * uTime);
  #endif
  float shift = dot(offset.xz, uRail.xy + uKick.xy) + amplitude * wave;
  // Fade the secondary motion near a horizontal bottle. Its large, primary
  // free surface is already volume-clipped to the gravity plane on the CPU.
  float amount = wet * uRail.w * smoothstep(.14, .74, abs(up)) * sign(up);
  p.y = clamp(p.y + amount * shift, uHeights.x, uHeights.y);
  #ifdef SHOT
    p.xz *= (.0226 + .005 * (p.y + .067) / .067) /
            (.0226 + .005 * (position.y + .067) / .067);
  #endif
  #ifdef BOTTLE
    p.xz *= min(1., inside(p.y) / max(.0001, length(p.xz)));
  #endif
  vWorld = (modelMatrix * vec4(p, 1.)).xyz;
  vNormalWorld = basis * normal;
  vWet = wet;
  vWave = wave * amount;
  gl_Position = projectionMatrix * viewMatrix * vec4(vWorld, 1.);
}
`
const fragmentShader = /* glsl */ `
uniform vec3 uColor;
varying vec3 vWorld;
varying vec3 vNormalWorld;
varying float vWet;
varying float vWave;
void main() {
  // Derivatives follow the displaced surface, including its little travelling
  // crests. Retain the moulded normals around the edge of the glass.
  vec3 plane = normalize(cross(dFdx(vWorld), dFdy(vWorld)));
  vec3 eye = normalize(cameraPosition - vWorld);
  vec3 wall = gl_FrontFacing ? vNormalWorld : -vNormalWorld;
  float top = smoothstep(.48, .85, abs(plane.y)) * vWet;
  vec3 n = normalize(mix(wall, plane, top));
  float facing = abs(dot(n, eye));
  float fresnel = pow(1. - clamp(facing, 0., 1.), 3.);
  vec3 lamp = normalize(vec3(-.6, .9, .48));
  float light = .81 + .31 * max(0., dot(n, lamp));
  float gloss = pow(max(dot(n, normalize(eye + lamp)), 0.), 52.);
  vec3 color = uColor * light;
  color += vec3(1., .81, .54) * (.27 * gloss + .024 * top * (1. + vWave));
  color += vec3(.64, .84, 1.) * (.12 * fresnel + .019 * top);
  #ifdef TEA
    gl_FragColor = vec4(color, 1.);
  #else
    gl_FragColor = vec4(color, .34 + .15 * top + .23 * fresnel);
  #endif
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`

// The global train motion is shared, but every vessel carries its own damped
// impulse from the hand lifting, clinking and setting it down.
export function liquidShader(kind: 'TEA' | 'BOTTLE' | 'SHOT', lite: boolean) {
  const center = new Vector3()
  const kick = new Vector3()
  const tea = kind === 'TEA'
  const heights = tea ? new Vector2(-.112, 0) : kind === 'SHOT' ? new Vector2(-.067, 0) : new Vector2(.011, .312)
  const material = new ShaderMaterial({
    defines: { [kind]: 1, ...(lite ? { LITE: 1 } : {}) },
    uniforms: {
      uTime: time, uRail: rail, uKick: { value: kick }, uCenter: { value: center },
      uColor: { value: new Color(tea ? 0x7d2606 : 0xacd7e4) }, uHeights: { value: heights },
    },
    vertexShader, fragmentShader, transparent: !tea, depthWrite: tea, side: DoubleSide,
  })
  const last = new Vector3(), speed = new Vector3(), current = new Vector3(), acceleration = new Vector3()
  const rate = new Vector2(), velocity = new Vector3()
  let previous = -Infinity
  function follow(group: Group) {
    const dt = time.value - previous
    previous = time.value
    group.getWorldPosition(current)
    if (!rail.value.w || dt < 0 || dt > .18) {
      speed.setScalar(0)
      rate.setScalar(0)
      kick.setScalar(0)
    } else if (dt > .0001) {
      acceleration.subVectors(current, last).divideScalar(dt)
      velocity.copy(acceleration)
      acceleration.sub(speed).divideScalar(dt)
      speed.copy(velocity)
      const x = clamp(-.013 * acceleration.x, -.14, .14)
      const z = clamp(-.013 * acceleration.z, -.14, .14)
      // Integrate with bounded substeps so the response also works at low FPS.
      const steps = Math.ceil(90 * dt), h = dt / steps
      for (let i = 0; i < steps; i++) {
        rate.x += (360 * (x - kick.x) - 13 * rate.x) * h
        rate.y += (360 * (z - kick.y) - 13 * rate.y) * h
        kick.x += rate.x * h
        kick.y += rate.y * h
      }
      kick.z = Math.max(kick.z * Math.exp(-5 * dt), Math.min(1, acceleration.length() * .04))
    }
    last.copy(current)
  }
  return { material, center, follow }
}

// When the bottom starts showing, the wet area is a circular segment.
// Project dry vertices onto the chord and trim both ends of that chord.
// Merely snapping them to the plane can push them through the glass.
export function dryEdge(
  p: BufferAttribute | InterleavedBufferAttribute, i: number, x: number, z: number,
  dx: number, dz: number, h: number, bottom: number, radius: number
) {
  const slope = Math.hypot(dx, dz)
  const d = clamp(-h / slope, -radius, radius)
  const half = Math.sqrt(Math.max(0, radius * radius - d * d))
  const t = clamp((z * dx - x * dz) / slope, -half, half)
  p.setXYZ(i, (d * dx - t * dz) / slope, bottom, (d * dz + t * dx) / slope)
}

// Free surface of a tapered shot glass. A ray from the axis intersects the
// tilted surface and the inner cone at the same point, rather than reducing
// the height of a fixed-radius cylinder that cuts through the glass.
export function shotLiquid(glass: Group, lite: boolean) {
  const bottom = -.067, full = .058, base = .0226, taper = .005 / -bottom
  const waves = liquidShader('SHOT', lite)
  const rings = lite ? 4 : 9
  // Volume divided by pi. Integrate whole layers analytically and only
  // sample the circular segments between the wet and dry wall contacts.
  const volume = (d: number) => d * (base * base + base * taper * d + taper * taper * d * d / 3)
  function height(fill: number, slope: number) {
    const target = volume(full) * fill
    if (slope < .00001) return (Math.cbrt(base ** 3 + 3 * taper * target) - base) / taper
    let low = -base * slope, high = -bottom - (base - bottom * taper) * slope
    const bands = lite ? 6 : 12
    for (let step = 0; step < 14; step++) {
      const mid = (low + high) / 2
      const start = Math.max(0, (mid - base * slope) / (1 + taper * slope))
      const end = (mid + base * slope) / (1 - taper * slope)
      const dh = (end - start) / bands
      let v = volume(start)
      for (let j = 0; j < bands; j++) {
        const d = start + (j + .5) * dh, r = base + d * taper
        const k = clamp((mid - d) / (r * slope), -1, 1)
        v += dh * r * r * (Math.acos(-k) + k * Math.sqrt(1 - k * k)) / Math.PI
      }
      if (v < target) low = mid
      else high = mid
    }
    return high
  }
  const section = [new Vector2(0, bottom), new Vector2(base, bottom), new Vector2(1, 0)]
  for (let i = 0; i <= rings; i++) section.push(new Vector2(1 - i / rings, 0))
  const geometry = new LatheGeometry(section, lite ? 12 : 20)
  const liquid = new Mesh(geometry, waves.material)
  liquid.name = 'Vodka'
  glass.add(liquid)
  const position = geometry.attributes.position
  const disk = position.clone()
  const normal = new Vector3(), rotation = new Quaternion(), old = new Quaternion()
  let previous = -1
  const setLiquid = (fraction: number) => {
    waves.follow(glass)
    const fill = clamp(fraction, 0, 1)
    glass.getWorldQuaternion(rotation)
    if (previous === fill && old.equals(rotation)) return
    old.copy(rotation)
    previous = fill
    normal.set(0, 1, 0).applyQuaternion(rotation.invert())
    const dx = -normal.x / Math.max(.08, normal.y)
    const dz = -normal.z / Math.max(.08, normal.y)
    const slope = Math.hypot(dx, dz)
    liquid.visible = fill > 0 && normal.y > 0
    if (!liquid.visible) return
    const h = height(fill, slope)
    waves.center.y = bottom + h
    for (let i = 0; i < position.count; i++) {
      if (i % section.length < 2) continue
      const x = disk.getX(i), z = disk.getZ(i)
      const q = dx * x + dz * z
      const y = (h + base * q) / (1 - taper * q)
      if (y < 0 && i % section.length > 2) {
        dryEdge(position, i, x * base, z * base, dx, dz, h, bottom, base)
      } else {
        const radius = base + Math.max(0, y) * taper
        position.setXYZ(i, x * radius, bottom + Math.max(0, y), z * radius)
      }
    }
    position.needsUpdate = true
    geometry.computeVertexNormals()
    geometry.computeBoundingSphere()
  }
  setLiquid(1)
  return setLiquid
}
