import {
  Color, Group, LatheGeometry, Mesh, Quaternion, ShaderMaterial, Sphere,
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
#ifdef TEA
varying vec3 vLocal;
varying vec3 vRay;
varying vec3 vAxis;
varying float vDepth;
#endif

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
  float height = offset.y;
  vec2 slope = uRail.xy;
  #ifdef BOTTLE
    // The entire bottle volume was clipped to this moving plane on the CPU.
    height -= dot(offset.xz, uKick.xy);
  #else
    slope += uKick.xy;
  #endif
  float nearSurface = 1.0 - smoothstep(.001, .014, abs(height));
  float wet = nearSurface * smoothstep(.0, .006, p.y - uHeights.x);
  float up = basis[1].y;
  float amplitude = .00045 + .00082 * uRail.z + .0013 * min(1., abs(uKick.z) + 3. * length(uKick.xy));
  float wave = sin(dot(offset.xz, vec2(148., 88.)) - 12.7 * uTime);
  #ifndef LITE
    wave = .66 * wave + .34 * sin(dot(offset.xz, vec2(-52., 213.)) - 16.4 * uTime);
  #endif
  // The axisymmetric mode pushes the centre and the edges in opposite
  // directions. Its mean height over the disk is zero.
  #ifdef SHOT
    float radius = .0226 + .005 * (uCenter.y + .067) / .067;
  #elif defined(BOTTLE)
    float radius = inside(uCenter.y);
  #else
    float radius = .0356;
  #endif
  float radial = clamp(1. - 2. * dot(offset.xz, offset.xz) / (radius * radius), -1., 1.);
  float shift = dot(offset.xz, slope) + amplitude * wave + .0045 * uKick.z * radial;
  // Fade the secondary motion near a horizontal bottle. Its large, primary
  // free surface is already volume-clipped to the gravity plane on the CPU.
  float amount = wet * uRail.w * smoothstep(.14, .74, abs(up)) * sign(up);
  p.y = clamp(p.y + amount * shift, uHeights.x, uHeights.y);
  #ifdef TEA
    // Both meshes have the same ring along the waterline. Lift its edge
    // by a fraction of a millimetre where the tea wets the glass.
    p.y = min(-.0005, p.y + .00082 * wet * smoothstep(.0334, .0356, length(p.xz)));
    vLocal = p;
    vAxis = basis[1];
    vDepth = -offset.y;
  #endif
  #ifdef SHOT
    p.xz *= (.0226 + .005 * (p.y + .067) / .067) /
            (.0226 + .005 * (position.y + .067) / .067);
  #endif
  #ifdef BOTTLE
    p.xz *= min(1., inside(p.y) / max(.0001, length(p.xz)));
  #endif
  vWorld = (modelMatrix * vec4(p, 1.)).xyz;
  #ifdef TEA
    vRay = (vWorld - cameraPosition) * basis;
  #endif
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
#ifdef TEA
varying vec3 vLocal;
varying vec3 vRay;
varying vec3 vAxis;
varying float vDepth;

// Trace the sightline as far as the opposite wall, bottom or tilted
// waterline. A thin layer at the edge transmits much more light.
float thickness(vec3 eye) {
  vec3 ray = normalize(vRay);
  float a = dot(ray.xz, ray.xz);
  float b = dot(ray.xz, vLocal.xz);
  float c = dot(vLocal.xz, vLocal.xz) - .0356 * .0356;
  float d = a < .00001 ? .15 : (sqrt(max(0., b*b - a*c)) - b) / a;
  if (ray.y < -.0001) d = min(d, (vLocal.y + .112) / -ray.y);
  if (eye.y < -.0001) d = min(d, vDepth / -eye.y);
  return max(0., d);
}
#endif
void main() {
  // Derivatives follow the displaced surface, including its little travelling
  // crests. Retain the moulded normals around the edge of the glass.
  vec3 plane = normalize(cross(dFdx(vWorld), dFdy(vWorld)));
  vec3 eye = normalize(cameraPosition - vWorld);
  vec3 wall = gl_FrontFacing ? vNormalWorld : -vNormalWorld;
  float top = smoothstep(.48, .85, abs(plane.y)) * vWet;
  #ifdef TEA
    top = smoothstep(.04, .23, abs(dot(plane, vAxis)));
  #endif
  vec3 n = normalize(mix(wall, plane, top));
  float facing = abs(dot(n, eye));
  float fresnel = pow(1. - clamp(facing, 0., 1.), 3.);
  vec3 lamp = normalize(vec3(-.6, .9, .48));
  float light = .81 + .31 * max(0., dot(n, lamp));
  float gloss = pow(max(dot(n, normalize(eye + lamp)), 0.), 52.);
  #ifdef TEA
    float d = thickness(eye);
    vec3 transmit = exp(-vec3(22., 44., 72.) * d);
    vec3 color = mix(uColor, vec3(1., .49, .043), transmit) * light;
    color *= .67 + .33 * exp(-max(0., vDepth) * 55.);
    float edge = top * smoothstep(.0334, .03555, length(vLocal.xz));
    vec3 bounce = reflect(-eye, normalize(mix(n, vec3(0., 1., 0.), .52)));
    float window = smoothstep(.59, .93, dot(bounce, normalize(vec3(-.86, .46, .22))));
    color += vec3(1., .57, .16) * (.22 * edge + .018 * top * (1. + vWave));
    color += vec3(.55, .81, 1.) * .085 * window * top;
    color += vec3(1., .91, .79) * (.54 * gloss + .12 * fresnel + .16 * edge * gloss);
    float alpha = .25 + .61 * (1. - exp(-30. * d)) + .13 * fresnel + .18 * edge;
    gl_FragColor = vec4(color, min(.91, alpha + .23 * gloss));
  #else
    vec3 color = uColor * (.64 + .31 * light);
    color += vec3(1., .85, .59) * (.46 * gloss + .067 * top * (1. + vWave));
    color += vec3(.64, .84, 1.) * (.24 * fresnel + .058 * top);
    gl_FragColor = vec4(color, .16 + .22 * top + .31 * fresnel + .18 * gloss);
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
      uColor: { value: new Color(tea ? 0x742603 : 0xacd7e4) }, uHeights: { value: heights },
    },
    vertexShader, fragmentShader, transparent: true, depthWrite: false,
  })
  const motion = inertia(kind, kick)
  return { material, center, ...motion }
}

// Track a point inside the liquid rather than the rim pivot. Tilting or
// rolling the vessel in place therefore imparts momentum as well as lifting it.
function inertia(kind: 'TEA' | 'BOTTLE' | 'SHOT', kick: Vector3) {
  const last = new Vector3(), current = new Vector3(), speed = new Vector3(), velocity = new Vector3()
  const force = new Vector3(), rate = new Vector3()
  const rotation = new Quaternion(), old = new Quaternion(), delta = new Quaternion()
  const depth = kind === 'BOTTLE' ? .087 : kind === 'TEA' ? -.064 : -.039
  const frequency = kind === 'BOTTLE' ? 16 : kind === 'TEA' ? 19 : 23
  const damping = 5.7
  const omega = Math.sqrt(frequency ** 2 - damping ** 2)
  let previous = -Infinity, previousDt = 0, previousFill = 0
  function follow(group: Group, fill = 1) {
    const dt = time.value - previous
    group.getWorldQuaternion(rotation)
    current.set(0, depth, 0).applyMatrix4(group.matrixWorld)
    if (!rail.value.w || dt < 0 || dt > .18 || current.distanceTo(last) > .12 + 5 * dt) {
      speed.setScalar(0)
      rate.setScalar(0)
      kick.setScalar(0)
      previousDt = 0
    } else if (dt > .0001) {
      velocity.subVectors(current, last).divideScalar(dt)
      force.subVectors(velocity, speed).multiplyScalar(2 / (dt + (previousDt || dt)))
      previousDt = dt
      speed.copy(velocity)
      delta.copy(old).invert().premultiply(rotation)
      const spin = (delta.w < 0 ? -2 : 2) / dt
      const stream = kind === 'SHOT' ? Math.max(0, (fill - previousFill) / dt) : 0
      force.set(
        clamp(-.043 * force.x + .025 * spin * delta.z, -.22, .22),
        clamp(-.043 * force.z - .025 * spin * delta.x, -.22, .22),
        clamp(-.071 * force.y - .014 * (spin * delta.y) ** 2 - .39 * stream, -1, 1)
      )
      // Closed-form damped oscillator over this frame. Keep the same
      // phase on a 30 Hz phone and a 120 Hz desktop, with no long-frame
      // integration spikes. Z is the signed splash after a vertical impact.
      const decay = Math.exp(-damping * dt)
      const c = decay * Math.cos(omega * dt), s = decay * Math.sin(omega * dt) / omega
      for (const axis of ['x', 'y', 'z'] as const) {
        const x = kick[axis] - force[axis], v = rate[axis]
        kick[axis] = force[axis] + x * c + (v + damping * x) * s
        rate[axis] = v * c - (frequency ** 2 * x + damping * v) * s
      }
      if (kick.lengthSq() < 1e-9 && rate.lengthSq() < 1e-6) {
        kick.setScalar(0)
        rate.setScalar(0)
      }
    }
    previousFill = fill
    previous = time.value
    old.copy(rotation)
    last.copy(current)
  }
  return { kick, follow }
}

// A narrow reflection of the window and its brass mullion, plus a softer
// light opposite. Keep the centre clear enough to see the spoon through it.
export function glassWall() {
  return new ShaderMaterial({
    transparent: true,
    depthWrite: false,
    vertexShader: /* glsl */ `
      varying vec3 vNormalWorld;
      varying vec3 vEye;
      void main() {
        vec4 p = modelMatrix * vec4(position, 1.);
        vNormalWorld = mat3(modelMatrix) * normal;
        vEye = cameraPosition - p.xyz;
        gl_Position = projectionMatrix * viewMatrix * p;
      }`,
    fragmentShader: /* glsl */ `
      varying vec3 vNormalWorld;
      varying vec3 vEye;
      void main() {
        vec3 n = normalize(vNormalWorld), eye = normalize(vEye);
        float fresnel = pow(1. - clamp(dot(n, eye), 0., 1.), 3.);
        vec3 reflection = reflect(-eye, n);
        vec2 azimuth = reflection.xz / max(.001, length(reflection.xz));
        float window = pow(max(0., dot(azimuth, vec2(-.96, .28))), 62.);
        float frame = pow(max(0., dot(azimuth, vec2(-1., 0.))), 420.);
        float lamp = pow(max(0., dot(azimuth, vec2(.8, -.6))), 118.);
        vec3 tint = mix(vec3(.69, .85, 1.), vec3(1., .77, .44), lamp);
        float shine = (.24 * window + .13 * frame + .16 * lamp) * (1. - abs(reflection.y));
        gl_FragColor = vec4(tint, .022 + .36 * fresnel + shine);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  })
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
  geometry.boundingSphere = new Sphere(new Vector3(0, -.041, 0), .053)
  const liquid = new Mesh(geometry, waves.material)
  liquid.name = 'Vodka'
  glass.add(liquid)
  const position = geometry.attributes.position
  const disk = position.clone()
  const normal = new Vector3(), rotation = new Quaternion(), old = new Quaternion()
  let previous = -1
  const setLiquid = (fraction: number) => {
    const fill = clamp(fraction, 0, 1)
    waves.follow(glass, fill)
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
  }
  setLiquid(1)
  return setLiquid
}
