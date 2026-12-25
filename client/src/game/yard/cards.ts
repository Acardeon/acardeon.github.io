import {
  BoxGeometry,
  CanvasTexture,
  DoubleSide,
  Euler,
  Group,
  Mesh,
  MeshBasicMaterial,
  PlaneGeometry,
  Quaternion,
  SRGBColorSpace,
  Vector3,
  type PerspectiveCamera,
} from 'three'
import {
  CARD_PLAY_MS,
  RANK_TEXT,
  RU_RANK_TEXT,
  SUITS,
  type CardId,
  type GameCue,
  type GameView,
  type Rank,
  type ModelId,
} from '../../../../shared/game.js'
import { useSettings } from '../../stores/settings.js'
import { seenDeal } from './hit.js'
import { firstPersonHand, type HandPose } from './fan.js'
import { aspect, thickness, projectFace, edgeMaterial, edgePlane } from './paper.js'
import { landed, playMs, throwMotion, type Packet, type WristPose } from './throw.js'
import { clamp, rad } from './mesh.js'

type Face = CardId | 'back'
const symbols = ['♠', '♣', '♦', '♥']
const w = 224,
  h = 320
function atlas() {
  const prefs = useSettings.getState()
  const canvas = document.createElement('canvas')
  canvas.width = w * 9
  canvas.height = h * 6
  const ctx = canvas.getContext('2d')!
  const faces = new Map<Face, BoxGeometry>()
  const texture = new CanvasTexture(canvas)
  texture.colorSpace = SRGBColorSpace
  texture.anisotropy = 8
  const paint = new MeshBasicMaterial({ map: texture })
  function plate(id: Face) {
    const x = faces.size % 9,
      y = Math.floor(faces.size / 9)
    const shape = new BoxGeometry(1, aspect, thickness)
    const uv = shape.attributes.uv
    for (let i = 0; i < uv.count; i++) {
      const side = i < 16
      const u = side ? 0.02 : uv.getX(i),
        v = side ? 0.03 : uv.getY(i)
      uv.setXY(i, (x + 0.012 + 0.976 * u) / 9, 1 - (y + 0.012 + 0.976 * (1 - v)) / 6)
    }
    faces.set(id, shape)
    ctx.setTransform(1, 0, 0, 1, w * x, h * y)
    ctx.fillStyle = '#f7edd6'
    ctx.fillRect(0, 0, w, h)
    ctx.strokeStyle = '#c9b797'
    ctx.lineWidth = 3
    ctx.strokeRect(7, 7, w - 14, h - 14)
  }
  ctx.textAlign = 'center'
  for (const [s, suit] of SUITS.entries())
    for (let r = 2; r <= 14; r++) {
      plate((suit + '-' + r) as CardId)
      ctx.fillStyle = s > 1 ? '#b32633' : '#18232b'
      const rank = (prefs.russianRanks ? RU_RANK_TEXT : RANK_TEXT)[r as Rank]
      for (let i = 0; i < 2; i++) {
        ctx.save()
        if (i) {
          ctx.translate(w, h)
          ctx.rotate(Math.PI)
        }
        ctx.scale(1, 1.35)
        ctx.font = 'bold ' + (r === 10 ? 68 : 98) + 'px Arial'
        ctx.fillText(rank, 53, 99)
        ctx.font = '89px Arial'
        ctx.fillText(symbols[s], 51, 181)
        ctx.restore()
      }
      ctx.font = '55px Arial'
      ctx.fillText(symbols[s], 112, 185)
      for (let j = 0; j < Math.min(5, r - 1); j++) {
        ctx.fillRect(121 + j * 15, 41, 7, 9)
        ctx.fillRect(95 - j * 15, 270, 7, 9)
      }
    }
  plate('back')
  ctx.fillStyle = { classic: '#254744', burgundy: '#6b3037', midnight: '#203659' }[prefs.back]
  ctx.fillRect(12, 12, 200, 296)
  ctx.strokeStyle = '#b49868'
  ctx.strokeRect(21, 21, 182, 278)
  ctx.lineWidth = 1.5
  for (let i = 0; i < 7; i++)
    for (let j = 0; j < 11; j++) {
      ctx.save()
      ctx.translate(37 + i * 25, 35 + j * 25)
      ctx.rotate(0.7854)
      ctx.strokeRect(-8, -8, 16, 16)
      ctx.restore()
    }
  ctx.beginPath()
  ctx.arc(112, 160, 50, 0, Math.PI * 2)
  ctx.fill()
  ctx.stroke()
  ctx.font = 'bold 83px Arial'
  ctx.fillStyle = '#f0c98e'
  ctx.fillText('♠', 112, 187)
  return { faces, paint, texture }
}
export type Batch = { id: number; cues: GameCue[] } | null
type Flight = {
  source: Vector3
  end: Vector3
  from: Face
  to: Face
  start: number
  duration: number
  owner?: string
  target?: CardId
  remote?: string
  kind: string
  held?: HandPose
}
const yAxis = new Vector3(0, 1, 0)
const tableCards = (g: GameView) =>
  g.table.flatMap((pair) => (pair.defense ? [pair.attack.id, pair.defense.id] : [pair.attack.id]))
export function deck3D(layer: HTMLElement, camera: PerspectiveCamera, self: string, yaw: number, model?: ModelId) {
  const fan = model ? firstPersonHand(layer.closest('main')!, camera, model) : null
  const { faces, paint, texture } = atlas()
  const group = new Group()
  const shadowMat = new MeshBasicMaterial({
    color: 0x091725,
    transparent: true,
    opacity: 0.36,
    depthWrite: false,
    side: DoubleSide,
  })
  const plane = new PlaneGeometry(1, aspect)
  const pool: Mesh[] = []
  const shadows: Mesh[] = []
  const flying: Flight[] = []
  let drawn = 0,
    shaded = 0,
    width = 0,
    height = 0,
    scale = 1,
    size = 0.132,
    pile = 0.132
  const rotate = (v: Vector3) => v.applyAxisAngle(yAxis, yaw)
  const at = (x: number, z: number, y = 0.764) => rotate(new Vector3(x, y, z))
  const flat = new Quaternion().setFromEuler(new Euler(-Math.PI / 2, yaw, 0, 'YXZ'))
  const turn = (deg: number) =>
    flat.clone().multiply(new Quaternion().setFromAxisAngle(new Vector3(0, 0, 1), deg * rad))
  const attack = turn(1.6),
    cover = turn(-3)
  const printed = (pos: Vector3) => (pos.y > 0.766 ? cover : attack)
  const ink = {
    hint: edgeMaterial('hint'),
    choice: edgeMaterial('choice'),
    slot: edgeMaterial('slot'),
    challenge: edgeMaterial('challenge'),
  }
  const rims: ReturnType<typeof edgePlane>[] = []
  let marked = 0
  function mark(node: HTMLElement | undefined, pos: Vector3, rotation: Quaternion, isSlot = false) {
    if (!node || node.matches(':disabled')) return
    const chosen = node.matches(':focus-visible,.table-pair--selected .table-card--attack,.transfer-slot--ready')
    const hint = node.classList.contains('table-card--available')
    const dispute = node.classList.contains('table-card--defense')
    if (!isSlot && !chosen && !hint && !dispute) return
    const material =
      chosen || node.matches(':hover') ? ink.choice : isSlot ? ink.slot : dispute ? ink.challenge : ink.hint
    let edge = rims[marked++]
    if (!edge) {
      edge = edgePlane(material)
      group.add(edge)
      rims.push(edge)
    }
    edge.visible = true
    edge.material = material
    edge.position.copy(pos)
    edge.quaternion.copy(rotation)
    edge.scale.setScalar(size)
    edge.translateZ(size * (thickness / 2 + 0.001))
  }
  const poses = new Map<CardId, Vector3>()
  const handSlots = new Map<string, HandPose>()
  const labels = new Map<string, HTMLElement>()
  const grips = new Map<string, Vector3>()
  const orientations = new Map<string, Quaternion>()
  const action = new Map<string, { time: number; kind: string }>()
  let previous: GameView | undefined,
    lastBatch = -1,
    layoutDirty = true
  let bound: DOMRect
  let north = new Vector3(),
    south = new Vector3(),
    trump = new Vector3()
  function place(id: Face, pos: Vector3, rotation: Quaternion, w: number, shadow = false, thickness = 1) {
    let mesh = pool[drawn++]
    if (!mesh) {
      mesh = new Mesh(faces.get(id), paint)
      pool.push(mesh)
      group.add(mesh)
    }
    mesh.visible = true
    mesh.geometry = faces.get(id)!
    mesh.position.copy(pos)
    mesh.scale.set(w, w, w * thickness)
    mesh.quaternion.copy(rotation)
    if (shadow) {
      let shade = shadows[shaded++]
      if (!shade) {
        shade = new Mesh(plane, shadowMat)
        shadows.push(shade)
        group.add(shade)
      }
      shade.visible = true
      shade.position.copy(pos).add(rotate(new Vector3(0.003, 0, 0.005)))
      shade.position.y = 0.7604
      shade.scale.set(w * 1.04, w * 1.04, 1)
      shade.quaternion.copy(rotation)
    }
    return mesh
  }
  function resize(rect: DOMRect) {
    bound = rect
    width = rect.width
    height = rect.height
    const ratio = width / height
    scale = clamp(ratio * 1.53, 0.54, 1)
    size = clamp(0.145 * scale * (useSettings.getState().scale / 120), 0.118 * scale, 0.15 * scale)
    const narrow = ratio < 1.08
    pile = narrow ? size * 0.72 : size
    const behind = 0.17 - 0.487 * scale
    north = narrow ? at(-0.17 * scale, behind, 0.78) : at(-0.461, 0.102, 0.78)
    south = narrow ? at(0.17 * scale, behind, 0.776) : at(0.46, 0.098, 0.776)
    trump = narrow ? at(-0.065 * scale, behind, 0.764) : at(-0.449, -0.035, 0.764)
    layoutDirty = true
  }
  // Fill the player's side first. Keep a full card plus a gap between rows.
  const slot = (i: number, defended = false) =>
    at(
      ([0, -1, 1][i % 3] * 0.226 + (defended ? 0.034 : -0.03)) * scale,
      (width / height < 1.08 ? 0.17 : 0.224) - (i < 3 ? 0 : 0.256 * scale) + (defended ? 0.024 : 0),
      defended ? 0.769 : 0.764
    )
  function targets(game: GameView) {
    for (const [id, pos] of poses) {
      const label = labels.get(id)
      if (label) projectFace(label, bound, camera, pos, printed(pos), size)
    }
    const empty = labels.get('slot')
    if (empty) projectFace(empty, bound, camera, slot(game.table.length), attack, size)
    for (const [key, pos] of [
      ['deck', north],
      ['discard', south],
    ] as const) {
      const label = labels.get(key)
      if (!label) continue
      const p = pos.clone().project(camera)
      label.style.visibility = p.z > 1 ? 'hidden' : ''
      const narrow = width / height < 1.08
      const x = ((p.x + 1) * width) / 2
      label.style.left = x + 'px'
      label.style.top = ((1 - p.y) * height) / 2 + (narrow ? -0.03 * height - 22 : 0.057 * height) + 'px'
    }
    layoutDirty = false
  }
  function readHand() {
    handSlots.clear()
    if (fan && previous)
      for (const card of previous.hand) {
        const pose = fan.worldPose(card.id)
        if (pose) handSlots.set(card.id, pose)
      }
  }
  function reveal() {
    layer
      .closest('main')
      ?.querySelectorAll('[data-arriving]')
      .forEach((el) => el.removeAttribute('data-arriving'))
  }
  let play:
    | { packet: Packet; start: number; duration: number; ends: Vector3[]; origin?: Vector3; facing?: Quaternion }
    | undefined
  function stopPlay() {
    if (!play) return
    fan?.thaw()
    delete layer.dataset.throwing
    for (const card of play.packet.cards) fan?.show(card.id)
    play = undefined
  }
  function animatePlay(now: number, pending: Set<CardId>): WristPose | undefined {
    if (!play || !fan) return
    const { packet, start, duration, ends } = play
    const t = clamp((now - start) / duration, 0, 1)
    if (t >= 1) {
      stopPlay()
      return
    }
    // Before release the camera and grip move as one. After release the
    // flight is in world space, even if the player looks away mid-throw.
    if (t >= 0.43 && !play.facing) {
      play.origin = camera.position.clone()
      play.facing = camera.quaternion.clone()
    }
    const origin = play.origin ?? camera.position
    const facing = play.facing ?? camera.quaternion
    const inv = facing.clone().invert()
    const targets = ends.map((end) => ({
      position: end.clone().sub(origin).applyQuaternion(inv),
      rotation: inv.clone().multiply(printed(end)),
      size,
    }))
    const { wrist, moving } = throwMotion(packet, targets, t)
    wrist.position.applyQuaternion(facing).add(origin)
    wrist.rotation.premultiply(facing)
    const view = camera.quaternion.clone().invert()
    for (const card of moving) {
      if (t >= landed) {
        fan.show(card.id)
        continue
      }
      pending.add(card.id)
      card.position.applyQuaternion(facing).add(origin).sub(camera.position).applyQuaternion(view)
      card.rotation.premultiply(facing).premultiply(view)
      fan.show(card.id, card, card.depth)
    }
    return wrist
  }
  function clear() {
    stopPlay()
    flying.length = 0
    reveal()
    action.clear()
  }
  function update(game: GameView, batch: Batch, enabled: boolean, now: number) {
    const before = previous
    readHand()
    previous = game
    const next = tableCards(game)
    const old = new Map(poses)
    poses.clear()
    labels.clear()
    for (const [i, pair] of game.table.entries()) {
      poses.set(pair.attack.id, slot(i))
      if (pair.defense) poses.set(pair.defense.id, slot(i, true))
    }
    layer.querySelectorAll<HTMLElement>('[data-played]').forEach((el) => labels.set(el.dataset.played!, el))
    for (const key of ['deck', 'discard', 'slot']) {
      const el = layer.querySelector<HTMLElement>(key === 'slot' ? '[data-transfer-slot]' : '.table-pile--' + key)
      if (el) labels.set(key, el)
    }
    layoutDirty = true
    const prevSlots = new Map(handSlots)
    const changed = batch && lastBatch !== batch.id
    const played = batch?.cues.find((c) => ['attack', 'throw', 'defend', 'transfer'].includes(c.kind))
    const added = next.filter((c) => !old.has(c))
    const { animationSpeed: speed } = useSettings.getState()
    let collected = false
    if (enabled && before && changed && played?.playerId === self && game.version === before.version + 1 && fan) {
      stopPlay()
      const packet = fan.collect(added)
      if (packet) {
        play = { packet, start: now, duration: playMs / speed, ends: added.map((id) => poses.get(id)!) }
        collected = true
        layer.dataset.throwing = added.join(' ')
      }
    }
    fan?.sync(bound)
    fan?.frame(now, enabled)
    readHand()
    if (batch) lastBatch = batch.id
    if (!batch || !enabled || (before && game.version > before.version + 1)) {
      clear()
      return
    }
    if (!changed || (before && game.version === before.version)) return
    const grip = (player: string) => grips.get(player)?.clone() ?? at(0, 0.27, 0.87)
    const send = (
      source: Vector3,
      end: Vector3,
      from: Face,
      to: Face,
      delay: number,
      kind: string,
      player?: string,
      target?: CardId
    ) => {
      // A quick pass/take can arrive while a longer first-person throw is playing.
      const collectAt =
        play && (kind === 'discard' || kind === 'take' || kind === 'challenge')
          ? play.start + play.duration * landed
          : now
      const flight = {
        source: source.clone(),
        end: end.clone(),
        from,
        to,
        kind,
        start: Math.max(now, collectAt) + delay / speed,
        duration: CARD_PLAY_MS / speed,
        owner: player,
        target,
        held: target && !player ? prevSlots.get(target) : undefined,
        remote: player && player !== self ? player : undefined,
      }
      if (target) {
        const earlier = flying.findIndex((f) => f.target === target)
        if (earlier >= 0) flying.splice(earlier, 1)
        if (player === self)
          layer
            .closest('main')
            ?.querySelector('[data-hand-card="' + target + '"]')
            ?.setAttribute('data-arriving', '')
      }
      flying.push(flight)
    }
    if (!before && game.phase === 'DEALING' && batch.cues.some((c) => c.kind === 'deal') && !seenDeal.has(batch)) {
      seenDeal.add(batch)
      const gap = Math.min(64, 1300 / (game.players.length * 6))
      for (let j = 0; j < 6; j++)
        game.players.forEach(({ id }, seat) => {
          const local = id === self ? game.hand[j]?.id : undefined
          send(
            north,
            (local && handSlots.get(local)?.position) || grip(id),
            'back',
            local ?? 'back',
            (j * game.players.length + seat) * gap,
            'deal',
            id,
            local
          )
        })
      return
    }
    if (!before) return
    let draws = 0
    if (played?.playerId && !collected) {
      const id = played.playerId
      for (const card of added) {
        const local = id === self
        send(
          local ? (prevSlots.get(card)?.position ?? grip(id)) : grip(id),
          poses.get(card)!,
          local ? card : 'back',
          card,
          0,
          played.kind,
          undefined,
          card
        )
      }
    }
    for (const [index, cue] of batch.cues.entries()) {
      const { kind, playerId: id, cardId: card } = cue
      if (id && kind !== 'role' && kind !== 'draw') action.set(id, { time: now, kind })
      if (kind === 'discard') action.set(before.defenderId, { time: now, kind })
      if (kind === 'challenge' && id && card && old.has(card)) {
        send(
          old.get(card)!,
          handSlots.get(card)?.position ?? grip(id),
          card,
          id === self ? card : 'back',
          0,
          kind,
          id,
          card
        )
        old.delete(card)
      }
      if (kind === 'take' || kind === 'discard') {
        let delay = 0
        for (const [key, source] of old) {
          const taking = kind === 'take' && id
          send(
            source,
            taking ? (handSlots.get(key)?.position ?? grip(id)) : south,
            key,
            taking && id === self ? key : 'back',
            delay,
            kind,
            taking ? id : undefined,
            key
          )
          delay += 14
        }
      }
      if (kind === 'draw' && id) {
        const count = cue.count ?? 1
        const after = batch.cues
          .slice(index + 1)
          .reduce(
            (n, c) => n + (c.playerId === self && (c.kind === 'take' || c.kind === 'draw') ? (c.count ?? 1) : 0),
            0
          )
        for (let i = 0; i < count; i++) {
          const local = id === self ? game.hand.at(i - count - after)?.id : undefined
          const last = cue.openTrump && i === count - 1
          send(
            last ? trump : north,
            (local && handSlots.get(local)?.position) || grip(id),
            last && before.trumpCard ? before.trumpCard.id : 'back',
            local ?? 'back',
            115 + draws++ * 42,
            last ? 'trump' : 'draw',
            id,
            local
          )
        }
      }
    }
  }
  function render(now: number, game: GameView, looking: boolean, proof: boolean, animated: boolean) {
    if (play && now - play.start >= play.duration * 0.438) fan?.thaw()
    if (play && now - play.start >= play.duration * 0.7 && layer.dataset.throwing) delete layer.dataset.throwing
    fan?.frame(now, animated, proof && game.attackerId === self ? game.proof?.card.id : undefined)
    drawn = shaded = marked = 0
    if (looking || layoutDirty) targets(game)
    const pending = new Set<CardId>()
    const wrist = animatePlay(now, pending)
    const missing = new Map<string, number>()
    for (let i = flying.length - 1; i >= 0; i--) {
      const f = flying[i],
        t = clamp((now - f.start) / f.duration, 0, 1)
      if (t >= 1) {
        if (f.target)
          layer
            .closest('main')
            ?.querySelector('[data-hand-card="' + f.target + '"]')
            ?.removeAttribute('data-arriving')
        flying.splice(i, 1)
        continue
      }
      if (t === 0 && f.target && pending.has(f.target)) continue
      if (f.target) pending.add(f.target)
      if (f.remote) missing.set(f.remote, (missing.get(f.remote) ?? 0) + 1)
      if (t === 0 && (f.kind === 'deal' || f.kind === 'draw')) continue
      const arrival = f.owner === self && f.target ? fan?.worldPose(f.target) : undefined
      const inHand = arrival ?? f.held
      const slide = inHand?.inGrip ? 0.24 : 0
      // Slip a card parallel to its neighbours until its lower edge has
      // cleared the fingertips. Rotate and throw only outside the pinch.
      const u = clamp((t - (arrival ? 0 : slide)) / (1 - slide), 0, 1)
      const blend = arrival ? u : 1 - u
      const p = f.source.clone().lerp(arrival?.position ?? f.end, u)
      if (inHand && slide) {
        const lift = Math.min(1, (arrival ? 1 - t : t) / slide)
        p.addScaledVector(new Vector3(0, 1, 0).applyQuaternion(inHand.rotation), inHand.size * 1.23 * lift * blend)
      }
      p.y += Math.sin(Math.PI * u) * 0.067
      if (f.kind === 'throw') p.x += Math.sin(Math.PI * u) * 0.06
      const flip = f.from !== f.to
      const rot = turn(Math.sin(u * Math.PI) * 4)
      if (flip) rot.multiply(new Quaternion().setFromAxisAngle(yAxis, Math.PI * (u < 0.5 ? u : u - 1)))
      if (inHand) rot.slerp(inHand.rotation, blend)
      place(u < 0.5 ? f.from : f.to, p, rot, inHand ? size + (inHand.size - size) * blend : size)
    }
    for (const [id, pos] of poses)
      if (!pending.has(id)) {
        place(id, pos, printed(pos), size, true)
        mark(labels.get(id), pos, printed(pos))
      }
    mark(labels.get('slot'), slot(game.table.length), attack, true)
    for (let i = marked; i < rims.length; i++) rims[i].visible = false
    if (game.trumpCard) place(game.trumpCard.id, trump, turn(3), pile, true)
    if (game.deckCount > 1 || flying.some((f) => f.kind === 'deal' && now < f.start)) {
      const height = Math.max(0.005, game.deckCount * 0.00087)
      north.y = 0.768 + height / 2
      place('back', north, turn(-3), pile, true, height / (pile * 0.015))
    }
    if (game.discardCount) {
      const height = Math.max(0.003, game.discardCount * 0.00065)
      south.y = 0.764 + height / 2
      place('back', south, turn(7), pile, true, height / (pile * 0.015))
    }
    for (const player of game.players) {
      if (player.id === self) continue
      const grip = grips.get(player.id)
      if (!grip) continue
      const count = player.cards - (missing.get(player.id) ?? 0) - Number(proof && player.id === game.attackerId)
      const facing = orientations.get(player.id)!
      for (let i = 0; i < count; i++) {
        const d = (i - (count - 1) / 2) * Math.min(0.18, 1.15 / count)
        const center = new Vector3(
          Math.sin(d) * 0.102,
          0.031 - 0.057 * (1 - Math.cos(d)),
          (i - (count - 1) / 2) * Math.min(0.0014, 0.01 / count)
        )
          .applyQuaternion(facing)
          .add(grip)
        const rot = facing.clone().multiply(new Quaternion().setFromAxisAngle(new Vector3(0, 0, 1), -d))
        place('back', center, rot, 0.083, false, Math.min(1, 7.5 / count))
      }
    }
    for (let i = drawn; i < pool.length; i++) pool[i].visible = false
    for (let i = shaded; i < shadows.length; i++) shadows[i].visible = false
    return wrist
  }
  function dispose() {
    clear()
    fan?.dispose()
    for (const shape of faces.values()) shape.dispose()
    paint.dispose()
    texture.dispose()
    for (const edge of rims) edge.geometry.dispose()
    for (const mat of Object.values(ink)) {
      mat.map?.dispose()
      mat.dispose()
    }
    shadowMat.dispose()
    plane.dispose()
  }
  return { group, grips, orientations, resize, update, render, fan, action, clear, dispose }
}
