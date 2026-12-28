import { unzlibSync } from 'three/addons/libs/fflate.module.js'
import { contours, waistPanel } from './mioBodyData.js'
import { Shape, type Band, type XYZ } from './shape.js'

const tau = Math.PI * 2
const sides = [-1, 1]
const rib = 0x453747
const facing = 0x211c28
const jersey = 0xfffaff

// Keep the triangle layout of the imported waist, including the seam
// joining it to the unchanged upper half of the white top.
function decodePanel() {
  const bytes = unzlibSync(Uint8Array.from(atob(waistPanel), c => c.charCodeAt(0)))
  const data = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  let offset = 2
  const vertices: XYZ[] = []
  for (let i = 0; i < data.getUint16(0, true); i++, offset += 6) {
    vertices.push([data.getInt16(offset, true) / 20000, data.getInt16(offset + 2, true) / 20000,
      data.getInt16(offset + 4, true) / 20000])
  }
  const triangles = new Uint16Array((data.byteLength - offset) / 2)
  for (let i = 0; i < triangles.length; i++) triangles[i] = data.getUint16(offset + 2 * i, true)
  return { vertices, triangles }
}
let panel: ReturnType<typeof decodePanel> | undefined

// Mirror the sampled half sections about the spine. Sample the garment
// and its piping at the same angle, even on the coarser mobile topology.
export function contourRadius(section: number[], a: number) {
  const u = Math.acos(Math.cos(a)) * (section.length - 1) / Math.PI
  const i = Math.min(section.length - 2, Math.floor(u))
  return (section[i] + (section[i + 1] - section[i]) * (u - i)) * 0.1
}

// All the seams are bound to the same chest space as the cloth. The
// shoulder solver and breathing weights can move the jacket as one mesh.
export function mioJacket(coat: number, trim: number, lite: boolean) {
  const b = new Shape(lite)
  const n = lite ? 24 : 40
  // y, half width, depth, centre z, angle of the open zipper, waistband
  const rows = [
    [.532, .117, .081, .003, .12, facing],
    [.540, .127, .092, .003, .13, rib],
    [.548, .128, .093, .003, .14, rib],
    [.551, .128, .093, .003, .14, trim],
    [.555, .128, .093, .003, .15, trim],
    [.558, .128, .093, .003, .15, rib],
    [.563, .127, .092, .003, .15, rib],
    [.566, .127, .092, .003, .15, trim],
    [.570, .127, .092, .003, .16, trim],
    [.573, .127, .092, .003, .16, rib],
    [.579, .126, .091, .003, .16, facing],
    [.589, .129, .093, .004, .18],
    [.611, .122, .089, .004, .19],
    [.638, .109, .080, .004, .22],
    [.672, .098, .074, .004, .25],
    [.706, .096, .073, .005, .28],
    [.748, .103, .078, .006, .33],
    [.771, .110, .085, .006, .36],
    [.791, .116, .094, .008, .38],
    [.813, .123, .104, .013, .41],
    [.835, .129, .111, .017, .44],
    [.855, .132, .115, .020, .48],
    [.874, .135, .116, .020, .51],
    [.905, .139, .109, .015, .55],
    [.935, .141, .100, .008, .57],
    [.967, .140, .090, .003, .56],
    [.988, .130, .084, .003, .55],
    [1.006, .111, .078, .006, .54],
    [1.018, .090, .074, .008, .49],
    [1.026, .078, .070, .010, .592],
  ]
  // The raglan seam draws the jacket in by 5 mm at the upper chest.
  // Keep the jersey's full width there before tapering to the collar.
  const shirt: Band[] = rows.slice(16).map(([y, w, d, z]) => [y, w - (y === .935 ? .012 : .017), d - .012, 0, z])
  panel ??= decodePanel()
  b.loft(shirt, jersey, 40, 1, 'bottom')
  b.panel(panel.vertices, panel.triangles, jersey, Array.from({ length: 40 }, (_, i) => i))
  const shirtVertices = b.vertexCount
  // Narrow binding on the neckline of the white top.
  b.loft([
    [1.013, .071, .065, 0, .009],
    [1.020, .069, .065, 0, .009],
    [1.025, .060, .063, 0, .010],
    [1.028, .053, .061, 0, .010],
  ], 0xe9e1ef, n)

  const drape = (i: number, a: number, lift: number): XYZ => {
    const [y, w, d, z] = rows[i]
    // Compression folds run out from the gathered hem and the two
    // underarms. Keep the welts and zip on top of the folds.
    const tuck = i > 10 ? Math.exp(-(((y - .613) / .046) ** 2)) : 0
    const underarm = Math.exp(-(((y - .81) / .072) ** 2)) * Math.abs(Math.sin(a)) ** 4
    const tension = Math.exp(-(((y - .775) / .064) ** 2))
    const fold = .004 * tuck * Math.cos(10 * a + y * 30) + .003 * underarm * Math.sin(61 * y + 4 * a)
      + .0022 * tension * Math.sin(102 * y - 5 * Math.abs(Math.sin(a)))
    const sn = Math.sin(a), cs = Math.cos(a)
    const section = contours[Math.max(0, i - 9)]
    let width = w, depth = d
    if (y <= .748) {
      // The knit band holds the hip line. Let the fabric relax into
      // the original waist and gradually return to the existing chest.
      const r = contourRadius(section, a)
      const hip = i < 10
      const side = hip ? .67 : .665 + .042 * Math.min(1, Math.max(0, (y - .64) / .064))
      const wrap = hip ? .45 : y === .748 ? .64 : 1
      const wx = side * r * .001 + .017
      const dz = .000717 * r + .012
      width = hip ? w + .014 + wrap * (wx - .146) : w + wrap * (wx - w)
      depth = hip ? d + .004 + wrap * (dz - .097) : d + wrap * (dz - d)
    } else if (section) {
      // Preserve the front and fit the back, shoulder blades and armholes
      // to the source sections. Stop at the existing collar.
      const back = Math.min(1, Math.max(0, -cs * 2.4))
      const fit = Math.max(back, Math.min(1, Math.max(0, (y - .935) / .032))) *
        Math.min(1, (1.018 - y) / .04)
      const sx = section[16], sz = cs > 0 ? section[0] : section[32]
      const ratio = 10 * contourRadius(section, Math.atan2(sn * sx, cs * sz)) / Math.hypot(sn * sx, cs * sz)
      const factor = 1 + .68 * fit * Math.max(-.14, Math.min(.09, ratio - 1))
      width *= factor
      depth *= factor
    }
    return [sn * (width + lift + fold), y, z + cs * (depth + lift + fold)]
  }
  b.surface(n + 1, rows.length, (u, v) => {
    const i = Math.round(v * (rows.length - 1))
    const split = rows[i][4]
    const angle = split + (tau - split * 2) * u
    const highlight = Math.sin(21 * angle + 1.7)
    const dye = rows[i][5] ?? coat
    const tint = i <= 10 && dye === rib && highlight < -.3 ? 0x372d40 : dye
    return [...drape(i, angle, 0), tint]
  }, false)
  // Rib-knit collar drops slightly at the two front ends.
  const collar = [
    [1.007, .090, .085, facing],
    [1.019, .089, .081, rib],
    [1.028, .086, .079, rib],
    [1.032, .085, .078, trim],
    [1.036, .083, .077, rib],
    [1.045, .078, .073, rib],
    [1.048, .073, .069, facing],
    [1.044, .068, .064, facing],
  ]
  b.surface(n + 1, collar.length, (u, v) => {
    const [y, w, d, color] = collar[Math.round(v * (collar.length - 1))]
    // Both ends of the folded rib turn back into the zip facing.
    // Keep the inside layer behind the seam as its radius decreases.
    const opening = .472 + .288 * (1 - v) ** 1.4 + .108 * Math.max(0, 7 * v - 5)
    const a = opening + (tau - opening * 2) * u
    return [w * Math.sin(a), y - .032 * Math.max(0, Math.cos(a)) ** 3, .010 + d * Math.cos(a), color]
  }, false)
  for (const side of sides) {
    // Roll the facing into the opening, past the edge of the inner shirt.
    b.surface(6, rows.length, (u, v) => {
      const i = Math.round(v * (rows.length - 1))
      const [inset, radius, dye] = [
        [-.015, -.020, facing], [-.020, -.004, facing],
        [-.015, .001, 0x756473], [.012, .002, 0x706171],
        [.036, .003, rib], [.075, .001, facing],
      ][Math.round(u * 5)]
      const end = i === rows.length - 1
      return [...drape(i, side * (rows[i][4] + inset), radius - (end ? .006 : 0)), dye]
    }, false, side < 0)
    const welt = rows.slice(12, 17).map((_, i) => drape(i + 12, side * (.65 + i * .126), .0015))
    b.tube(welt, [.002, .006, .006, .006, .002], facing, 6, 9)
    b.tube(welt.map(([x, y, z]): XYZ => [x - side * .004, y, z + .004]), .002, rib, 5, 9)
    if (!lite) {
      // Raglan seams from the collar to the two underarms.
      for (const back of [false, true]) {
        const start = rows.findIndex(([y]) => y >= .874)
        const seam = rows.slice(start).map((_, i) => {
          const a = 1.42 - .063 * i
          return drape(i + start, side * (back ? Math.PI - a : a), .0004)
        })
        b.tube(seam, .0018, rib, 5, 10)
      }
    }
  }
  const [x, y, z] = drape(10, rows[10][4], .005)
  b.oval(x, y, z, .006, .008, .005, trim, undefined, 8)
  b.tube([[x, y, z], [x + .004, y - .012, z + .004], [x + .006, y - .029, z + .005]],
    [.002, .004, .003], 0xb9acb8, 6, 4)
  const mesh = b.mesh('Jacket')
  // Soft diagonal creases where the jersey transitions from tension to
  // drape. Leave the neckline and the back of the top undisturbed.
  const { position } = mesh.geometry.attributes
  for (let i = 0; i < shirtVertices; i++) {
    const x = position.getX(i), y = position.getY(i), z = position.getZ(i)
    if (z <= 0 || y < .612 || y > .855) continue
    const weight = Math.exp(-(((y - .765) / .048) ** 2)) * Math.min(1, z / .055)
    position.setZ(i, z + .0019 * weight * Math.sin(108 * y + 37 * x))
  }
  mesh.geometry.computeVertexNormals()
  mesh.userData.bare = false
  mesh.material.specular.setHex(0x17121c)
  return mesh
}

// Concentrate a few extra vertices around the outside seam. Both woven
// stripes then bend with the trousers without a second layer over the knee.
export function trouserSeam(n: number, side: number) {
  const outside = side > 0 ? Math.PI / 2 : 1.5 * Math.PI
  const angles = Array.from({ length: n }, (_, j) => tau * j / n)
    .filter(a => Math.abs(a - outside) > .36)
  for (const s of sides) {
    for (const offset of [.067, .12, .20, .25]) angles.push(outside + offset * s)
  }
  return angles.sort((a, b) => a - b).map(angle => {
    const distance = Math.abs(angle - outside)
    return { angle, stripe: distance > .10 && distance < .22 }
  })
}

// Soft low-top trainers. These live on the stationary part of the leg mesh.
export function mioShoes(b: Shape, x: number, n: number) {
  b.loft([
    [.005, .044, .103, x, .410],
    [.010, .051, .114, x, .409],
    [.024, .053, .116, x, .409],
    [.029, .052, .114, x, .409],
  ], 0xbeb4c3, n, .81)
  b.loft([
    [.025, .052, .115, x, .409],
    [.035, .053, .115, x, .408],
    [.051, .052, .109, x, .404],
    [.060, .050, .098, x, .395],
    [.069, .048, .085, x, .383],
    [.085, .045, .066, x, .366],
    [.101, .043, .055, x, .357],
    [.110, .040, .047, x, .353],
  ], 0x332a39, n, .83)
  for (let i = 0; i < 4; i++) {
    const z = .458 - i * .013
    const y = .074 + i * .008
    b.tube([[x - .029, y - .009, z], [x, y, z], [x + .029, y - .009, z]], .003, 0xd7d1dc, 5, 5)
  }
}
