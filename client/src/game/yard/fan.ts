import {
  CanvasTexture,
  Euler,
  ExtrudeGeometry,
  Float32BufferAttribute,
  Group,
  Mesh,
  MeshBasicMaterial,
  PlaneGeometry,
  Quaternion,
  Shape,
  SRGBColorSpace,
  Vector3,
  type PerspectiveCamera,
} from 'three'
import type { CardId, ModelId } from '../../../../shared/game.js'
import { useSettings } from '../../stores/settings.js'
import { packetTop, type Packet } from './throw.js'
import { cardGrip } from './men.js'
import { clamp, rad } from './mesh.js'
import { aspect, thickness, projectFace, edgeMaterial, edgePlane } from './paper.js'

// A bevelled sheet with a darker cut edge. All cards in the hand share the die.
function stock() {
  const shape = new Shape()
  const w = 0.496,
    h = aspect / 2 - 0.004,
    r = 0.046
  shape.moveTo(-w + r, -h)
  shape.lineTo(w - r, -h)
  shape.quadraticCurveTo(w, -h, w, -h + r)
  shape.lineTo(w, h - r)
  shape.quadraticCurveTo(w, h, w - r, h)
  shape.lineTo(-w + r, h)
  shape.quadraticCurveTo(-w, h, -w, h - r)
  shape.lineTo(-w, -h + r)
  shape.quadraticCurveTo(-w, -h, -w + r, -h)
  const g = new ExtrudeGeometry(shape, {
    depth: thickness - 0.008,
    bevelSegments: 1,
    bevelSize: 0.004,
    bevelThickness: 0.004,
    curveSegments: 4,
  })
  g.translate(0, 0, -(thickness - 0.008) / 2)
  const { position, uv, normal } = g.attributes
  const colors = []
  for (let i = 0; i < position.count; i++) {
    const front = normal.getZ(i) > 0.99
    const x = position.getX(i) + 0.5,
      y = position.getY(i) / aspect + 0.5
    uv.setXY(i, front ? x : 0.03, front ? y : 0.5)
    const tone = front ? 0.76 + 0.24 * y : normal.getZ(i) > 0.1 ? 0.88 : 0.52
    colors.push(tone, tone * 0.991, tone * 0.963)
  }
  g.setAttribute('color', new Float32BufferAttribute(colors, 3))
  return g
}

// Reuse the game's own vector illustrations, rank language and suits. Rasterise
// once per card at a fixed print resolution, independent of CSS and device DPR.
function print(node: HTMLElement) {
  const c = document.createElement('canvas')
  c.width = 336
  c.height = 480
  const g = c.getContext('2d')!
  const svg = node.querySelector('svg')!.cloneNode(true) as SVGSVGElement
  svg.setAttribute('width', '336')
  svg.setAttribute('height', '480')
  svg.setAttribute('preserveAspectRatio', 'none')
  svg.querySelectorAll('.card-index').forEach((el) => el.setAttribute('transform', 'translate(0 -2) scale(1.25 1.49)'))
  svg.querySelectorAll('text').forEach((el) => el.setAttribute('font-family', 'Arial, sans-serif'))
  svg.querySelector('.card-design')?.setAttribute('transform', 'translate(50 71) scale(.74 .9) translate(-50 -71)')
  g.fillStyle = '#efe2c4'
  g.fillRect(0, 0, c.width, c.height)
  g.fillStyle = svg.querySelector('g')?.style.color || '#202a22'
  g.font = 'bold 80px Arial'
  g.fillText(svg.querySelector('text')?.textContent ?? '', 22, 98)
  const map = new CanvasTexture(c)
  map.colorSpace = SRGBColorSpace
  map.anisotropy = 4
  const image = new Image()
  image.onload = () => {
    g.fillStyle = '#f8eed8'
    g.fillRect(0, 0, c.width, c.height)
    g.drawImage(image, 0, 0)
    const shade = g.createLinearGradient(0, 0, 115, 480)
    shade.addColorStop(0, '#ffecaf14')
    shade.addColorStop(0.4, '#edd39900')
    shade.addColorStop(1, '#75492424')
    g.fillStyle = shade
    g.fillRect(0, 0, c.width, c.height)
    map.needsUpdate = true
  }
  image.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(new XMLSerializer().serializeToString(svg))
  return new MeshBasicMaterial({ map, vertexColors: true })
}

function contact() {
  const c = document.createElement('canvas')
  c.width = 112
  c.height = 160
  const g = c.getContext('2d')!
  g.fillStyle = '#281a11'
  g.shadowColor = '#291709'
  g.shadowBlur = 6
  g.beginPath()
  g.roundRect(8, 8, 96, 144, 6)
  g.fill()
  return new MeshBasicMaterial({ map: new CanvasTexture(c), transparent: true, opacity: 0.43, depthWrite: false })
}
const pickupDepth = 0.189
export interface HandPose {
  position: Vector3
  rotation: Quaternion
  size: number
  inGrip?: boolean
}
export function firstPersonHand(main: HTMLElement, camera: PerspectiveCamera, model: ModelId) {
  const root = new Group()
  camera.add(root)
  const { grip, thumb, pinch } = cardGrip(model)
  root.add(grip)
  const wrist = new Vector3()
  const paper = stock(),
    shadow = new PlaneGeometry(1.15, aspect + 0.15),
    shade = contact(),
    gold = edgeMaterial('hand')
  const border = edgePlane(gold).geometry
  const depth = 0.258
  const scale = useSettings.getState().scale / 120
  const posed = new Map<string, HandPose>()
  function make(node: HTMLElement) {
    const material = print(node)
    const mesh = new Mesh(paper, material)
    const edge = new Mesh(border, gold)
    edge.position.z = thickness / 2 + 0.001
    edge.renderOrder = 4
    const occlusion = new Mesh(shadow, shade)
    occlusion.position.set(-0.022, -0.012, -thickness / 2 - 0.001)
    occlusion.renderOrder = 3
    mesh.add(edge, occlusion)
    root.add(mesh)
    return { mesh, material, edge, occlusion, node, lift: 0, lit: false }
  }
  const preview = new Mesh(
    paper,
    new MeshBasicMaterial({ transparent: true, opacity: 0.58, depthWrite: false, vertexColors: true })
  )
  preview.visible = false
  root.add(preview)
  const anchor = new Vector3()
  let frozen = false
  const sheets = new Map<string, ReturnType<typeof make>>()
  let cards: ReturnType<typeof make>[] = []
  let rect: DOMRect,
    dirty = true,
    away = false,
    lastTime = 0,
    gaze = 0
  let ghost: HTMLElement | null = null
  function sync(bounds: DOMRect) {
    rect = bounds
    dirty = true
    ghost = main.querySelector('[data-pickup]')
    for (const entry of sheets.values()) entry.mesh.visible = false
    cards = Array.from(main.querySelectorAll<HTMLElement>('[data-hand-card]'), (node) => {
      const id = node.dataset.handCard!
      let sheet = sheets.get(id)
      if (!sheet) {
        sheet = make(node)
        sheets.set(id, sheet)
      }
      sheet.node = node
      return sheet
    })
  }
  const unit = (distance: number) => 2 * distance * Math.tan((camera.fov * rad) / 2)
  function layout(dt: number, animated: boolean) {
    const total = cards.length
    const rows = Math.max(1, Number(cards.at(-1)?.node.style.getPropertyValue('--row') || 0) + 1)
    const cols = Math.ceil(total / rows)
    const { width, height } = rect
    const portrait = width / height < 1.08
    const small = width < 620 || height < 550
    const multi = rows > 1
    const step = rows > 2 ? 0.49 : 0.58
    const factor = away ? 0.5 : 1
    const pixels =
      Math.min(
        (portrait ? Math.min(width * 0.226, height * 0.135) : height * 0.161) * scale,
        height * (portrait ? 0.15 : 0.174),
        (height * (portrait ? 0.28 : 0.248)) / (1.46 + step * (rows - 1))
      ) * factor
    const size = (pixels * unit(depth)) / height
    const maxSpan = portrait ? width - 78 : Math.min(width * 0.56, height * 1.11)
    const span = Math.min(
      pixels * Math.min(2.42, (portrait ? 0.3 : 0.23) * (cols - 1)),
      Math.max(0, maxSpan * factor - pixels * 1.13)
    )
    const turn = Math.min(portrait ? 0.19 : 0.355, (span / pixels) * 0.24)
    const base = portrait || multi ? 0 : -0.093
    const sway = animated ? Math.sin(lastTime * 0.00134 - 0.48) : 0
    const drift = animated ? Math.sin(lastTime * 0.00164 + 0.7) : 0
    const tilt = new Quaternion().setFromEuler(
      new Euler((portrait ? -0.085 : -0.156) + 0.002 * sway, portrait ? 0 : -0.045, 0.0036 * drift, 'YXZ')
    )
    const down = clamp((-gaze / rad - 46) / 40, 0, 1)
    const liftView = away || portrait ? 0 : clamp((-gaze / rad - 25.5) * 0.0085, 0, 0.137)
    const offset =
      0.5 -
      (portrait ? 0.047 : 0.051) * factor -
      (pixels / height) * (0.73 + (rows - 1) * step) -
      liftView -
      down * (portrait ? 0.34 : 0.27)
    main.style.setProperty('--packet-height', Math.round(height * (0.5 - offset) + pixels * 0.94 + 8) + 'px')
    const x = away ? 0 : portrait ? -0.026 - 0.06 * down : -0.085 - 0.16 * down
    anchor.set(x * unit(depth) + 0.00036 * drift, -offset * unit(depth) + 0.00055 * sway, -depth)
    const point = (x: number, y: number, z: number) =>
      new Vector3(x, y, z).multiplyScalar(size).applyQuaternion(tilt).add(anchor)
    // The thumb is just in front of the top card. A common plane and ordered
    // depths prevent intersecting sheets as the fan opens.
    const spacing = Math.min(0.017, 0.2 / Math.max(1, total - 1))
    const top = (spacing * (total - 1)) / 2
    const pinchX = -0.204,
      pinchY = -0.438 - (rows - 1) * step
    const handScale = clamp((height * 0.18 * factor) / pixels, 1.15, 1.5)
    const raised = cards.some((c) => c.node.classList.contains('hand-card--focus'))
    pinch(top, top + (raised ? 0.09 : 0))
    grip.position.copy(point(pinchX, pinchY, 0))
    grip.quaternion.copy(tilt)
    grip.scale.set(size * handScale, size * handScale, size)
    wrist.copy(point(pinchX - 0.49 * handScale, pinchY - 0.32 * handScale, -top - 0.59 * handScale))
    posed.clear()
    dirty = false
    for (const [i, sheet] of cards.entries()) {
      const { node, mesh, material, occlusion } = sheet
      const id = node.dataset.handCard!
      const lane = Number(node.style.getPropertyValue('--lane')) - 0.5
      const row = Number(node.style.getPropertyValue('--row'))
      const reflow = Number(node.style.getPropertyValue('--reflow'))
      const focus = node.classList.contains('hand-card--focus')
      const chosen = node.classList.contains('hand-card--selected') || node.matches(':focus-visible')
      const canCover = node.classList.contains('hand-card--cover')
      const goal = away ? 0 : ghost?.dataset.pickup === id ? 0.19 : focus ? 0.27 : chosen ? 0.19 : canCover ? 0.052 : 0
      sheet.lift = animated ? goal + (sheet.lift - goal) * Math.exp(-dt / 45) : goal
      if (Math.abs(sheet.lift - goal) > 0.002) dirty = true
      else sheet.lift = goal
      const angle = base - lane * turn * 2
      const z = focus ? top + 0.09 : i * spacing - top
      const dx = (span / pixels) * lane + reflow * (small ? 0.19 : 0.33)
      const dy = -step * row - 0.38 * (angle * angle) - 0.04 * lane
      const pos = point(dx - sheet.lift * Math.sin(angle), dy + sheet.lift * Math.cos(angle), z)
      const rotation = tilt.clone().multiply(new Quaternion().setFromAxisAngle(new Vector3(0, 0, 1), angle))
      const w = size * (focus ? 1.13 : 1)
      const sheetDepth = Math.min(1, spacing / (thickness + 0.001))
      projectFace(node, rect, camera, pos, rotation, w, true, sheetDepth)
      mesh.position.copy(pos)
      mesh.quaternion.copy(rotation)
      mesh.scale.set(w, w, w * sheetDepth)
      posed.set(id, { position: pos, rotation, size: w })
      sheet.lit = chosen || focus
      occlusion.visible = i !== 0 || focus
      const dim = node.classList.contains('hand-card--dim')
      material.color.setScalar(chosen || focus ? 1.07 : dim ? 0.73 : 1)
    }
  }
  function frame(now: number, animated: boolean, proof?: CardId) {
    const dt = clamp(now - lastTime, 0, 100)
    lastTime = now
    if (gaze !== camera.rotation.x) {
      gaze = camera.rotation.x
      dirty = true
    }
    if (away !== !!main.dataset.away) {
      dirty = true
      away = !!main.dataset.away
    }
    preview.visible = false
    if (!frozen) grip.visible = !away && !!cards.length
    if (!cards.length) {
      if (!frozen) posed.clear()
      return
    }
    if (!frozen && (dirty || animated)) layout(dt, animated)
    let held = false
    for (const { node, mesh, material, edge, lit } of cards) {
      const id = node.dataset.handCard!
      const picked = ghost?.dataset.pickup === id
      mesh.visible = id !== proof && !node.hasAttribute('data-arriving') && posed.has(id)
      if (frozen && mesh.visible) {
        const pose = posed.get(id)!
        projectFace(node, rect, camera, pose.position, pose.rotation, pose.size, true, mesh.scale.z / pose.size)
      }
      if (!mesh.visible) continue
      if (picked && ghost) {
        const box = ghost.getBoundingClientRect()
        const distance = pickupDepth
        const world = unit(distance) / rect.height
        preview.visible = true
        preview.material.map = material.map
        preview.position.set(
          (box.x + box.width / 2 - rect.x - rect.width / 2) * world,
          (rect.y + rect.height / 2 - box.y - box.height / 2) * world,
          -distance
        )
        preview.rotation.set(-0.045, 0.04, 0.035)
        preview.scale.setScalar(box.width * 0.965 * world)
        edge.visible = true
        held = true
      } else {
        edge.visible = lit || (!away && !ghost && node.matches(':hover,:focus-visible'))
      }
    }
    const target = held ? 0.14 : 0.37
    thumb.rotation.z = animated ? target + (thumb.rotation.z - target) * Math.exp(-dt / 60) : target
  }
  // The hand is re-rendered by React when a move is confirmed. Hold the
  // current pose until the selected sheets have cleared the remaining fan.
  function collect(ids: CardId[]): Packet | undefined {
    if (!grip.visible || !ids.length || ids.some((id) => !posed.has(id))) return
    const tilt = grip.quaternion.clone()
    const center = packetTop([...posed.values()], tilt, anchor)
    const packet = ids.map((id) => {
      const pose = posed.get(id)!
      return { ...pose, id, depth: sheets.get(id)!.mesh.scale.z / pose.size }
    })
    frozen = true
    return { cards: packet, center, tilt }
  }
  function thaw() {
    if (frozen) dirty = true
    frozen = false
  }
  function show(id: CardId, pose?: HandPose, depth = 1) {
    const sheet = sheets.get(id)
    if (!sheet) return
    const { mesh, edge, occlusion, material } = sheet
    mesh.visible = !!pose
    if (!pose) return
    mesh.position.copy(pose.position)
    mesh.quaternion.copy(pose.rotation)
    mesh.scale.set(pose.size, pose.size, pose.size * depth)
    material.color.setScalar(1)
    occlusion.visible = edge.visible = false
  }
  function worldPose(id: string) {
    const pose = posed.get(id)
    if (!pose) return
    return {
      position: pose.position.clone().applyMatrix4(camera.matrixWorld),
      rotation: camera.quaternion.clone().multiply(pose.rotation),
      size: pose.size,
      inGrip: true,
    }
  }
  function dispose() {
    camera.remove(root)
    preview.material.dispose()
    main.style.removeProperty('--packet-height')
    for (const { material } of sheets.values()) {
      material.map?.dispose()
      material.dispose()
    }
    for (const mesh of [paper, border, shadow]) mesh.dispose()
    for (const mat of [gold, shade]) {
      mat.map?.dispose()
      mat.dispose()
    }
    grip.traverse((node) => {
      if (node instanceof Mesh) {
        node.geometry.dispose()
        node.material.dispose()
      }
    })
  }
  return { sync, frame, worldPose, grip, wrist, collect, thaw, show, root, dispose }
}
