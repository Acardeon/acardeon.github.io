import { Euler, Group, Mesh, MeshBasicMaterial, Quaternion, Vector3, type PerspectiveCamera } from 'three'
import type { CardId, ModelId } from '../../../../shared/game.js'
import { useSettings } from '../../stores/settings.js'
import { packetTop, type Packet } from './throw.js'
import { cardKit } from './stock.js'
import { cardGrip } from './men.js'
import { clamp, rad } from './mesh.js'
import { aspect, thickness, projectFace, edgeMaterial, edgePlane } from './paper.js'
import { projectedFace } from './hit.js'

const pickupDepth = 0.189
// Coordinates in pixels from the top left. Even a very dense fan should
// produce a readable preview, with the whole print clear of the screen edges.
export function touchPreview(width: number, height: number, pixels: number, x: number, y: number) {
  const size = clamp(pixels * 1.95, Math.min(width * .36, height * .23), Math.min(width * .48, height * .29))
  const half = size / 2
  const margin = Math.min(width, height) * .025
  return {
    x: clamp(x, half + margin, width - half - margin),
    y: clamp(y - half * aspect, half * aspect + margin, height - half * aspect - margin),
    size,
  }
}
// Grow one continuous fan up to the side controls. For very long hands
// preserve a readable card size and compress the step between neighbours.
export function fanDimensions(total: number, width: number, height: number, scale: number, away: boolean) {
  const portrait = width / height < 1.08
  const factor = away ? 0.5 : 1
  const margin = portrait ? Math.min(54, width * .14) : Math.min(216, width * .18, height * .32)
  // Keep the side action's space even before a vote opens. A new button
  // must not move any of the cards under a finger that's already down.
  const actionWidth = Math.round(portrait ? clamp(width * .218, 72, 136) : clamp(width * .14, 94, 148))
  const gap = Math.round(clamp(width * .018, 7, 14))
  const reserve = away ? margin : Math.max(margin, actionWidth + gap * 2, 96)
  const room = (width - margin - reserve) * factor
  const normal = Math.min(
    (portrait ? Math.min(width * .226, height * .135) : height * .161) * scale,
    height * (portrait ? .15 : .17)
  ) * factor
  const run = (portrait ? .3 : .245) * Math.max(0, total - 1)
  const pixels = Math.min(normal, Math.max(normal * (portrait ? .56 : .66), room / (1.54 + run)))
  const span = Math.min(pixels * run, Math.max(0, room - pixels * 1.54))
  const slack = Math.max(0, (width - span - pixels * 1.54) / 2 - margin * .8)
  const rightLimit = (width - span - pixels * 1.54) / 2 - reserve
  return { pixels, span, slack, factor, portrait, actionWidth, gap, rightLimit }
}
export interface HandPose {
  position: Vector3
  rotation: Quaternion
  size: number
  inGrip?: boolean
}
export function firstPersonHand(
  main: HTMLElement,
  camera: PerspectiveCamera,
  model: ModelId,
  shared?: ReturnType<typeof cardKit>
) {
  const root = new Group()
  // The small return-to-table fan is a HUD, independent of the seated body.
  const mini = new Group()
  mini.visible = false
  camera.add(root, mini)
  const { grip, bendThumb, pinch, fitSleeve } = cardGrip(model, matchMedia('(pointer:coarse)').matches || innerWidth < 700)
  root.add(grip)
  const wrist = new Vector3()
  const kit = shared ?? cardKit()
  const { paper } = kit
  const gold = edgeMaterial('hand')
  const cursor = edgeMaterial('cursor')
  const border = edgePlane(gold).geometry
  const depth = 0.258
  const scale = useSettings.getState().scale / 120
  const posed = new Map<string, HandPose>()
  function make(node: HTMLElement) {
    const material = kit.ink(node.dataset.handCard!, node).clone()
    const mesh = new Mesh(paper, material)
    const edge = new Mesh(border, gold)
    edge.position.z = thickness / 2 + 0.001
    edge.renderOrder = 4
    mesh.add(edge)
    root.add(mesh)
    return { mesh, material, edge, node, lift: 0, lit: false }
  }
  const preview = new Mesh(
    paper,
    new MeshBasicMaterial({ transparent: true, opacity: 0.58, depthWrite: false, vertexColors: true })
  )
  preview.visible = false
  root.add(preview)
  let aside = 0
  const anchor = new Vector3()
  let actionLeft = 0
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
    const { width, height } = rect
    const { pixels, span, slack, factor, portrait, actionWidth, gap, rightLimit } = fanDimensions(total, width, height, scale, away)
    const small = width < 620 || height < 550
    const size = (pixels * unit(depth)) / height
    const long = total > 12
    const dense = total > 1 && span / (total - 1) < pixels * 0.215
    const turn = Math.min(portrait ? 0.19 : long ? 0.27 : 0.355, (span / pixels) * 0.24)
    const base = portrait || long ? 0 : -0.093
    const sway = animated ? Math.sin(lastTime * 0.00134 - 0.48) : 0
    const drift = animated ? Math.sin(lastTime * 0.00164 + 0.7) : 0
    const tilt = new Quaternion().setFromEuler(
      new Euler((portrait ? -0.085 : -0.156) + 0.002 * sway, portrait || long ? 0 : -0.045, 0.0036 * drift, 'YXZ')
    )
    const down = away ? 0 : clamp((-gaze / rad - 46) / 40, 0, 1)
    const shift = away ? 0 : aside
    const liftView = away || portrait ? 0 : clamp((-gaze / rad - 25.5) * 0.0085, 0, 0.137)
    const offset =
      0.5 -
      (away ? 0.036 : portrait ? 0.047 : long ? 0.085 : 0.051) -
      (pixels / height) * 0.73 -
      liftView -
      down * (portrait ? 0.34 : 0.27)
    main.style.setProperty('--packet-height', Math.round(height * (0.5 - offset) + pixels * 0.94 + 8) + 'px')
    main.toggleAttribute('data-wide-hand', !away && span + pixels * 1.54 > width * 0.47)
    const x = away ? 0 : portrait ? -0.026 - 0.06 * down : -0.085 - 0.16 * down
    anchor.set(
      Math.max(-slack / height, Math.min(rightLimit / height, x - shift * (portrait ? 0.062 : 0.14))) * unit(depth) + 0.00036 * drift,
      -(offset + shift * 0.105) * unit(depth) + 0.00055 * sway,
      -depth
    )
    const point = (x: number, y: number, z: number) =>
      new Vector3(x, y, z).multiplyScalar(size).applyQuaternion(tilt).add(anchor)
    // The thumb is just in front of the top card. A common plane and ordered
    // depths prevent intersecting sheets as the fan opens.
    const spacing = Math.min(0.021, 0.2 / Math.max(1, total - 1))
    const top = (spacing * (total - 1)) / 2
    const pinchX = -0.204,
      pinchY = -0.438
    const handScale = clamp((height * 0.18 * factor) / pixels, 1.15, 1.5)
    const raised = cards.some((c) => c.node.classList.contains('hand-card--focus'))
    const hover = dense && !away && !raised && !ghost && !main.dataset.keyboard && matchMedia('(hover: hover)').matches
      ? cards.find(c => c.node.matches(':hover')) : undefined
    pinch(top, top + (raised || hover ? 0.09 : 0))
    grip.position.copy(point(pinchX, pinchY, 0))
    grip.quaternion.copy(tilt)
    grip.scale.set(size * handScale, size * handScale, size)
    wrist.copy(point(pinchX - 0.625 * handScale, pinchY - 0.745 * handScale, -0.145 - top * 0.46))
    posed.clear()
    dirty = false
    const parent = away ? mini : root
    let right = rect.left
    for (const [i, sheet] of cards.entries()) {
      const { node, mesh, material } = sheet
      if (mesh.parent !== parent) parent.add(mesh)
      const id = node.dataset.handCard!
      const lane = Number(node.style.getPropertyValue('--lane')) - 0.5
      const reflow = Number(node.style.getPropertyValue('--reflow'))
      const focus = node.classList.contains('hand-card--focus')
      const inspect = !away && dense && (focus || sheet === hover)
      const chosen = node.classList.contains('hand-card--selected') || node.matches(':focus-visible')
      const canCover = node.classList.contains('hand-card--cover')
      let goal = canCover ? 0.052 : 0
      if (chosen) goal = 0.19
      if (focus) goal = node.dataset.browse && chosen ? 0.32 : 0.27
      if (inspect) goal = 0.38
      if (ghost?.dataset.pickup === id) goal = 0.19
      if (away) goal = 0
      sheet.lift = animated ? goal + (sheet.lift - goal) * Math.exp(-dt / 45) : goal
      if (Math.abs(sheet.lift - goal) > 0.002) dirty = true
      else sheet.lift = goal
      const angle = base - lane * turn * 2
      const z = inspect || (focus && !node.dataset.browse) ? top + 0.09 : i * spacing - top
      const dx = (span / pixels) * lane + reflow * (small ? 0.19 : 0.33)
      const dy = -0.38 * (angle * angle) - 0.04 * lane
      const pos = point(dx - sheet.lift * Math.sin(angle), dy + sheet.lift * Math.cos(angle), z)
      const rotation = tilt.clone().multiply(new Quaternion().setFromAxisAngle(new Vector3(0, 0, 1), angle))
      let w = size * (inspect ? 1.15 : focus ? (node.dataset.browse ? 1.05 : 1.13) : 1)
      const sheetDepth = Math.min(1, spacing / (thickness + 0.005))
      if (!away && focus && node.dataset.touchFocus) {
        // Bring this sheet above the finger and face it towards the camera.
        // Keep the fan and the original touch slots stationary during a flick.
        const zoom = touchPreview(width, height, pixels, width / 2 + anchor.x * height / unit(depth) + dx * pixels,
          height * (.5 + offset) - pixels * .08)
        const world = unit(pickupDepth) / height
        pos.set((zoom.x - width / 2) * world, (height / 2 - zoom.y) * world, -pickupDepth)
        rotation.identity()
        w = zoom.size * world
      }
      // Hover must not move its own hit target out from under the pointer.
      if (dense && !focus && !ghost && !away) {
        const rest = point(dx, dy, i * spacing - top)
        projectFace(node, rect, camera, rest, rotation, size, true, sheetDepth)
      } else projectFace(node, rect, camera, pos, rotation, w, true, sheetDepth)
      for (const corner of projectedFace.get(node) ?? []) right = Math.max(right, corner.x)
      mesh.position.copy(pos)
      mesh.quaternion.copy(rotation)
      mesh.scale.set(w, w, w * sheetDepth)
      posed.set(id, { position: pos, rotation, size: w })
      sheet.edge.material = node.dataset.browse && !chosen ? cursor : gold
      sheet.lit = chosen || focus
      const dim = node.classList.contains('hand-card--dim')
      material.color.setScalar(chosen || focus ? 1.07 : dim ? 0.84 : 1)
    }
    // Reuse the printed corners, avoiding any layout reads. Absorb the
    // hand's idle sway so the button stays still under the pointer.
    const left = Math.min(width - gap - actionWidth, Math.ceil(right - rect.left) + gap)
    if (Math.abs(left - actionLeft) > 3) actionLeft = left
    main.style.setProperty('--decision-left', actionLeft + 'px')
    main.style.setProperty('--decision-width', actionWidth + 'px')
    main.style.setProperty('--decision-level', Math.round(height * (0.5 - offset)) + 'px')
  }
  function frame(now: number, animated: boolean, proof?: CardId) {
    const dt = clamp(now - lastTime, 0, 100)
    lastTime = now
    const pitch = root.parent!.rotation.x
    if (gaze !== pitch) {
      gaze = pitch
      dirty = true
    }
    if (away !== !!main.dataset.away) {
      dirty = true
      away = !!main.dataset.away
    }
    preview.visible = false
    if (!frozen) grip.visible = !away && !!cards.length
    if (!cards.length) {
      main.removeAttribute('data-wide-hand')
      if (actionLeft) {
        actionLeft = 0
        main.style.removeProperty('--decision-left')
        main.style.removeProperty('--decision-width')
        main.style.removeProperty('--decision-level')
      }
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
      kit.layout(id, 0)
      if (picked && ghost) {
        // Keep the original pose for collect(), but draw only the held
        // sheet while waiting for the server or returning a rejected move.
        mesh.visible = false
        const box = ghost.getBoundingClientRect()
        const distance = pickupDepth
        const world = unit(distance) / rect.height
        preview.visible = true
        preview.material.opacity = ghost.dataset.landing === 'pending' ? 1 : 0.58
        preview.material.map = material.map
        preview.position.set(
          (box.x + box.width / 2 - rect.x - rect.width / 2) * world,
          (rect.y + rect.height / 2 - box.y - box.height / 2) * world,
          -distance
        )
        preview.rotation.set(-0.045, 0.04, 0.035)
        preview.scale.setScalar(box.width * 0.965 * world)
        held = true
      } else {
        edge.visible = lit || (!away && !ghost && !main.dataset.keyboard && node.matches(':hover,:focus-visible'))
      }
    }
    const target = held ? 0.14 : 0.37
    bendThumb(target, animated ? dt : 0)
  }
  // The hand is re-rendered by React when a move is confirmed. Hold the
  // current pose until the selected sheets have cleared the remaining fan.
  function collect(ids: CardId[], freeze = true): Packet | undefined {
    if (!grip.visible || !ids.length || ids.some((id) => !posed.has(id))) return
    const tilt = grip.quaternion.clone()
    const center = packetTop([...posed.values()], tilt, anchor)
    const packet = ids.map((id) => {
      const pose = posed.get(id)!
      return { ...pose, id, depth: sheets.get(id)!.mesh.scale.z / pose.size }
    })
    if (freeze) frozen = true
    return { cards: packet, center, tilt }
  }
  function thaw() {
    if (frozen) dirty = true
    frozen = false
  }
  function show(id: CardId, pose?: HandPose, depth = 1) {
    const sheet = sheets.get(id)
    if (!sheet) return
    const { mesh, edge, material } = sheet
    mesh.visible = !!pose
    if (!pose) return
    if (mesh.parent !== root) root.add(mesh)
    mesh.position.copy(pose.position)
    mesh.quaternion.copy(pose.rotation)
    mesh.scale.set(pose.size, pose.size, pose.size * depth)
    material.color.setScalar(1)
    edge.visible = false
  }
  function worldPose(id: string) {
    const pose = posed.get(id)
    if (!pose) return
    return {
      position: pose.position.clone().applyMatrix4(root.matrixWorld),
      rotation: root.parent!.quaternion.clone().multiply(pose.rotation),
      size: pose.size,
      inGrip: true,
    }
  }
  function dispose() {
    root.removeFromParent()
    mini.removeFromParent()
    preview.material.dispose()
    main.style.removeProperty('--packet-height')
    for (const { material } of sheets.values()) {
      material.dispose()
    }
    if (!shared) kit.dispose()
    border.dispose()
    gold.map?.dispose()
    gold.dispose()
    cursor.map?.dispose()
    cursor.dispose()
    grip.traverse((node) => {
      if (node instanceof Mesh) {
        node.geometry.dispose()
        node.material.dispose()
      }
    })
  }
  return {
    shift(value: number) {
      if (aside !== value) dirty = true
      aside = value
    },
    sync,
    frame,
    worldPose,
    grip,
    fitSleeve,
    wrist,
    collect,
    thaw,
    show,
    root,
    get overlay() {
      return away && !frozen && cards.length && root.visible ? mini : null
    },
    dispose,
  }
}
