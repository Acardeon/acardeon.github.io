import {
  DataTexture, Float32BufferAttribute, Group, LinearFilter,
  LinearMipmapLinearFilter, MathUtils, SRGBColorSpace,
} from 'three'
import { unzlibSync } from 'three/addons/libs/fflate.module.js'
import { neutralFace, type Expression } from './reactions.js'
import { Shape } from './shape.js'
import { neckline } from './skin.js'
import { mioCrown } from './mioLocks.js'
import { neckContour } from './mioBodyData.js'
import { contourRadius } from './mioOutfit.js'
import { milltina } from './mioHeadData.js'

const { clamp, lerp, smoothstep } = MathUtils
const pi = Math.PI
const bell = (t: number) => Math.exp(-t * t)
const tint = (a: number, b: number, amount: number) => {
  const f = clamp(amount, 0, 1)
  const channel = (k: number) => Math.round(lerp((a >> k) & 255, (b >> k) & 255, f))
  return (channel(16) << 16) | (channel(8) << 8) | channel(0)
}

const mouthY = -52.55
const mouthRadius = 8.2
const skin = 0xffeee6
const unpack = (data: string) => unzlibSync(Uint8Array.from(atob(data), c => c.charCodeAt(0)))
let pixels: Uint8Array | undefined

// Synchronous, including the first lobby render, portraits and offline exports.
// The original GLB uses an unlit colour atlas. Keep some of its painted light
// while allowing the cheeks to pick up the compartment's warm lighting.
function faceAtlas() {
  pixels ??= unpack(milltina.atlas)
  const texture = new DataTexture(pixels, 512, 512)
  texture.colorSpace = SRGBColorSpace
  texture.magFilter = LinearFilter
  texture.minFilter = LinearMipmapLinearFilter
  texture.generateMipmaps = true
  texture.needsUpdate = true
  return texture
}

function portrait(lite: boolean) {
  const atlas = faceAtlas()
  const sides = lite ? 40 : 64
  const neckRows = lite ? 7 : 11
  const neck = new Shape(lite)
  // The neck enters the opening below the jaw. Keep it first in the skin
  // buffer so the shared collar solver can bend it without moving the face.
  neck.surface(sides, neckRows + 2, (u, v) => {
    const a = 2 * pi * u - 0.57 * Math.sin(2 * pi * u)
    const s = Math.sin(a), c = Math.cos(a)
    const radius = contourRadius(neckContour, a) * .746
    return [s * radius, lerp(-148, -40 - 7 * c, v), radius * c - 7, tint(0xffe6db, 0xdb9d95, 0.55 * v)]
  })

  function part(key: Exclude<keyof typeof milltina, 'atlas'>, name: string, originX = 0, originY = 0) {
    const mesh = (key === 'skin' ? neck : new Shape()).mesh(name)
    const geo = mesh.geometry
    const packed = unpack(milltina[key])
    const data = new DataView(packed.buffer, packed.byteOffset, packed.byteLength)
    const count = data.getUint16(0, true), indices = data.getUint16(2, true)
    const start = geo.attributes.position.count
    const size = start + count
    const xyz = new Float32Array(3 * size), normals = new Float32Array(3 * size)
    const rgb = new Float32Array(3 * size).fill(1), uv = new Float32Array(2 * size)
    xyz.set(geo.attributes.position.array)
    normals.set(geo.attributes.normal.array)
    rgb.set(geo.attributes.color.array)
    for (let i = 0; i < start; i++) {
      uv[2 * i] = 0.5
      uv[2 * i + 1] = 0.68
    }
    let off = 4
    for (let i = start; i < size; i++, off += 13) {
      xyz[3 * i] = data.getInt16(off, true) / 100 - originX
      xyz[3 * i + 1] = data.getInt16(off + 2, true) / 100 - originY
      xyz[3 * i + 2] = data.getInt16(off + 4, true) / 100
      for (let j = 0; j < 3; j++) normals[3 * i + j] = data.getInt8(off + 6 + j) / 127
      uv[2 * i] = data.getUint16(off + 9, true) / 65535
      uv[2 * i + 1] = data.getUint16(off + 11, true) / 65535
    }
    const faces = Array.from(geo.index!.array)
    for (let i = 0; i < indices; i++, off += 2) faces.push(start + data.getUint16(off, true))
    geo.setIndex(faces)
    geo.setAttribute('position', new Float32BufferAttribute(xyz, 3))
    geo.setAttribute('normal', new Float32BufferAttribute(normals, 3))
    geo.setAttribute('color', new Float32BufferAttribute(rgb, 3))
    geo.setAttribute('uv', new Float32BufferAttribute(uv, 2))
    mesh.material.vertexColors = key === 'skin'
    mesh.material.map = atlas
    mesh.material.emissiveMap = atlas
    mesh.material.emissive.setScalar(0.39)
    mesh.material.color.setScalar(0.64)
    mesh.material.specular.setScalar(0.004)
    mesh.position.set(originX, originY, 0)
    return mesh
  }
  const model = part('skin', 'Face')
  const eyes = new Group()
  eyes.name = 'Eyes'
  const gaze = part('pupils', 'Gaze')
  const white = part('whites', 'Sclera')
  const lash = part('lashes', 'Lashes')
  const brows = [part('leftBrow', 'Brow', -44, 34), part('rightBrow', 'Brow', 44, 34)]
  eyes.add(white, gaze)
  // Slide the irises along the cornea so the far eye stays inside its lid.
  const p = gaze.geometry.attributes.position
  const slide = new Float32BufferAttribute(new Float32Array(p.count * 3), 3)
  for (let i = 0; i < p.count; i++) slide.setZ(i, -0.29 * Math.sign(p.getX(i)))
  gaze.geometry.morphTargetsRelative = true
  gaze.geometry.morphAttributes.position = [slide]
  gaze.updateMorphTargets()
  const skip = sides * (neckRows + 2)
  // The source is a static OBJ conversion. Move the orbital rim with
  // the lashes. Blend the motion out before it reaches the bridge or brow.
  const eyelids = [model, lash].map(mesh => {
    const pos = mesh.geometry.attributes.position
    const rows = []
    const lashLine = mesh === lash
    for (let i = mesh === model ? skip : 0; i < pos.count; i++) {
      const x = Math.abs(pos.getX(i)), y = pos.getY(i), z = pos.getZ(i)
      const w = mesh === lash ? 1 : smoothstep(x, 12, 24) * (1 - smoothstep(x, 58, 75)) *
        smoothstep(y, -31, -15) * (1 - smoothstep(y, 10, 28)) * smoothstep(z, 40, 61)
      if (w) rows.push({ i, y, z, w, edge: -6 + 0.0065 * (x - 42) ** 2 })
    }
    return { pos, rows, lashLine }
  })
  let last = 1
  function blink(aperture: number) {
    if (aperture === last) return
    last = aperture
    eyes.scale.y = aperture
    eyes.position.y = -6 * (1 - aperture)
    for (const { pos, rows, lashLine } of eyelids) {
      for (const { i, y, z, w, edge } of rows) {
        const f = (1 - aperture) * w
        const upper = y > -4
        // Keep the dark edge just above the skin when the lids meet.
        const rim = lashLine && upper ? 0.21 * clamp(y - 8, -5, 6) : 0
        pos.setY(i, lerp(y, edge + rim, f))
        pos.setZ(i, z + f * (lashLine ? 1.65 : upper ? -1 : 2))
      }
      pos.needsUpdate = true
    }
  }
  return { model, eyes, gaze, lash, brows, blink, skip, sides, neckRows }
}

function mouth(lite: boolean) {
  const b = new Shape(lite)
  const n = lite ? 21 : 31
  // Use one continuous strip from the lower lip to the upper lip. On such
  // a small mouth the outline needs to grow with the opening of the jaw.
  const rows = 17
  const targets = ['Smile', 'Frown', 'Jaw'].map((name) => {
    const shape = new Float32BufferAttribute(new Float32Array(n * rows * 3), 3)
    shape.name = name
    return shape
  })
  b.surface(
    n,
    rows,
    (u, v) => {
      const t = 2 * u - 1
      const r = Math.sqrt(Math.max(0, 1 - t * t))
      const edge = clamp(4 * v - 2, -1, 1)
      const pad = Math.max(0, Math.abs(4 * v - 2) - 1)
      const y = 0.21 * t * t - 0.17 * t + edge * (0.54 + pad * (edge > 0 ? 1.07 : 1.52)) * r
      const z = 92.35 - 3.1 * t * t + r * (0.51 * Math.sin(pi * pad) - 2.4 * pad * pad)
      const i = b.vertexCount
      targets[0].setXYZ(i, 3.7 * t, 3.4 * t * t + edge * 1.74 * r, 1.75 + 2.45 * r * Math.max(0, edge) - 1.38 * t * t)
      targets[1].setXYZ(i, -0.5 * t, -4 * t * t, 1.3)
      targets[2].setXYZ(i, 0.8 * t, -4.2 + edge * 5.9 * r, 1.95 + r * (1.7 * r + 4.5 * Math.max(0, edge)))
      const shade = tint(0x62273a, 0xe4667b, Math.max(0, -edge) ** 2 * r)
      const lip = tint(edge < 0 ? 0xf9b8b2 : 0xe9999f, skin, pad ** 2)
      return [mouthRadius * t, y, z, pad ? lip : shade]
    },
    false
  )
  const outline = b.mesh('Mouth')
  outline.geometry.morphTargetsRelative = true
  outline.geometry.morphAttributes.position = targets
  outline.updateMorphTargets()
  return outline
}

type MuscleRig = (
  mesh: ReturnType<Shape['mesh']>,
  middle: number,
  width: number,
  mouth?: boolean,
  skip?: number
) => (smile: number, dismay: number, open: number) => void

export function mioFace(lite: boolean, muscles: MuscleRig) {
  const head = new Group(),
    sculpture = new Group()
  head.name = 'Head'
  head.scale.setScalar(1.055)
  sculpture.name = 'Sculpture'
  sculpture.scale.setScalar(0.001)
  const { model, sides, neckRows, eyes, gaze, lash, brows, blink: closeEyes, skip } = portrait(lite)
  const throat = neckline(model, head, sides, neckRows, 0.041)
  const lips = new Group(),
    outline = mouth(lite)
  lips.position.y = mouthY
  lips.add(outline)
  const flex = muscles(model, mouthY, mouthRadius, false, skip)
  sculpture.add(model, mioCrown(), eyes, lash, ...brows, lips)
  const chin = new Group(),
    anchor = new Group()
  chin.name = 'Chin'
  chin.position.set(0, -0.081, 0.074)
  anchor.name = 'Lips'
  anchor.position.set(0, mouthY * 0.001, 0.103)
  head.add(sculpture, chin, anchor)

  function pose(t: number, x = 0, y = 0, anger = 0, drink = 0, smoke = 0, mood: Expression = neutralFace) {
    const purse = Math.max(drink, smoke) * (1 - mood.jaw)
    const smile = mood.smile * (1 - purse) * (1 - anger) * 0.87
    const dismay = clamp(mood.dismay * (1 - purse) + anger * 0.75 + mood.focus * 0.26, 0, 1)
    const surprise = mood.surprise * (1 - purse)
    const open = Math.max(mood.jaw, surprise * 0.87)
    flex(smile, dismay, open)
    const weights = outline.morphTargetInfluences!
    weights[0] = smile
    weights[1] = dismay
    weights[2] = open
    lips.scale.set(1 - 0.19 * purse, 1 - 0.26 * purse + 0.14 * open, 1 + 0.026 * purse)
    lips.position.y = mouthY - 0.76 * dismay

    const cycle = t % 5.86
    const blink = Math.max(
      mood.blink ?? 0,
      bell((cycle - 1.72) / 0.068),
      bell((cycle - 4.65) / 0.079),
      0.79 * bell((cycle - 4.93) / 0.052)
    )
    const aperture =
      (1 - 0.97 * blink) * (1 + 0.12 * surprise - 0.115 * smile - 0.24 * anger - 0.14 * purse - 0.06 * mood.focus)
    closeEyes(aperture)
    gaze.position.set(clamp(x * 408 + 0.36 * Math.sin(2.6 * t), -3.4, 3.4), clamp(y * 268, -1.1, 1.1), 0)
    gaze.morphTargetInfluences![0] = gaze.position.x
    for (const brow of brows) {
      const s = Math.sign(brow.position.x)
      brow.rotation.z = s * (0.26 * anger + 0.095 * mood.focus - 0.16 * mood.dismay - 0.052 * smile)
      brow.position.y = 34 - 4.8 * anger + 4.5 * surprise + (2 + 0.75 * s) * smile + 0.28 * Math.sin(2.8 * t)
    }
  }
  return { head, eyes, pose, throat }
}
