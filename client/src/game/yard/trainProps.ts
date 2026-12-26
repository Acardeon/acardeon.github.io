import * as T from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import { random } from './mesh.js'

const pi = Math.PI
// All the coloured parts of a rigid prop share a single draw call.
class Model {
  private parts: T.BufferGeometry[] = []
  add(geometry: T.BufferGeometry, color: number, x = 0, y = 0, z = 0) {
    const g = geometry.index ? geometry.toNonIndexed() : geometry
    g.deleteAttribute('uv')
    g.translate(x, y, z)
    const rgb = new T.Color(color)
    const colors = new T.BufferAttribute(new Float32Array(g.attributes.position.count * 3), 3)
    for (let i = 0; i < colors.count; i++) colors.setXYZ(i, rgb.r, rgb.g, rgb.b)
    g.setAttribute('color', colors)
    this.parts.push(g)
  }
  box(x: number, y: number, z: number, w: number, h: number, d: number, color: number) {
    this.add(new T.BoxGeometry(w, h, d), color, x, y, z)
  }
  oval(x: number, y: number, z: number, a: number, b: number, c: number, color: number) {
    this.add(new T.SphereGeometry(1, 12, 8).scale(a, b, c), color, x, y, z)
  }
  ring(x: number, y: number, z: number, r: number, thickness: number, color: number) {
    this.add(new T.TorusGeometry(r, thickness, 5, 24).rotateX(pi / 2), color, x, y, z)
  }
  mesh(name: string) {
    const m = new T.Mesh(mergeGeometries(this.parts), new T.MeshPhongMaterial({
      vertexColors: true, specular: 0x383430, shininess: 28,
    }))
    m.name = name
    return m
  }
}

function cutout(coords: number[][], thickness: number) {
  const shape = new T.Shape(coords.map(([x, y]) => new T.Vector2(x, y)))
  return new T.ExtrudeGeometry(shape, { depth: thickness, bevelEnabled: false })
}

export function supper(scene: T.Scene) {
  const fish = new Model()
  const dish = new T.LatheGeometry(
    [[0, 0], [.071, 0], [.096, .012], [.109, .021], [.11, .024], [.103, .024], [.079, .013], [.066, .01], [0, .01]]
      .map(([r, y]) => new T.Vector2(r, y)), 40
  )
  fish.add(dish.scale(1, 1, 1.65), 0xedece2)
  for (const [r, y] of [[.096, .0215], [.106, .024]]) {
    fish.add(new T.TorusGeometry(r, .0017, 5, 36).rotateX(pi / 2).scale(1, 1, 1.65), 0x33578d, 0, y, 0)
  }
  // Silver belly, blue back and forked tail of the whole herring.
  const profile = [[0, -.147], [.017, -.131], [.033, -.09], [.037, -.043], [.029, .012], [.01, .098], [0, .113]]
    .map(([r, y]) => new T.Vector2(r, y))
  for (const [start, extent, tint] of [[0, 2 * pi, 0xbfc6bf], [pi, pi, 0x4c6a78], [pi, .65, 0x78919c]]) {
    fish.add(new T.LatheGeometry(profile, 18, start, extent).rotateX(pi / 2).scale(1, .61, 1), tint, 0, .035 + start * .0004, 0)
  }
  fish.add(cutout([[-.011, .083], [-.038, .146], [0, .126], [.032, .147], [.01, .084]], .005)
    .rotateX(pi / 2), 0x617887, 0, .036)
  fish.add(cutout([[-.03, -.041], [-.052, .017], [-.023, .008]], .005).rotateX(pi / 2), 0x617887, 0, .037)
  fish.add(cutout([[.008, -.068], [.013, -.027], [.028, -.036]], .003).rotateX(pi / 2), 0x768586, 0, .056)
  fish.oval(-.004, .05, -.111, .009, .004, .009, 0xe9d694)
  fish.oval(-.004, .053, -.111, .005, .002, .005, 0x18202d)
  for (let i = 0; i < 10; i++) {
    fish.add(new T.BoxGeometry(.012, .0013, .001).rotateY(-.51), 0x99aeb0, -.013, .058 - (i - 3) ** 2 * .0003, -.071 + .013 * i)
  }
  for (const [x, z] of [[.053, -.067], [.046, .003], [-.049, .052], [.038, .078]]) {
    for (const r of [.018, .024]) fish.ring(x, .024, z, r, .0028, 0xffefcf)
  }
  const plate = fish.mesh('Salted herring and onion on porcelain')
  plate.position.set(-.921, .758, -.271)
  plate.rotation.y = .142
  scene.add(plate)

  const board = new Model()
  board.add(new RoundedBoxGeometry(.289, .016, .368, 2, .008), 0xb9804e, 0, .008)
  for (let i = -3; i <= 3; i++) board.box(i * .037, .0161, 0, .0017, .0003, .349, 0x93603c)
  const rand = random(27148)
  // The cut faces share the same type of fat marbling as the remaining stick.
  const casing = 0x701f1c, flesh = 0xc65349
  board.add(new T.CylinderGeometry(.036, .036, .19, 24).rotateX(pi / 2), casing, -.05, .052, -.044)
  board.oval(-.05, .052, -.139, .036, .036, .022, casing)
  board.oval(-.05, .052, -.163, .01, .01, .012, 0x923c28)
  board.add(new T.TorusGeometry(.01, .002, 5, 18), 0xeac098, -.05, .052, -.16)
  for (let i = -1; i < 5; i++) {
    const angle = i === -1 ? pi / 2 : -.08
    const origin = i === -1 ? new T.Vector3(-.05, .052, .051) : new T.Vector3(.021 - .025 * i, .025 + i * .006, .128 - i * .006)
    const disk = (r: number, h: number, x: number, y: number, z: number, color: number) => {
      const p = new T.Vector3(x, y, z).applyAxisAngle(new T.Vector3(1, 0, 0), angle).add(origin)
      board.add(new T.CylinderGeometry(r, r, h, r > .01 ? 24 : 5).rotateX(angle), color, p.x, p.y, p.z)
    }
    if (i !== -1) disk(.036, .006, 0, -.003, 0, casing)
    disk(.034, .0008, 0, 0, 0, flesh)
    for (let j = 0; j < 17; j++) {
      const a = rand() * 2 * pi, r = Math.sqrt(rand()) * .03
      disk(.0013 + rand() * .0024, .0006, Math.sin(a) * r, .0006, Math.cos(a) * r, 0xffc7a6)
    }
  }
  // The steel blade and tang lie flat beside the slices.
  board.add(cutout([[-.019, -.157], [.011, -.124], [.021, -.073], [.021, .036], [-.019, .036]], .003)
    .rotateX(pi / 2), 0xbcc9cc, .083, .027)
  board.add(cutout([[.011, -.124], [.021, -.073], [.021, .036], [.015, .036]], .001)
    .rotateX(pi / 2), 0xf6f7ee, .083, .028)
  board.add(new RoundedBoxGeometry(.032, .018, .124, 2, .007), 0x512c20, .079, .025, .096)
  board.box(.079, .025, .036, .037, .018, .013, 0xaf976a)
  for (const z of [.061, .095, .129]) board.add(new T.CylinderGeometry(.0036, .0036, .004, 10), 0xc89b61, .079, .034, z)
  const snack = board.mesh('Sausage, slices and knife')
  snack.position.set(-.922, .758, .268)
  snack.rotation.y = -.057
  scene.add(snack)
  const cap = new T.Mesh(new T.CylinderGeometry(.017, .017, .017, 24), new T.MeshPhongMaterial({ color: 0xcf9838 }))
  cap.position.set(-1.027, .767, .033)
  cap.name = 'Bottle cap'
  scene.add(cap)
}

function guitar() {
  const m = new Model()
  const body = new T.Shape()
  body.moveTo(-.47, 0)
  body.bezierCurveTo(-.47, .151, -.328, .206, -.217, .142)
  body.bezierCurveTo(-.124, .085, -.107, .147, -.027, .147)
  body.bezierCurveTo(.058, .147, .089, .071, .089, 0)
  body.bezierCurveTo(.089, -.071, .058, -.147, -.027, -.147)
  body.bezierCurveTo(-.107, -.147, -.124, -.085, -.217, -.142)
  body.bezierCurveTo(-.328, -.206, -.47, -.151, -.47, 0)
  m.add(new T.ExtrudeGeometry(body, { depth: .085, bevelSize: .004, bevelThickness: .004, bevelSegments: 2 }), 0x622b1b)
  m.add(new T.ShapeGeometry(body), 0xe2a14e, 0, 0, .09)
  for (const [r, color] of [[.061, 0x75351e], [.057, 0xf3cb82], [.053, 0x241315]]) {
    m.add(new T.CircleGeometry(r, 32), color, -.125, 0, .094 - r * .05)
  }
  m.box(-.283, 0, .097, .032, .14, .014, 0x422721)
  m.box(-.278, 0, .105, .004, .086, .004, 0xfbe0a4)
  m.box(.219, 0, .071, .369, .055, .039, 0x673723)
  m.box(.173, 0, .094, .449, .062, .009, 0x352623)
  m.box(.458, 0, .074, .123, .081, .033, 0x68351b)
  for (let i = 0; i < 19; i++) {
    const x = -.039 + .434 * (1.055 ** i - 1) / (1.055 ** 18 - 1)
    m.box(x, 0, .099, .002, .062, .002, 0xc2bdb2)
    if (i % 3 === 1) m.box(x - .009, 0, .099, .005, .005, .002, 0xf4e7d6)
  }
  for (let i = 0; i < 6; i++) {
    const y = (i - 2.5) * .0096, x = .42 + Math.floor(i / 2) * .035
    m.box(.061, y, .107, .684, .0014, .0014, 0xeece95)
    m.box(x, 0, .08, .005, .096, .006, 0xceab75)
    m.oval(x, .05 * (i % 2 ? 1 : -1), .08, .009, .007, .01, 0xf4e3bf)
  }
  return m.mesh('Acoustic guitar')
}

function accordion() {
  const m = new Model()
  const ivory = 0xf8e8cc, red = 0x9d2629, iron = 0x211d22
  m.box(0, 0, 0, .301, .315, .186, iron)
  for (let i = -8; i <= 8; i++) {
    m.box(.017 * i, 0, .002, .009, .333, .197, 0x53333a)
    m.box(.017 * i, 0, .102, .004, .331, .004, 0xb58d67)
  }
  for (const s of [-1, 1]) {
    m.add(new RoundedBoxGeometry(.151, .367, .219, 2, .018), red, s * .216)
    for (const y of [-.149, .149]) m.box(s * .154, y, .109, .056, .015, .007, 0xd1b183)
  }
  m.box(.243, 0, .11, .09, .336, .012, iron)
  for (let i = 0; i < 19; i++) {
    const y = i * .0173 - .156
    m.box(.244, y, .124, .083, .016, .017, ivory)
    if (![2, 6].includes(i % 7) && i < 18) m.box(.224, y + .0086, .138, .05, .008, .016, iron)
  }
  for (let i = 0; i < 11; i++) {
    m.box(.169, (i - 5) * .024, .113, .028, .009, .008, iron)
    for (let j = 0; j < 4; j++) {
      m.add(new T.CylinderGeometry(.007, .007, .009, 8).rotateX(pi / 2), ivory, -.264 + j * .024, .025 * (i - 5) + .012 * (j % 2), .114)
    }
  }
  return m.mesh('Red accordion')
}

export function instruments(scene: T.Scene) {
  const strings = guitar()
  strings.position.set(.103, 2.217, -.991)
  strings.rotation.x = .18
  const keys = accordion()
  keys.position.set(.239, 2.234, .877)
  keys.rotation.set(.13, pi, 0, 'YXZ')
  scene.add(strings, keys)
}
