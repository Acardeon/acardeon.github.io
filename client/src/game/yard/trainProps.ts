import * as T from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import { random } from './mesh.js'
import { herringSurface, section, sliceDepth } from './herring.js'
import { FOOD_PORTIONS, SAUSAGE_SLICES, type FoodKind } from '../../../../shared/food.js'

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
  combine(body: T.BufferGeometry) {
    body.deleteAttribute('uv')
    return mergeGeometries([body,...this.parts])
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

export const knifeTip = .229

// The origin bisects the walnut handle. Its positive Y points along the
// steel. The two halves of the handle are separate grips during a pass.
function tableKnife(kind: FoodKind) {
  const b = new Model()
  const edge = [[-.008, .089], [-.008, .193], [0, knifeTip], [.018, .211], [.035, .182], [.04, .142], [.04, .089]]
  b.add(cutout(edge, .0032), 0x9baeb9, 0, 0, -.0016)
  for (const sign of [-1, 1]) {
    const z = sign < 0 ? -.0022 : .0017
    b.add(cutout([[.04, .089],[.04, .142],[.035,.182],[.018,.211],[0,knifeTip],
      [.012,.208],[.027,.179],[.032,.142],[.032,.089]], .0005), 0xf0f6f7, 0, 0, z)
    b.add(cutout([[-.008,.089],[-.008,.193],[0,knifeTip],[-.003,.189],[-.003,.089]], .0005), 0xdae4e9, 0, 0, z)
    b.box(.009,.136,sign * .0018,.001,.056,.0008,0x768891)
  }
  b.add(new RoundedBoxGeometry(.030,.18,.024,3,.009), kind === 'herring' ? 0x3f261c : 0x7d3920)
  b.box(0,0,0,.0304,.176,.002,0xb7babe)
  for (const y of [-.083,.084]) b.add(new RoundedBoxGeometry(.033,.014,.026,2,.005), 0xcaa569, 0,y)
  for (const y of [-.054,0,.054]) b.add(new T.CylinderGeometry(.0036,.0036,.025,12).rotateX(pi/2), 0xf1c381,0,y)
  const knife = b.mesh(kind + ' knife')
  knife.material.shininess = 51
  knife.material.specular.setHex(0x595b5c)
  return knife
}

// Each bite removes a chord with a scalloped edge. The original skin,
// cross-section, bone and fat keep their dimensions on the remaining piece.
function portion(kind: FoodKind, i: number, lite: boolean) {
  const fish = kind === 'herring'
  const tail = fish && i === FOOD_PORTIONS.herring - 1
  const ready = !fish && i < SAUSAGE_SLICES
  const depth = fish ? sliceDepth : ready ? .011 : .017
  const radius = fish ? section((i + .5) / FOOD_PORTIONS.herring).width : .036
  const home = fish ? new T.Vector3(-.975, .799, -.432 + depth * (i + .5))
    : ready ? new T.Vector3(-.924 - .024 * i, .782 + (SAUSAGE_SLICES - 1 - i) * .0113, .444 - i * .005)
    : new T.Vector3(-.975, .810, .37 - depth * (i - SAUSAGE_SLICES + .5))
  const rest = new T.Quaternion()
  if (ready) rest.setFromAxisAngle(new T.Vector3(1,0,0), -pi / 2)
  function shape(bite: number) {
    const stop = [-1, -.34, .29][bite]
    const arc = Math.acos(stop)
    const n = (lite ? 20 : 32) * (fish ? 2 : 1)
    const polygon: number[][] = []
    for (let j = 0; j <= n; j++) {
      const t = (2 * j / n - 1) * arc
      polygon.push([Math.cos(t), Math.sin(t)])
    }
    if (bite) for (let j = 1; j < 17; j++) {
      const t = j / 17
      polygon.push([stop + Math.sin(pi * t) * (.094 + .035 * Math.cos(t * pi * 10)), Math.sin(arc) * (1 - 2 * t)])
    }
    const detail = new Model()
    if (fish) {
      if (bite) polygon.push(polygon[0])
      const body = herringSurface(i, polygon, n, lite)
      for (const side of [-1, 1]) {
        if (tail && side > 0) continue
        const z = side * (depth / 2 + .00008)
        const { width, height, center } = section((i + (side + 1) / 2) / FOOD_PORTIONS.herring)
        for (let j = -4; j <= 4; j++) {
          const x = j * .178
          if (x < stop + .14) continue
          for (const a of [-1, 1]) {
            detail.add(new T.BoxGeometry(.00094, height * .44, .00012).rotateZ(a * .54),
              0xf7d8b7, x * width, center + a * .31 * height, z)
          }
        }
        if (stop < 0) detail.oval(0,center,z,.004,.003,.00024,0xffddb9)
      }
      return detail.combine(body)
    }
    const body = cutout(polygon, depth)
    const pos = body.attributes.position, normal = body.attributes.normal
    const colors = new T.BufferAttribute(new Float32Array(pos.count * 3), 3)
    const rgb = new T.Color()
    for (let j = 0; j < pos.count; j++) {
      const x = pos.getX(j), y = pos.getY(j), z = pos.getZ(j)
      const skin = Math.abs(normal.getZ(j)) < .5 && Math.hypot(x, y) > .994
      if (skin) rgb.setHex(0x791e1b).multiplyScalar(.92 + .16 * Math.cos(x * 15 - y * 13 + i))
      else rgb.setHex(0xc85b51)
      pos.setXYZ(j, x * radius, y * radius, z - depth * .5)
      colors.setXYZ(j, rgb.r, rgb.g, rgb.b)
    }
    body.computeVertexNormals()
    body.setAttribute('color', colors)
    const rand = random(931 + 673 * i)
    for (const side of [-1, 1]) {
      const z = side * (depth / 2 + .00008)
      for (let j = 0; j < (lite ? 12 : 20); j++) {
        const a = rand() * 2 * pi, r = Math.sqrt(rand()) * .0307
        const x = Math.sin(a) * r, y = Math.cos(a) * r, size = .0013 + rand() * .0024
        if (x < (stop + .135) * radius) continue
        detail.add(new T.CircleGeometry(size, 6).scale(1,.71,1).rotateZ(a).rotateY(side < 0 ? pi : 0), 0xffc7a6,x,y,z)
      }
    }
    return detail.combine(body)
  }
  const whole = shape(0)
  const bites = [whole]
  const mesh = new T.Mesh(whole, new T.MeshPhongMaterial({ vertexColors: true, shininess: fish ? 46 : 20, specular: fish ? 0x636e76 : 0x372124 }))
  mesh.name = kind + ' portion ' + (i + 1)
  mesh.position.copy(home)
  mesh.quaternion.copy(rest)
  function bitten(stage: number) {
    mesh.visible = stage < 3
    if (mesh.visible) mesh.geometry = bites[stage] ??= shape(stage)
  }
  // Alternate bite geometries only exist while this portion is held.
  function reset() {
    mesh.position.copy(home)
    mesh.quaternion.copy(rest)
    mesh.scale.setScalar(1)
    mesh.geometry = whole
    for (const part of bites.splice(1)) part.dispose()
  }
  return { mesh, radius, depth, home, rest, bitten, reset, tail }
}

const plateX = -.938, plateZ = -.291
const stretchX = 1.28, stretchZ = 2.14
const knifeSlope = .02

// The end of the handle projects beyond the rim for pickup. Support the
// wood, brass collar and steel on three rings following the porcelain.
function onion(tray: Model, home: T.Vector3, lite: boolean) {
  function slice(x: number, z: number, radius: number, clearance = 0) {
    for (let ring = 0; ring < 3; ring++) {
      const outer = radius - ring * .0057
      const inner = outer - .0052
      const shape = [[inner, .16], [inner+.0007,0], [outer-.0007,0], [outer,.14],
        [outer,.88], [outer-.0009,1], [inner+.001,1], [inner,.9], [inner,.16]]
      const strip = new T.LatheGeometry(shape.map(([r,y]) => new T.Vector2(r, y)), lite ? 16 : 28)
      const p = strip.attributes.position
      for (let i = 0; i < p.count; i++) {
        const X = p.getX(i) + x, Z = p.getZ(i) + z
        const r = Math.hypot((X - plateX) / stretchX, (Z - plateZ) / stretchZ)
        const floor = .77 + Math.min(.014, Math.max(0, r - .084) * .875)
        const top = clearance ? home.y - Math.tan(knifeSlope) * (X - home.x) - clearance / Math.cos(knifeSlope)
          : floor + .007
        p.setY(i, floor + (top - floor) * p.getY(i))
      }
      strip.computeVertexNormals()
      tray.add(strip, [0xbe6784,0xffd5cd,0xfff0ce][ring], x, 0, z)
    }
  }
  slice(-.88,-.451,.029,.012)
  slice(-.923,-.477,.019,.013)
  slice(-.98,-.473,.019,.0022)
  slice(-1.045,-.249,.02)
  slice(-.885,-.361,.027)
  slice(-.846,-.32,.022)
  slice(-.91,-.211,.024)
}

function dish(scene: T.Scene, kind: FoodKind, lite: boolean) {
  const fish = kind === 'herring', side = fish ? -1 : 1
  const tray = new Model()
  const home = fish ? new T.Vector3(-.84,.798,-.476) : new T.Vector3(-.817,.799,.373)
  const rest = fish ? new T.Quaternion().setFromEuler(new T.Euler(0, pi / 2, pi / 2 - knifeSlope,'ZYX'))
    : new T.Quaternion().setFromAxisAngle(new T.Vector3(1,0,0), -pi/2)
  if (fish) {
    const plate = new T.LatheGeometry(
      [[0,0],[.075,0],[.095,.01],[.107,.023],[.106,.026],[.1,.026],[.084,.012],[0,.012]]
        .map(([r,y]) => new T.Vector2(r, y)), 56
    )
    tray.add(plate.scale(stretchX,1,stretchZ), 0xedece2, plateX,.758,plateZ)
    for (const [r,y] of [[.096,.7805],[.104,.784]]) {
      tray.add(new T.TorusGeometry(r,.0015,5,56).rotateX(pi / 2).scale(stretchX,1,stretchZ), 0x33578d, plateX,y,plateZ)
    }
    onion(tray, home, lite)
  } else {
    tray.add(new RoundedBoxGeometry(.316,.016,.411,3,.008),0xb9804e,-.914,.766,.301)
    for (let i = -3; i <= 3; i++) tray.box(-.914+i*.04,.7741,.301,.0017,.00025,.397,0x93603c)
    tray.oval(-.975,.81,.166,.036,.036,.024,0x701f1c)
    tray.oval(-.975,.81,.137,.011,.011,.012,0x923c28)
    tray.add(new T.TorusGeometry(.009,.002,5,18),0xeac098,-.975,.81,.14)
  }
  // Two small brass rests on the sausage board.
  if (!fish) for (const offset of [-.075,.075]) {
    const base = .774
    tray.add(new RoundedBoxGeometry(.049,.787 - base,.013,2,.003),0xaf8247,home.x,(base+.787)/2,home.z+offset)
  }
  const plate = tray.mesh(fish ? 'Salted herring and onion on porcelain' : 'Sausage, slices and knife')
  const knife = tableKnife(kind)
  knife.position.copy(home)
  knife.quaternion.copy(rest)
  const pieces = Array.from({ length: FOOD_PORTIONS[kind] }, (_,i) => portion(kind,i,lite))
  scene.add(plate, knife, ...pieces.map(p => p.mesh))
  return { home, rest, knife, pieces, side }
}

function makeSupper(scene: T.Scene, lite: boolean) {
  const cap = new T.Mesh(new T.CylinderGeometry(.017,.017,.017,24),new T.MeshPhongMaterial({ color:0xcf9838 }))
  cap.position.set(-1.027,.767,.033)
  cap.name = 'Bottle cap'
  scene.add(cap)
  return { herring: dish(scene,'herring',lite), sausage: dish(scene,'sausage',lite) }
}

const suppers = new WeakMap<T.Scene, ReturnType<typeof makeSupper>>()
export function supper(scene: T.Scene, lite = false) {
  let items = suppers.get(scene)
  if (!items) {
    items = makeSupper(scene,lite)
    suppers.set(scene,items)
  }
  return items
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
