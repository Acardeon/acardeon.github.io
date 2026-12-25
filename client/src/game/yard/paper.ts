import {
  CanvasTexture,
  Mesh,
  MeshBasicMaterial,
  PlaneGeometry,
  Quaternion,
  SRGBColorSpace,
  Vector3,
  type PerspectiveCamera,
} from 'three'
import { projectedFace } from './hit.js'

export const aspect = 320 / 224
export const thickness = 0.015
export const corners = [
  new Vector3(-0.5, aspect / 2, thickness / 2),
  new Vector3(0.5, aspect / 2, thickness / 2),
  new Vector3(0.5, -aspect / 2, thickness / 2),
  new Vector3(-0.5, -aspect / 2, thickness / 2),
]

// Keep accessible HTML buttons for keyboard, touch and pointer capture. The
// transformed print, including its thickness, is the only source of hit areas.
export function projectFace(
  node: HTMLElement,
  bounds: DOMRect,
  camera: PerspectiveCamera,
  center: Vector3,
  rotation: Quaternion,
  size: number,
  local = false,
  depthScale = 1
) {
  const points = corners.map((corner) => {
    const p = corner.clone()
    p.z *= depthScale
    p.multiplyScalar(size).applyQuaternion(rotation).add(center)
    if (local) p.applyMatrix4(camera.projectionMatrix)
    else p.project(camera)
    return { x: ((p.x + 1) * bounds.width) / 2, y: ((1 - p.y) * bounds.height) / 2, z: p.z }
  })
  if (points.some((p) => Math.abs(p.z) > 1)) {
    node.style.visibility = 'hidden'
    projectedFace.delete(node)
    return
  }
  const x = points.map((p) => p.x),
    y = points.map((p) => p.y)
  const left = Math.floor(Math.min(...x)),
    top = Math.floor(Math.min(...y))
  const poly = points.map((p) => p.x - left + 'px ' + (p.y - top) + 'px').join(',')
  node.style.visibility = ''
  node.style.setProperty('--face-x', left + 'px')
  node.style.setProperty('--face-y', top + 'px')
  node.style.setProperty('--face-w', Math.ceil(Math.max(...x)) - left + 'px')
  node.style.setProperty('--face-h', Math.ceil(Math.max(...y)) - top + 'px')
  node.style.setProperty('--face-shape', 'polygon(' + poly + ')')
  projectedFace.set(
    node,
    points.map((p) => ({ x: p.x + bounds.left, y: p.y + bounds.top }))
  )
}

// A luminous edge painted in card coordinates. The stroke centre runs exactly
// along the paper edge. Depth testing lets a cover or a moving card obscure it.
export function edgeMaterial(kind: 'choice' | 'hint' | 'candidate' | 'slot' | 'challenge' | 'hand' | 'cursor') {
  const c = document.createElement('canvas')
  const border = 24,
    w = 336,
    h = w * aspect
  c.width = w + 2 * border
  c.height = h + 2 * border
  const g = c.getContext('2d')!
  const candidate = kind === 'candidate'
  const dotted = kind === 'slot' || kind === 'challenge' || candidate
  const bright = kind === 'choice'
  const hand = kind === 'hand' || kind === 'cursor'
  g.beginPath()
  g.roundRect(border, border, w, h, 21)
  if (dotted) g.setLineDash([26, 15])
  if (!hand && !candidate) {
    g.fillStyle = kind === 'slot' ? '#10273266' : bright ? '#ffd24a1f' : '#ffb3000a'
    g.fill()
  }
  g.lineWidth = bright ? 20 : hand ? 9 : 14
  g.strokeStyle = candidate ? '#133e42' : dotted ? '#603611ab' : '#79491cde'
  g.shadowColor = candidate ? '#14303488' : bright ? '#ffb222' : '#ffaf23cd'
  g.shadowBlur = bright ? 19 : 12
  g.stroke()
  g.shadowBlur = 0
  g.lineWidth = bright ? 14 : hand ? 7 : 9
  g.strokeStyle =
    kind === 'cursor' || candidate ? '#4ce9d2' : kind === 'slot' ? '#fff5cf' : bright ? '#ffb01c' : '#ffc150'
  g.stroke()
  g.lineWidth = bright ? 5 : 3
  g.strokeStyle = candidate ? '#c1fff4' : bright ? '#fffccb' : '#ffe6a5'
  g.stroke()
  const map = new CanvasTexture(c)
  map.colorSpace = SRGBColorSpace
  map.anisotropy = 4
  return new MeshBasicMaterial({ map, transparent: true, depthWrite: false })
}
export function edgePlane(material: MeshBasicMaterial) {
  const edge = new Mesh(new PlaneGeometry(1 + 1 / 7, aspect + 1 / 7), material)
  edge.renderOrder = 2
  return edge
}
