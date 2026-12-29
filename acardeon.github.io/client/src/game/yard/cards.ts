import { Euler, Group, Mesh, MeshBasicMaterial, Quaternion, Vector3, type PerspectiveCamera } from 'three'
import { CARD_PLAY_MS, TOAST_CARD_MS, type CardId, type GameCue, type GameView, type ModelId } from '../../../../shared/game.js'
import { useSettings } from '../../stores/settings.js'
import { isPlacement, type Landings } from '../landings.js'
import { piles } from './seats.js'
import { seenDeal } from './hit.js'
import { firstPersonHand, type HandPose } from './fan.js'
import { cardKit } from './stock.js'
import { thickness, projectFace, edgeMaterial, edgePlane } from './paper.js'
import { step, landed, playMs, showTrump, throwMotion, type Packet, type WristPose } from './throw.js'
import { fanSlot, opponentThrow, opponentTrump, queuePlay, queueStroke, type OpponentPlay, type PlayTime } from './opponent.js'
import type { man } from './men.js'
import { clamp, rad } from './mesh.js'

type Face = CardId | 'back'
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
export function deck3D(layer: HTMLElement, camera: PerspectiveCamera, self: string, yaw: number, model?: ModelId, landings?: Landings) {
  const kit = cardKit()
  const fan = model ? firstPersonHand(layer.closest('main')!, camera, model, kit) : null
  const back = kit.ink('back', layer.querySelector('[data-yard-back]'))
  const unknown = kit.ink('unknown', layer.querySelector('[data-yard-unknown]'))
  // The fan's +Z side points outwards. The throw rig uses the opposite
  // convention, so reverse the materials as the card enters the right hand.
  const hiddenFan = [back, unknown]
  const hiddenThrow = [unknown, back]
  const group = new Group()
  const shadowMat = new MeshBasicMaterial({
    color: 0x091725,
    transparent: true,
    opacity: 0.36,
    depthWrite: false,
  })
  const pool: Mesh[] = []
  const sixes: Mesh[] = []
  const remaining: Mesh[] = []
  // Only sixes collected in the final pickup count towards the loser's
  // public hand size. Those sheets are already flying to the shoulders.
  function heldCount(game: GameView, player: GameView['players'][number]) {
    const straps = game.result?.epaulettes
    return player.cards - (straps?.taken && player.id === game.result?.foolId ? straps.cards.length : 0)
  }
  function finalHand(game: GameView, index: number) {
    const player = game.players[index]
    if (player.id === self) {
      for (const card of game.hand) {
        if (sixes.some(sheet => sheet.name === card.id)) continue
        remaining.push(new Mesh(kit.paper, [back, kit.ink(card.id)]))
      }
    } else {
      const count = heldCount(game, player)
      for (let i = 0; i < count; i++) remaining.push(new Mesh(kit.paper, hiddenFan))
    }
    return remaining
  }
  const shadows: Mesh[] = []
  const flying: Flight[] = []
  const destinations = new Map<CardId, { sender: string; kind: string; position: Vector3 }>()
  let inFlight: { position: Vector3; sender: string; progress: number } | undefined
  let packetSize = 0
  // Follow one packet through pickup and release. A second player may
  // start moving before it lands. Never average across separate throws.
  function track(id: CardId, position: Vector3, progress: number) {
    const target = destinations.get(id)
    if (!target) return
    const { sender } = target
    if (!inFlight || progress > inFlight.progress) {
      inFlight = { position: position.clone(), sender, progress }
      packetSize = 1
    } else if (sender === inFlight.sender && progress === inFlight.progress) {
      inFlight.position.lerp(position, 1 / ++packetSize)
    }
  }
  let drawn = 0,
    shaded = 0,
    width = 0,
    height = 0,
    scale = 1,
    size = 0.132,
    frontRow = 0.224,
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
    candidate: edgeMaterial('candidate'),
    choice: edgeMaterial('choice'),
    slot: edgeMaterial('slot'),
    challenge: edgeMaterial('challenge'),
  }
  const rims: ReturnType<typeof edgePlane>[] = []
  let marked = 0
  function mark(node: HTMLElement | undefined, pos: Vector3, rotation: Quaternion, isSlot = false) {
    if (!node || node.matches(':disabled')) return
    // In free look the pointer travels across the table as the camera turns.
    // Only the target that E will cover should get the solid gold border.
    const keyboard = node.matches('main[data-keyboard] .table-card--attack')
    const chosen =
      node.matches('.table-pair--selected .table-card--attack,.transfer-slot--ready') ||
      (!keyboard && node.matches(':focus-visible'))
    const hint = node.classList.contains('table-card--available')
    const dispute = node.classList.contains('table-card--defense')
    if (!isSlot && !chosen && !hint && !dispute) return
    const suggested = keyboard ? ink.candidate : ink.hint
    const material =
      chosen || (!keyboard && node.matches(':hover'))
        ? ink.choice
        : isSlot
          ? ink.slot
          : dispute
            ? ink.challenge
            : suggested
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
  const actors = new Map<string, ReturnType<typeof man>>()
  const throws = new Map<string, OpponentPlay[]>()
  const action = new Map<string, { time: number; kind: string }>()
  let previous: GameView | undefined,
    lastBatch = -1,
    layoutDirty = true
  let bound: DOMRect
  let north = new Vector3(),
    south = new Vector3(),
    trump = new Vector3()
  function place(
    print: Face | MeshBasicMaterial[],
    pos: Vector3,
    rotation: Quaternion,
    w: number,
    shadow = false,
    depth = 1
  ) {
    let mesh = pool[drawn++]
    if (!mesh) {
      mesh = new Mesh(kit.paper, back)
      pool.push(mesh)
      group.add(mesh)
    }
    mesh.visible = true
    mesh.material = typeof print === 'string' ? kit.ink(print) : print
    mesh.position.copy(pos)
    mesh.scale.set(w, w, w * depth)
    mesh.quaternion.copy(rotation)
    if (shadow) {
      let shade = shadows[shaded++]
      if (!shade) {
        shade = new Mesh(kit.paper, shadowMat)
        shadows.push(shade)
        group.add(shade)
      }
      shade.visible = true
      shade.position.copy(pos).add(rotate(new Vector3(0.003, 0, 0.005)))
      shade.position.y = 0.7604
      shade.scale.set(w * 1.04, w * 1.04, 0.0001)
      shade.quaternion.copy(rotation)
    }
    return mesh
  }
  function resize(rect: DOMRect) {
    kit.resize()
    bound = rect
    width = rect.width
    height = rect.height
    const ratio = width / height
    scale = clamp(ratio * 1.53, 0.54, 1)
    size = clamp(0.145 * scale * (useSettings.getState().scale / 120), 0.118 * scale, 0.15 * scale)
    const narrow = ratio < 1.08
    pile = narrow ? size * 0.72 : size
    // Reserve room for the enlarged actions above a dense portrait fan.
    frontRow = narrow ? 0.17 - 0.105 * clamp((650 - height) / 140, 0, 1) : 0.224
    const behind = frontRow - 0.487 * scale
    north = narrow ? at(-0.17 * scale, behind, 0.78) : at(piles.deck[0], piles.deck[1], 0.78)
    south = narrow ? at(0.17 * scale, behind, 0.776) : at(piles.discard[0], piles.discard[1], 0.776)
    trump = narrow ? at(-0.065 * scale, behind, 0.764) : at(piles.trump[0], piles.trump[1], 0.764)
    layoutDirty = true
  }
  // Fill the player's side first. Keep a full card plus a gap between rows.
  const slot = (i: number, defended = false) =>
    at(
      ([0, -1, 1][i % 3] * 0.226 + (defended ? 0.034 : -0.03)) * scale,
      frontRow - (i < 3 ? 0 : 0.256 * scale) + (defended ? 0.024 : 0),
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
      const x = ((p.x + 1) * width) / 2 + (narrow ? 0 : (key === 'deck' ? -1 : 1) * 0.037 * height)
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
  const plays: (PlayTime & { packet: Packet; ends: Vector3[]; origin?: Vector3; facing?: Quaternion })[] = []
  function advancePlay(now: number) {
    while (plays.length && now >= plays[0].start + plays[0].duration) {
      for (const card of plays.shift()!.packet.cards) fan?.show(card.id)
      if (!plays.length) {
        fan?.thaw()
        delete layer.dataset.throwing
      } else layer.dataset.throwing = plays[0].packet.cards.map((c) => c.id).join(' ')
    }
  }
  function animatePlay(now: number, pending: Set<CardId>): WristPose | undefined {
    const [play, queued] = plays
    if (!play || !fan) return
    // React has already removed these cards from the hand. Keep each sheet
    // at its captured fan slot until the first stroke returns to the table.
    if (queued) {
      for (const card of queued.packet.cards) {
        pending.add(card.id)
        fan.show(card.id, card, card.depth)
      }
    }
    const { packet, start, duration, ends } = play
    const t = clamp((now - start) / duration, 0, 1)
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
    const { wrist, moving, placement } = throwMotion(packet, targets, t)
    wrist.position.applyQuaternion(facing).add(origin)
    wrist.rotation.premultiply(facing)
    const view = camera.quaternion.clone().invert()
    for (const card of moving) {
      if (t >= landed) {
        fan.show(card.id)
        continue
      }
      pending.add(card.id)
      card.position.applyQuaternion(facing).add(origin)
      if (now >= start) track(card.id, card.position, t / landed)
      card.position.sub(camera.position).applyQuaternion(view)
      card.rotation.premultiply(facing).premultiply(view)
      kit.layout(card.id, placement)
      fan.show(card.id, card, card.depth)
    }
    // The packet stays in the fan while the same hand sets down a glass.
    return now >= start ? wrist : undefined
  }
  function clear() {
    inFlight = undefined
    destinations.clear()
    landings?.clear()
    throws.clear()
    advancePlay(Infinity)
    flying.length = 0
    reveal()
    action.clear()
  }
  function update(game: GameView, batch: Batch, enabled: boolean, now: number, roomTime = Date.now()) {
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
    // Reserve the winning cards through the pickup. At the camera cut the
    // same print and placement pass to the actor, including on reconnect.
    const straps = game.result?.epaulettes
    if (straps)
      for (const [i, card] of straps.cards.entries()) {
        const source = slot(straps.firstSlot + i)
        old.delete(card.id)
        poses.set(card.id, source)
        if (sixes[i]) continue
        const front = kit.ink(card.id, layer.querySelector('[data-yard-six="' + card.id + '"]'))
        const sheet = new Mesh(kit.paper, [front, back])
        sheet.name = card.id
        sheet.position.copy(source)
        sheet.quaternion.copy(attack)
        sheet.scale.setScalar(size)
        sixes.push(sheet)
      }
    layer.querySelectorAll<HTMLElement>('[data-played]').forEach((el) => labels.set(el.dataset.played!, el))
    for (const key of ['deck', 'discard', 'slot']) {
      const el = layer.querySelector<HTMLElement>(key === 'slot' ? '[data-transfer-slot]' : '.table-pile--' + key)
      if (el) labels.set(key, el)
    }
    for (const id of next) kit.ink(id, labels.get(id))
    if (game.trumpCard) kit.ink(game.trumpCard.id, layer.querySelector('[data-yard-trump]'))
    if (game.proof) kit.ink(game.proof.card.id, layer.querySelector('[data-yard-proof]'))
    layoutDirty = true
    const prevSlots = new Map(handSlots)
    const changed = batch && lastBatch !== batch.id
    const played = batch?.cues.find(isPlacement)
    const added = next.filter((c) => !old.has(c))
    const { animationSpeed: speed } = useSettings.getState()
    // Convert the shared handoff deadline only once, on receipt. Both
    // viewpoints keep the cards at the pinch until the hand is free.
    const wait = Math.max(0, (played?.cardAt ?? roomTime) - roomTime)
    const start = now + wait
    const deadline = played?.cardAt === undefined ? undefined : now + (played.cardAt - roomTime) + TOAST_CARD_MS
    const duration = Math.min(playMs / speed, (deadline ?? Infinity) - start)
    // With a stale snapshot the hand may already be back on the glass.
    // Let the sheet settle independently instead of replaying the arm.
    const useHand = duration >= 320
    advancePlay(now)
    let collected = false
    if (enabled && before && changed && played?.playerId === self && game.version === before.version + 1 && fan && useHand) {
      const packet = fan.collect(added)
      if (packet) {
        const ends = added.map((id) => poses.get(id)!)
        const waiting = queueStroke(plays, { packet, start, duration, ends, deadline }, now)
        if (waiting) {
          waiting.packet.cards.push(...packet.cards)
          waiting.ends.push(...ends)
        }
        collected = true
        layer.dataset.throwing = plays.flatMap((p) => p.packet.cards.map((c) => c.id)).join(' ')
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
    const collectAt = Math.max(
      now,
      ...plays.map((p) => p.start + p.duration * landed),
      ...Array.from(throws.values(), (queue) => {
        const last = queue[queue.length - 1]
        return last.start + last.duration * landed
      })
    )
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
      const collects = kind === 'discard' || kind === 'take' || kind === 'challenge'
      const flight = {
        source: source.clone(),
        end: end.clone(),
        from,
        to,
        kind,
        start: (collects ? collectAt : target && !player && kind === played?.kind ? start : now) + delay / speed,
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
    if (played) landings?.start(added, played)
    if (played?.playerId)
      for (const card of added)
        destinations.set(card, { sender: played.playerId, kind: played.kind, position: poses.get(card)! })
    let draws = 0
    if (played?.playerId && !collected) {
      const id = played.playerId
      const actor = actors.get(id)
      if (actor && added.length && useHand) {
        const inverse = actor.root.quaternion.clone().invert()
        const targets = added.map((card) => {
          const end = poses.get(card)!
          return {
            position: end.clone().sub(actor.root.position).applyQuaternion(inverse),
            rotation: inverse.clone().multiply(printed(end)),
            size,
          }
        })
        const count = before.players.find((p) => p.id === id)?.cards ?? added.length
        const queue = throws.get(id) ?? []
        throws.set(id, queue)
        queuePlay(queue, {
          ids: added,
          targets,
          count: Math.max(count, added.length),
          start,
          duration,
          deadline,
        }, now)
      } else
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
  function render(
    now: number,
    game: GameView,
    looking: boolean,
    proof: number | undefined,
    animated: boolean,
    busyHands?: ReadonlyMap<number, WristPose>,
    viewer?: ReturnType<typeof man>
  ) {
    inFlight = undefined
    advancePlay(now)
    const last = plays.at(-1)
    if (last && now - last.start >= last.duration * 0.438) fan?.thaw()
    if (last && now - last.start >= last.duration * 0.7 && layer.dataset.throwing) delete layer.dataset.throwing
    const shown = proof !== undefined ? game.proof?.card.id : undefined
    // On a slow connection the server's show window can catch up with the
    // tail of the deal. Finish those flights before extracting a single card.
    if (shown && flying.length) clear()
    fan?.frame(now, animated, game.attackerId === self ? shown : undefined)
    drawn = shaded = marked = 0
    if (looking || layoutDirty) targets(game)
    const pending = new Set<CardId>()
    let wrist = animatePlay(now, pending)
    let trumpPosition: Vector3 | undefined
    if (shown && proof !== undefined && game.attackerId === self && fan) {
      const packet = fan.collect([shown], false)
      if (packet) {
        const motion = showTrump(packet.cards[0], packet.tilt, packet.center, proof, true)
        const card = motion.card
        trumpPosition = card.position.applyMatrix4(camera.matrixWorld)
        place([kit.ink(shown), back], trumpPosition, card.rotation.premultiply(camera.quaternion), card.size, false, card.depth)
        wrist = motion.wrist
        wrist.position.applyMatrix4(camera.matrixWorld)
        wrist.rotation.premultiply(camera.quaternion)
      }
    }
    for (const [id, queue] of throws) {
      while (queue.length && now >= queue[0].start + queue[0].duration) queue.shift()
      const move = queue[0]
      if (!move) {
        throws.delete(id)
        continue
      }
      if (queue[1]) for (const card of queue[1].ids) pending.add(card)
      const t = clamp((now - move.start) / move.duration, 0, 1)
      const actor = actors.get(id)!
      const { wrist, sheets, released, placement } = opponentThrow(actor.grip, actor.fan.quaternion, move.count, move.targets, t)
      // A hand carrying a knife stays on its route. The card can
      // still leave the fan at the normal time with the other hand.
      if (now >= move.start && !busyHands?.has(game.players.findIndex(p => p.id === id))) actor.play(wrist)
      if (t < landed)
        sheets.forEach((c, i) => {
          const id = move.ids[i]
          pending.add(id)
          if (released) kit.layout(id, placement)
          c.position.applyQuaternion(actor.root.quaternion).add(actor.root.position)
          if (now >= move.start) track(id, c.position, t / landed)
          place(
            released ? [kit.ink(id), back] : hiddenThrow,
            c.position,
            c.rotation.premultiply(actor.root.quaternion),
            c.size,
            false,
            c.depth
          )
        })
    }
    // Measure the actual set still in the air. Queued opponent moves can
    // be retimed, and a collection may already be waiting for this packet.
    for (const f of flying) {
      if (f.target && !f.owner && now < f.start + f.duration && poses.has(f.target)) pending.add(f.target)
    }
    // Sample the exact touchdown once, even when a slow frame skips the
    // end of the arc or the table has already been cleared for collection.
    for (const [id, target] of destinations) {
      if (pending.has(id)) continue
      track(id, poses.get(id) ?? target.position, 1)
      destinations.delete(id)
    }
    landings?.settle(pending)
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
      const face = u < 0.5 ? f.from : f.to
      const remote = f.remote || (!f.owner && f.from === 'back')
      if (face !== 'back') {
        if (!f.owner) kit.layout(face, step(0, 1, u))
        else if (f.kind === 'take') kit.layout(face, 1 - step(0, 1, u))
      }
      const print = remote ? (face === 'back' ? hiddenFan : [kit.ink(face), back]) : face
      if (now >= f.start && f.target && f.kind === destinations.get(f.target)?.kind) track(f.target, p, t)
      place(print, p, rot, inHand ? size + (inHand.size - size) * blend : size)
    }
    for (const [id, pos] of poses)
      if (!pending.has(id)) {
        kit.layout(id, 1)
        place(id, pos, printed(pos), size, true)
        mark(labels.get(id), pos, printed(pos))
      }
    mark(labels.get('slot'), slot(game.table.length), attack, true)
    for (let i = marked; i < rims.length; i++) rims[i].visible = false
    if (game.trumpCard) {
      kit.layout(game.trumpCard.id, 1)
      place(game.trumpCard.id, trump, turn(piles.trump[2]), pile, true)
    }
    if (game.deckCount > 1 || flying.some((f) => f.kind === 'deal' && now < f.start)) {
      const height = Math.max(0.005, game.deckCount * 0.00087)
      north.y = 0.768 + height / 2
      place('back', north, turn(piles.deck[2]), pile, true, height / (pile * 0.015))
    }
    if (game.discardCount) {
      const height = Math.max(0.003, game.discardCount * 0.00065)
      south.y = 0.764 + height / 2
      place('back', south, turn(piles.discard[2]), pile, true, height / (pile * 0.015))
    }
    for (const player of game.players) {
      const local = player.id === self
      const actor = local ? viewer : actors.get(player.id)
      if (!actor) continue
      const grip = local ? actor.root.localToWorld(actor.grip.clone()) : grips.get(player.id)
      if (!grip) continue
      const move = throws.get(player.id)?.[0]
      const count = move
        ? move.count - move.ids.length
        : heldCount(game, player) - (missing.get(player.id) ?? 0)
      const facing = actor.root.quaternion.clone().multiply(actor.fan.quaternion)
      const presenting = shown && proof !== undefined && player.id === game.attackerId
      if (presenting) {
        const { card, wrist } = opponentTrump(actor.grip, actor.fan.quaternion, count, proof)
        actor.play(wrist)
        trumpPosition = card.position.applyQuaternion(actor.root.quaternion).add(actor.root.position)
        place([kit.ink(shown), back], trumpPosition, card.rotation.premultiply(actor.root.quaternion), card.size, false, card.depth)
      }
      const settle = move ? step(0.45, 0.62, (now - move.start) / move.duration) : 1
      for (let i = presenting ? 1 : 0; i < count; i++) {
        const card = fanSlot(grip, facing, i, count)
        if (move && settle < 1) {
          const old = fanSlot(grip, facing, i + move.ids.length, move.count)
          card.position.lerp(old.position, 1 - settle)
          card.rotation.slerp(old.rotation, 1 - settle)
          card.depth += (old.depth - card.depth) * (1 - settle)
        }
        const held = local && game.hand[i]
        place(held ? [back, kit.ink(held.id)] : hiddenFan, card.position, card.rotation, card.size, false, card.depth)
      }
    }
    if (trumpPosition && proof !== undefined) {
      // Use the rendered card itself as the target, including when its
      // owner sees the first-person hand. Release back to live head poses.
      const focus = step(0, 0.14, Math.min(proof, 1 - proof))
      viewer?.watchCard(trumpPosition, focus)
      for (const [id, actor] of actors) {
        if (id !== game.attackerId) actor.watchCard(trumpPosition, focus)
      }
    }
    for (let i = drawn; i < pool.length; i++) pool[i].visible = false
    for (let i = shaded; i < shadows.length; i++) shadows[i].visible = false
    return wrist
  }
  function dispose() {
    clear()
    for (const sheet of [...sixes, ...remaining]) sheet.removeFromParent()
    fan?.dispose()
    kit.dispose()
    for (const edge of rims) edge.geometry.dispose()
    for (const mat of Object.values(ink)) {
      mat.map?.dispose()
      mat.dispose()
    }
    shadowMat.dispose()
  }
  return {
    group,
    grips,
    actors,
    throws,
    resize,
    update,
    render,
    flight: () => inFlight,
    fan,
    action,
    clear,
    dispose,
    sixes,
    finalHand,
    playing: () => plays.length > 0,
  }
}
