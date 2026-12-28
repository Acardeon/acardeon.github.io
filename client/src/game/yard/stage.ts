import { bendLimb } from './bend.js'
import { Group, InstancedMesh, Mesh, Points, Sprite, PerspectiveCamera, Vector3, WebGLRenderer, type Object3D } from 'three'
import { GESTURE_MS, TEA_IMPACT, TOAST_CLINK_MS, PROOF_MS, type GameView, type ModelId, type YardAction } from '../../../../shared/game.js'
import { railCues } from './railCues.js'
import { sound, preloadTrain, trainSound } from '../../services/audio.js'
import { useLive } from '../../stores/live.js'
import { useSettings, type YardLocation } from '../../stores/settings.js'
import { readPose, readGesture, readTrain, sendGesture } from '../../services/realtime.js'
import { deck3D, type Batch } from './cards.js'
import type { Landings } from '../landings.js'
import { actionFrame, eyeAdvance, gestureLook, seatProps } from './gestures.js'
import { drawFinale, finale } from './finale.js'
import { reactions } from './reactions.js'
import { botGaze, follow, followBot, watchPlay } from './interpolate.js'
import { controls } from './look.js'
import { eyeHeight, forearm, restingRightArm, seatedBody, man, neutral, segment } from './men.js'
import { clamp, rad } from './mesh.js'
import { step } from './throw.js'
import { compartmentSeats, seatPlan } from './seats.js'
import { tabletop } from './hit.js'
import { teaService } from './attendant.js'
import { trainLiquids } from './liquid.js'
import { food } from './food.js'
import { drinks, shakeFactor } from './drinks.js'
import { buildCompartment } from './train.js'
import { buildYard } from './world.js'

export interface StageState {
  landings?: Landings
  results: boolean
  location: YardLocation
  models: ModelId[]
  lobby?: { id: string; chair?: number }[]
  self: string
  game?: GameView
  batch: Batch
  animate: boolean
  connected: boolean
}

function disposeTree(root: Object3D) {
  root.traverse((node) => {
    if (node instanceof Mesh || node instanceof Points || node instanceof Sprite) {
      if (node instanceof InstancedMesh) node.dispose()
      if (!(node instanceof Sprite)) node.geometry.dispose()
      node.material.map?.dispose()
      node.material.dispose()
    }
  })
}
export function stage(canvas: HTMLCanvasElement, state: StageState, failed: () => void) {
  const lite = matchMedia('(pointer:coarse)').matches || innerWidth < 700
  const renderer = new WebGLRenderer({ canvas, antialias: true, alpha: false, powerPreference: 'high-performance' })
  const winter = state.location === 'winter'
  const train = state.location === 'train'
  const compartment = train ? buildCompartment(lite) : null
  const { scene, wind } = compartment ?? buildYard(lite, winter, !!state.lobby)
  const camera = new PerspectiveCamera(60, 1, 0.072, train ? 115 : winter ? 80 : 52)
  const layer = canvas.parentElement!
  const main = canvas.closest('main')!
  const { self, models } = state
  const players = state.game?.players ?? []
  const myIndex = players.findIndex((p) => p.id === self)
  const spectator = myIndex < 0 && !!state.game
  const plan = seatPlan(players, train).map((point, i) => ({
    ...point, height: eyeHeight(models[i]),
  }))
  const origin = plan[myIndex] ?? (train ? { yaw: Math.PI / 2, x: 1.33, z: 0 } : { yaw: 0.72, x: 0.846, z: 0.972 })
  const look = state.game ? controls(canvas) : null
  const cards = state.game ? deck3D(layer, camera, self, origin.yaw, models[myIndex], state.landings) : null
  if (cards) scene.add(cards.group)
  const props = plan.map((point) => {
    const seat = seatProps(point, lite)
    scene.add(seat.root)
    return seat
  })
  const bar = compartment ? drinks(scene, lite, props) : null
  const meal = compartment && state.game ? food(scene, lite, props) : null
  const trainAudio = train && state.game ? railCues(trainSound) : null
  if (train) preloadTrain()
  const service = compartment && state.game ? teaService(scene, compartment.openDoor, lite, props) : null
  const visit = layer.querySelector<HTMLButtonElement>('.yard-visit')
  let watching = false, focusVisit = 0, lastClink = 0
  function placeActor(actor: ReturnType<typeof man>, point: { x: number; z: number; yaw: number }) {
    actor.root.position.set(point.x, 0, point.z)
    actor.root.rotation.y = point.yaw + Math.PI
  }
  function seatedActor(i: number) {
    const actor = man(models[i], lite, plan[i].restDepth)
    placeActor(actor, plan[i])
    scene.add(actor.root)
    return actor
  }
  const attention = players.some(p => p.bot) ? watchPlay() : undefined
  const faces = plan.map(p => new Vector3(p.x, p.height, p.z))
  const attendantFace = new Vector3()
  const actors = players.map((player, i) => {
    if (i === myIndex) return null
    const actor = seatedActor(i)
    const label = layer.querySelector<HTMLElement>('[data-seat-id="' + player.id + '"]')!
    const grip = actor.grip.clone().applyQuaternion(actor.root.quaternion).add(actor.root.position)
    cards?.grips.set(player.id, grip)
    cards?.actors.set(player.id, actor)
    const tracker = player.bot ? followBot() : follow()
    return { actor, grip, tracker, label, id: player.id, expression: reactions(player.id, i) }
  })
  // Only the player's own view drives the forearm and fan. A cinematic
  // camera can then leave the bench without taking these objects along.
  const hands = new Group()
  hands.rotation.order = 'YXZ'
  scene.add(camera, hands)
  if (cards?.fan) hands.add(cards.fan.root)
  const left = myIndex < 0 ? null : forearm(models[myIndex], 1, lite)
  const distance = Math.hypot(origin.x, origin.z)
  const right = myIndex < 0 ? null : restingRightArm(models[myIndex], lite, distance, plan[myIndex].restDepth)
  const body = myIndex < 0 ? null : seatedBody(models[myIndex], lite, distance, plan[myIndex].restDepth)
  if (body) {
    body.root.rotation.y = origin.yaw
    scene.add(body.root)
  }
  let ending: ReturnType<typeof finale> | undefined
  let replacement: ReturnType<typeof man> | undefined
  if (left) hands.add(left)
  if (right) {
    right.root.rotation.y = origin.yaw
    scene.add(right.root)
  }
  // Move the existing figures without reloading the courtyard or recreating
  // its WebGL context on every seat change, arrival or skin selection.
  type Point = ReturnType<typeof seatPlan>[number]
  type Preview = { actor: ReturnType<typeof man>; point: Point; move?: { from: Point; start: number } }
  const preview = new Map<string, Preview>()
  function updateLobby(next: StageState) {
    if (!next.lobby) return
    const places = seatPlan(next.lobby, train)
    for (const [id, { actor }] of preview) {
      const index = next.lobby.findIndex((p) => p.id === id)
      if (actor.root.name === next.models[index]) continue
      scene.remove(actor.root)
      disposeTree(actor.root)
      preview.delete(id)
    }
    const start = performance.now()
    for (const [i, point] of places.entries()) {
      const id = next.lobby[i].id
      const entry = preview.get(id)
      if (!entry) {
        const actor = man(next.models[i], lite)
        actor.pose(neutral, neutral, 0, 0, 0, true)
        placeActor(actor, point)
        scene.add(actor.root)
        preview.set(id, { actor, point })
      } else if (entry.point.x !== point.x || entry.point.z !== point.z) {
        entry.move = { from: entry.point, start }
        entry.point = point
      }
    }
  }
  function changeBenches(now: number) {
    for (const item of preview.values()) {
      if (!item.move) continue
      const { actor, point, move } = item
      const t = state.animate ? clamp((now - move.start) / 480, 0, 1) : 1
      // Fold the model towards the bench and open it on the new side.
      // Moving it across the felt would clip the table and other players.
      const scale = Math.cos(Math.PI * t) ** 2
      placeActor(actor, t < 0.5 ? move.from : point)
      actor.root.scale.setScalar(scale)
      actor.root.position.y = 0.7 * (1 - scale)
      if (t >= 1) delete item.move
    }
  }
  if (train && !state.game) {
    for (const point of compartmentSeats()) {
      const seat = seatProps(point, lite)
      seat.pose(undefined, actionFrame(undefined, 0, false), 0, false)
      scene.add(seat.root)
    }
  }
  if (!state.game && !state.lobby && !train) {
    // Keep the low home-page camera clear of the near bench.
    for (const [i, id] of models.slice(0, 2).entries()) {
      const actor = man(id, lite)
      actor.root.position.set(i === 0 ? 0 : -0.9, 0, i === 0 ? -0.9 : 0)
      actor.root.rotation.y = i === 0 ? 0 : Math.PI / 2
      actor.pose(neutral, neutral, 0, 0, 0, true)
      scene.add(actor.root)
    }
  }
  let raf = 0,
    last = 0,
    dirty = true,
    disposed = false,
    prevLook = ''
  let width = 1,
    height = 1
  function resize() {
    const rect = canvas.getBoundingClientRect()
    width = rect.width || 1
    height = rect.height || 1
    camera.aspect = width / height
    camera.fov = state.game
      ? width / height < 0.92
        ? 72
        : winter
          ? 69
          : 65
      : state.lobby
        ? Math.max(winter ? 43 : 46, (2 * Math.atan(1.46 / (3.15 * camera.aspect))) / rad)
        : winter
          ? clamp(84 / camera.aspect, 31, 61)
          : clamp(87 / camera.aspect, 27, 48)
    if (train) camera.fov = state.game ? (spectator ? 80 : 72) : state.lobby
      ? Math.max(61, 2 * Math.atan(1.37 / (1.22 * camera.aspect)) / rad)
      : clamp(93 / camera.aspect, 35, 72)
    camera.updateProjectionMatrix()
    renderer.setPixelRatio(
      Math.min(lite ? 1.45 : 1.75, devicePixelRatio, Math.sqrt((lite ? 1200000 : 3800000) / (width * height)))
    )
    renderer.setSize(width, height, false)
    cards?.resize(rect)
    right?.rest(camera.aspect)
    dirty = true
  }
  if (state.game)
    tabletop.set(layer, (x, y) => {
      const rect = canvas.getBoundingClientRect()
      const ray = new Vector3((2 * (x - rect.x)) / width - 1, 1 - (2 * (y - rect.y)) / height, 0.5)
        .unproject(camera)
        .sub(camera.position)
      if (ray.y >= 0) return false
      const hit = ray.multiplyScalar((0.76 - camera.position.y) / ray.y).add(camera.position)
      return train ? Math.abs(hit.x) < 1.08 && Math.abs(hit.z) < .67 : Math.max(Math.abs(hit.x), Math.abs(hit.z)) < 0.645
    })
  let breath = 0, sway = 0
  let local = actionFrame(undefined, 0, false)
  function viewpoint(now: number) {
    if (!look) {
      const t = state.animate ? Math.sin(now * 0.00032) * 0.12 : 0
      if (train) {
        camera.position.set(state.lobby ? 1.48 : 1.25, state.lobby ? 1.63 : 1.39, t * .45)
        camera.lookAt(-.52,state.lobby ? 1.074 : 1.203,0)
      } else if (state.lobby) {
        camera.position.set(t * 0.4, 3.22, 2.45)
        camera.lookAt(0, winter ? 0.77 : 0.65, 0)
      } else if (winter) {
        const wide = clamp((camera.aspect - 1.6) / 1.2, 0, 1)
        camera.position.set(1.075 + t, 1.46, 3.54 + wide * 0.7)
        camera.lookAt(1.075, 1.34 - 0.18 * wide, -6)
      } else {
        camera.position.set(1.62 + t, 0.93, 2.57 - t * 0.5)
        camera.lookAt(0, 0.716, 0)
      }
    } else {
      const { yaw, pitch } = look.facing
      const { lean, sip, toss } = local
      const down = spectator ? 0 : clamp((-pitch - 42) / 23, 0, 1)
      const rightShift = 0.148 * lean,
        forward = spectator ? 0 : eyeAdvance(pitch, local)
      camera.position.set(
        origin.x - forward * Math.sin(origin.yaw) + rightShift * Math.cos(origin.yaw),
        spectator ? 1.54 : 1.19 + breath - 0.151 * lean,
        origin.z - forward * Math.cos(origin.yaw) - rightShift * Math.sin(origin.yaw)
      )
      camera.rotation.set(
        (pitch - (spectator ? 9 : 8.5 + down * 14 - (winter ? 1.8 * (1 - down) : 0))) * rad -
          0.555 * lean * (1 - down) +
          0.35 * sip +
          0.091 * local.smokeLift +
          0.181 * toss - 0.16 * local.anger - 0.052 * local.jolt,
        origin.yaw - yaw * rad - 1.03 * lean - 0.7 * toss - 0.12 * local.anger,
        -0.16 * lean + 0.055 * toss,
        'YXZ'
      )
    }
    const standing = bar?.wrists.get(myIndex)?.stand ?? local.shot?.rise
    if (standing && bar && !spectator) {
      const amount = standing
      const facing = camera.quaternion.clone()
      camera.position.y += .192 * amount
      camera.position.z -= Math.sign(origin.z) * .172 * amount
      // Watch the neck and the receiving glass. The base sweeps through a
      // much wider arc as the bottle tips, which used to whip the camera.
      const focus = bar.bottle.localToWorld(new Vector3(0, .212, 0))
      focus.lerp(props[myIndex].root.localToWorld(props[myIndex].shot!.home.clone()), .35)
      camera.lookAt(focus)
      camera.quaternion.slerp(facing,1 - .86 * amount)
    }
    const helping = meal?.wrists.get(myIndex)
    const plate = meal?.focus.get(myIndex)
    if (helping && plate && !spectator) {
      const stand = helping.stand ?? 0
      const facing = camera.quaternion.clone()
      camera.position.y += .186 * stand
      camera.position.z -= Math.sign(origin.z) * .142 * stand
      camera.lookAt(plate)
      camera.quaternion.slerp(facing, 1 - .68 * helping.reach)
    }
    if (local.shot?.toastRise) {
      const { toastRise, contact } = local.shot
      const facing = camera.quaternion.clone()
      camera.position.y += 0.281 * toastRise - 0.1 * contact
      camera.position.x -= 0.298 * contact * Math.sin(origin.yaw)
      camera.position.z -= 0.298 * contact * Math.cos(origin.yaw)
      camera.lookAt(props[myIndex].shot!.contact)
      camera.quaternion.slerp(facing, 1 - contact)
    }
    if (focusVisit && service) {
      const facing = camera.quaternion.clone()
      if (spectator) camera.position.x -= 1.52 * focusVisit
      const target = service.root.position.clone()
      target.y = 1.235
      target.x = Math.min(1.81,target.x)
      target.z *= .65
      camera.lookAt(target)
      camera.quaternion.slerp(facing, 1 - focusVisit)
    }
    if (train && sway) {
      camera.position.x += .009 * sway
      camera.rotateZ(.009 * sway)
    }
    camera.updateMatrixWorld()
    hands.position.copy(camera.position)
    hands.quaternion.copy(camera.quaternion)
    hands.updateMatrixWorld()
  }
  function update(next: StageState) {
    const resume =
      (next.connected && !state.connected) || (state.game?.phase === 'PAUSED' && next.game?.phase !== 'PAUSED')
    state = next
    if (next.lobby) updateLobby(next)
    if (resume) look?.sync()
    if (next.game && cards) {
      const active = next.animate && next.connected && next.game.phase !== 'PAUSED' && !document.hidden
      const now = performance.now()
      cards.update(next.game, next.batch, active, now, Date.now() + useLive.getState().clockOffset)
      attention?.update(next.batch, now, active && !resume)
      for (const seat of actors) seat?.expression.update(next.game,next.batch,now,active && !resume)
      const result = next.game.result
      if (!ending && next.game.phase === 'FINISHED' && result) {
        look?.release()
        const speed = useSettings.getState().animationSpeed
        const cast = () => actors.map((a, i) => a?.actor ?? (replacement ??= seatedActor(i)))
        if (result.reason === 'draw') {
          ending = drawFinale(camera, cast(), myIndex, now, speed, winter, train)
        } else if (result.reason === 'fool' && result.foolId) {
          const i = players.findIndex((p) => p.id === result.foolId)
          if (i >= 0) {
            const audience = cards.sixes.length ? { actors: cast(), viewer: myIndex, winter, train } : undefined
            const fool = audience?.actors[i] ?? actors[i]?.actor ?? (replacement ??= seatedActor(i))
            ending = finale(camera, fool, i === myIndex, now, speed, cards.sixes, audience, cards.finalHand(next.game, i))
          }
        }
      }
    }
    dirty = true
  }
  const toolbar = main.querySelector('.game-toolbar')
  function projectName(label: HTMLElement, root: Object3D, lift = 0) {
    const v = new Vector3(0, 1.464 + lift * 0.297, 0).applyQuaternion(root.quaternion).add(root.position).project(camera)
    const x = ((v.x + 1) * width) / 2,
      y = ((1 - v.y) * height) / 2
    const margin = Math.min(width / 2, label.offsetWidth / 2 + 7)
    const hidden = v.z > 1 || x < -margin || x > width + margin || y < -height * 0.52 || y > height
    label.style.visibility = hidden ? 'hidden' : ''
    if (!hidden) {
      const top = clamp(y, toolbar ? (width < 700 ? 93 : 70) : 24, height - 36)
      const guide = layer.querySelector<HTMLElement>('.yard-key-guide')
      const inset = guide && top < guide.offsetTop + guide.offsetHeight + 20 ? guide.offsetWidth + 18 : 0
      label.style.left = clamp(x, margin, Math.max(margin, width - margin - inset)) + 'px'
      label.style.top = top + 'px'
    }
  }
  function cardReach(id: string, now: number) {
    const info = cards?.action.get(id)
    if (!info || cards?.throws.has(id)) return { reach: 0, sweep: 0 }
    const u = ((now - info.time) * useSettings.getState().animationSpeed) / 449
    const reach = u >= 1 ? 0 : step(0,0.42,u) - step(0.45,1,u)
    return {
      reach: info.kind === 'taking' ? reach * 0.55 : reach,
      sweep: info.kind === 'discard' ? -0.23 : info.kind === 'throw' ? -0.115 : 0.082,
    }
  }
  // Cross the impact on the room clock, once per cup. A late viewer
  // should see an empty cup without hearing a blow from the past.
  const struck = new Map<string, number>()
  function cupSound(id: string, f: ReturnType<typeof actionFrame>, started?: number) {
    if (!f.slam || f.t < TEA_IMPACT || started === undefined || struck.get(id) === started) return
    struck.set(id, started)
    if ((f.t - TEA_IMPACT) * GESTURE_MS.beer < 220) sound('cup', !!useLive.getState().room?.settings.sound)
  }
  function activeGame(game: StageState['game']): game is NonNullable<StageState['game']> {
    return !!game && state.connected && state.animate && game.phase !== 'FINISHED' && game.phase !== 'PAUSED'
  }
  function frame(now: number) {
    if (disposed || document.hidden) return
    raf = requestAnimationFrame(frame)
    const dt = clamp(now - last, 1, 100)
    if (!state.game && !dirty && (!state.animate || now - last < 50)) return
    last = now
    const game = state.game
    if (state.lobby) {
      changeBenches(now)
      for (const {actor} of preview.values()) actor.pose(neutral,neutral,0,state.animate ? now/1000 : 0,0,true)
    }
    const t = state.animate ? now / 1000 : 0
    if (state.animate && (!lite || winter || train)) wind(t)
    if (train) trainLiquids(t, state.animate)
    const roomTime = Date.now() + useLive.getState().clockOffset
    const personal = readGesture(self)
    const seated = !!game && !spectator && state.animate && state.connected && game.phase !== 'PAUSED' && !ending
    const factor = train && seated ? shakeFactor(personal, roomTime) : 1
    sway = seated && train ? (.72 * Math.sin(t*1.78) + .28 * Math.sin(t*3.09+.5)) * factor : 0
    breath = seated ? 0.0045 * Math.sin(t*1.34+.16*Math.sin(.53*t)) + .00093*Math.sin(2.68*t-.9) : 0
    if (train && seated) breath += (.0038*Math.sin(t*2.82)+.0014*Math.sin(t*7.64)) * factor
    const enabled = activeGame(game)
    const until = (game?.proof?.until ?? 0) - roomTime
    const proof = enabled && game.phase === 'DEALING' && until > 0 && until <= PROOF_MS ? 1 - until / PROOF_MS : undefined
    const sight = enabled && attention ? attention.frame(now, cards?.flight()) : undefined
    if (bar) {
      const trainState = readTrain()
      const clink = bar.frame(players, readGesture, roomTime, enabled, trainState?.bottle)
      meal?.frame(players, readGesture, roomTime, enabled, trainState, myIndex, camera, i =>
        actors[i]?.actor.head.getObjectByName('Lips')?.getWorldPosition(new Vector3()))
      if (clink && clink !== lastClink && roomTime >= clink + TOAST_CLINK_MS * .49) {
        if (roomTime - clink < TOAST_CLINK_MS * .73) sound('clink', !!useLive.getState().room?.settings.sound)
        lastClink = clink
      }
      trainAudio?.(roomTime, enabled, trainState?.service, players, readGesture)
      const serving = service?.frame(enabled ? trainState?.service : undefined, players, roomTime)
      if (sight && service && serving && trainState?.service) {
        sight.attendant = {
          face: service.head.getWorldPosition(attendantFace),
          elapsed: roomTime - trainState.service.started,
          serving,
        }
      }
      if (!serving) watching = false
      if (visit) {
        if (visit.hidden !== (!serving || spectator)) visit.hidden = !serving || spectator
        if (visit.getAttribute('aria-pressed') !== String(watching)) visit.setAttribute('aria-pressed',String(watching))
      }
      const delta = dt / 420
      focusVisit = enabled ? clamp(focusVisit + (serving && (spectator || watching) ? delta : -delta),0,1) : 0
      if (canvas.dataset.shake !== String(factor)) canvas.dataset.shake = String(factor)
      if (canvas.dataset.serving !== (serving ?? '')) canvas.dataset.serving = serving ?? ''
    }
    local = actionFrame(personal, roomTime, seated && enabled, train)
    cupSound(self, local, personal?.started)
    if (!ending) viewpoint(now)
    if (game && look && cards) {
      // Frame the opener from across the table, including for a neighbour
      // sitting on the same bench. Free look resumes at the original angles.
      const opener = proof !== undefined ? cards.actors.get(game.attackerId) : undefined
      const shot = proof === undefined ? '' : opener ? 'remote' : 'self'
      if (layer.dataset.proof !== shot) layer.dataset.proof = shot
      const progress = proof === undefined ? 0 : Math.min(proof, 1 - proof)
      const focus = step(0, 0.14, progress)
      if (opener && proof !== undefined) {
        const root = opener.root
        // First turn from the viewer's seat with the rest of the table.
        // Move in only as the card clears the hand, then retrace the shot.
        const facing = camera.quaternion.clone()
        const approach = step(0.13, 0.37, progress)
        const push = Math.sin(proof * Math.PI) ** 2
        const close = new Vector3(-0.075, 1.126, 1.19 - 0.097 * push).applyQuaternion(root.quaternion).add(root.position)
        camera.position.lerp(close, approach)
        camera.position.y += 0.085 * Math.sin(approach * Math.PI)
        const aim = new Vector3(-0.045 * approach, 0.985 + 0.043 * approach, 0.32 - 0.17 * approach)
        camera.lookAt(aim.applyQuaternion(root.quaternion).add(root.position))
        camera.quaternion.slerp(facing, 1 - focus)
        camera.updateMatrixWorld()
      }
      const { yaw, pitch, roll } = look.facing
      const angle = yaw + ',' + pitch + ',' + roll
      const view = angle + (local.kind ?? '') + shot + focusVisit
      const changed = prevLook !== view || dirty || !!local.kind || !!meal?.wrists.size || !!focusVisit || factor > 1
      prevLook = view
      if (canvas.dataset.gesture !== (local.kind ?? '')) canvas.dataset.gesture = local.kind ?? ''
      if (changed) {
        canvas.dataset.angles = angle
        if (!shot && (Math.abs(yaw) > 43 || pitch > 10)) main.dataset.away = 'true'
        else delete main.dataset.away
      }
      if (state.connected && !spectator && game.phase !== 'PAUSED' && game.phase !== 'FINISHED') look.transmit(now)
      if (sight) {
        // Snapshot all the faces before changing any pose. For the local
        // seat the eye height stays at the bench even during camera cuts.
        for (const [i, a] of actors.entries()) a?.actor.head.getWorldPosition(faces[i])
        sight.faces = faces
      }
      for (const [i, a] of actors.entries())
        if (a) {
          const { actor, id, grip, label } = a
          const bot = players[i].bot && sight ? botGaze(game, i, plan, roomTime, sight) : undefined
          const remote = players[i].bot ? bot : readPose(id)
          if (label.dataset.attention !== bot?.attention) {
            if (bot) label.dataset.attention = bot.attention
            else delete label.dataset.attention
          }
          const { head, gaze, shoulder } = a.tracker(remote, now, dt, !state.animate)
          const { reach, sweep } = cardReach(id, now)
          const event = readGesture(id)
          const move = cards.throws.get(id)?.[0]
          const tossing = move && now >= move.start && now < move.start + move.duration
          const f = actionFrame(event, roomTime, enabled && (!tossing || !!event?.vodka || !!event?.food), train)
          const help = bar?.wrists.get(i) ?? service?.wrists.get(i)
          const servingFood = meal?.wrists.get(i)
          const hold = servingFood ?? (!f.kind || f.shot ? help : undefined)
          cupSound(id, f, event?.started)
          const tilt = gestureLook(head, f)
          const present = actor === opener ? focus : 0
          actor.react(a.expression.frame(now,enabled,f,present))
          actor.pose(
            present ? {
              yaw: tilt.yaw * (1 - present),
              pitch: tilt.pitch * (1 - present) - 9 * present,
              roll: tilt.roll * (1 - present),
            } : tilt,
            gaze,
            shoulder * (1 - focus) * (f.kind === 'tea' ? 1-f.drink : 1),
            t,
            hold || f.kind ? 0 : reach,
            game.players[i].out && !cards.throws.has(id),
            sweep,
            f.lean,
            f.show,
            f.smokeLift,
            f.drink + 0.94 * f.bite + 0.23 * f.chew,
            f.anger,
            hold?.stand ?? f.shot?.rise ?? 0,
            hold?.position,
            f.shot,
            servingFood ? servingFood.reach * Math.min(1, (servingFood.stand ?? 0) * 2) : hold?.reach
          )
          const wrist = props[i].pose(event, f, roomTime / 1000, enabled, actor.head, remote ? head : undefined)
          if (servingFood) actor.play(servingFood)
          else if (!tossing && (wrist || hold)) actor.play((wrist ?? hold)!)
          if (label.dataset.gesture !== (f.kind ?? '')) label.dataset.gesture = f.kind ?? ''
          grip.copy(actor.grip).applyQuaternion(actor.root.quaternion).add(actor.root.position)
          if (changed || f.shot) projectName(label, actor.root, f.shot?.toastRise)
          if (remote && label.dataset.pose !== String(remote.seq)) {
            label.dataset.pose = String(remote.seq)
            label.dataset.angles = [remote.yaw, remote.pitch, remote.roll].join(',')
          }
        }
      const closing = !!ending && ending.frame(now, state.results || !state.animate) > 0.1
      // The full model stays hidden until the camera is clear of its head.
      // Hand over both arms in the exact frame that this model takes over.
      // A close-up of a different player has no replacement at our seat.
      hands.visible = !replacement?.root.visible
      if (body) body.root.visible = hands.visible
      if (right) right.root.visible = hands.visible
      cards.group.visible = !closing
      if (!closing) {
        cards.fan?.shift(Math.max(local.show, focusVisit * 2.45))
        const motion = cards.render(now, game, changed || seated, proof, seated || (spectator && state.animate), meal?.wrists)
        const servingFood = meal?.wrists.get(myIndex)
        const help = servingFood ?? bar?.wrists.get(myIndex) ?? service?.wrists.get(myIndex)
        const stance = help?.stand ?
          { toastRise: 0, contact: 0, lift: 0, ...local.shot, stand: help.stand } : local.shot
        if (right) {
          const seat = props[myIndex]
          const pose = seat.pose(personal, local, roomTime / 1000, enabled, undefined, look.facing, camera)
          right.pose(servingFood ? seat.world(servingFood) : motion ?? seat.world(pose ?? help), local.lean, stance)
        }
        let elbow: Vector3 | undefined
        if (left && body && cards.fan) {
          const { grip, wrist } = cards.fan
          left.visible = grip.visible
          if (left.visible) {
            // Solve at the shoulder in seat space, then draw both sleeves
            // up to that same elbow even when the camera rolls or leans.
            const target = body.root.worldToLocal(hands.localToWorld(wrist.clone()))
            const palm = body.root.worldToLocal(hands.localToWorld(grip.position.clone())).sub(target)
            const arm = body.fanArm(target, palm, local.lean, stance, right?.reachOffset)
            elbow = arm.elbow
            const cuff = hands.worldToLocal(body.root.localToWorld(arm.cuff))
            segment(left, hands.worldToLocal(body.root.localToWorld(elbow.clone())), cuff)
            left.scale.x = left.scale.z = grip.scale.x * 6.8
          }
        }
        if (body && right) {
          body.pose(0.65 * breath, elbow, right.elbow, local.lean, stance, right.reachOffset)
          bendLimb(body.rightUpper, right.sleeve)
          right.fitSleeve(right.sleeve)
          if (left?.visible && elbow) {
            bendLimb(body.leftUpper, left)
            cards.fan?.fitSleeve(left)
          }
        }
      }
    }
    renderer.render(scene, camera)
    const overlay = hands.visible && !ending && !layer.dataset.proof && cards?.fan?.overlay
    if (overlay) {
      // Discard only the world's depth. Each card still occludes the ones behind it.
      renderer.autoClear = false
      renderer.clearDepth()
      overlay.visible = true
      renderer.render(overlay, camera)
      overlay.visible = false
      renderer.autoClear = true
    }
    dirty = false
  }
  function visibility() {
    cancelAnimationFrame(raf)
    cards?.clear()
    attention?.clear()
    if (!document.hidden) {
      resize()
      update({ ...state, batch: null })
      look?.sync()
      raf = requestAnimationFrame(frame)
    }
  }
  function lost(e: Event) {
    e.preventDefault()
    failed()
  }
  resize()
  viewpoint(performance.now())
  update(state)
  frame(performance.now())
  canvas.dataset.ready = 'true'
  const observer = new ResizeObserver(() => {
    const rect = canvas.getBoundingClientRect()
    if (rect.width === width && rect.height === height) return
    resize()
    if (state.game && cards) {
      cards.clear()
      cards.update(state.game, null, false, 0)
    }
  })
  observer.observe(canvas)
  canvas.addEventListener('webglcontextlost', lost)
  // A slow GPU can leave the gap between frames longer than a cue's
  // lifetime. Use the same monotonic cue cursor between rendered frames.
  const audioTimer = trainAudio && window.setInterval(() => {
    const now = Date.now() + useLive.getState().clockOffset
    trainAudio(now, !document.hidden && activeGame(state.game), readTrain()?.service, players, readGesture)
  }, 50)
  document.addEventListener('visibilitychange', visibility)
  return {
    update,
    release: () => look?.release(),
    center: () => { watching = false; look?.center() },
    watchTea: () => { watching = !watching; look?.release() },
    perform(kind: YardAction) {
      if (!look || !state.game || spectator || !state.connected || ending) return
      if (!state.animate)
        return useLive.getState().report('Чтобы увидеть жесты, включите «Анимации» в настройках игры.')
      if (local.kind || meal?.wrists.has(myIndex) || cards?.playing()) return useLive.getState().report('Правая рука пока занята.')
      const { yaw, pitch } = look.facing
      sendGesture({ gameId: state.game.id, kind, yaw, pitch })
    },
    dispose() {
      disposed = true
      if (audioTimer !== null) window.clearInterval(audioTimer)
      observer.disconnect()
      tabletop.delete(layer)
      cancelAnimationFrame(raf)
      document.removeEventListener('visibilitychange', visibility)
      canvas.removeEventListener('webglcontextlost', lost)
      look?.dispose()
      if (cards) {
        scene.remove(cards.group)
        cards.dispose()
      }
      disposeTree(scene)
      renderer.resetState()
      renderer.dispose()
      delete canvas.dataset.ready
    },
  }
}
