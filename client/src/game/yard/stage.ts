import { Mesh, PerspectiveCamera, Vector3, WebGLRenderer, type Object3D } from 'three'
import { PROOF_MS, type GameView, type ModelId } from '../../../../shared/game.js'
import { useLive } from '../../stores/live.js'
import { useSettings } from '../../stores/settings.js'
import { readPose } from '../../services/realtime.js'
import { deck3D, type Batch } from './cards.js'
import { finale } from './finale.js'
import { follow } from './interpolate.js'
import { controls } from './look.js'
import { forearm, restingRightArm, seatedBody, man, neutral, segment } from './men.js'
import { clamp, rad } from './mesh.js'
import { seats } from './seats.js'
import { tabletop } from './hit.js'
import { buildYard } from './world.js'

export interface StageState {
  models: ModelId[]
  self: string
  game?: GameView
  batch: Batch
  animate: boolean
  connected: boolean
}

function disposeTree(root: Object3D) {
  root.traverse((node) => {
    if (node instanceof Mesh) {
      node.geometry.dispose()
      node.material.map?.dispose()
      node.material.dispose()
    }
  })
}
export function stage(canvas: HTMLCanvasElement, state: StageState, failed: () => void) {
  const lite = matchMedia('(pointer:coarse)').matches || innerWidth < 700
  const renderer = new WebGLRenderer({ canvas, antialias: !lite, alpha: false, powerPreference: 'high-performance' })
  const { scene, wind } = buildYard(lite)
  const camera = new PerspectiveCamera(60, 1, 0.025, 65)
  const layer = canvas.parentElement!
  const main = canvas.closest('main')!
  const { self, models } = state
  const players = state.game?.players ?? []
  const myIndex = players.findIndex((p) => p.id === self)
  const spectator = myIndex < 0 && !!state.game
  const plan = seats(players.length)
  const origin = plan[myIndex] ?? { yaw: 0.72, x: 0.846, z: 0.972 }
  const look = state.game ? controls(canvas) : null
  const cards = state.game ? deck3D(layer, camera, self, origin.yaw, models[myIndex]) : null
  if (cards) scene.add(cards.group)
  const actors = players.map((player, i) => {
    const point = plan[i]
    if (i === myIndex) return null
    const actor = man(models[i], lite)
    actor.root.position.set(point.x, 0, point.z)
    actor.root.rotation.y = point.yaw + Math.PI
    scene.add(actor.root)
    const label = layer.querySelector<HTMLElement>('[data-seat-id="' + player.id + '"]')!
    const grip = actor.grip.clone().applyQuaternion(actor.root.quaternion).add(actor.root.position)
    cards?.grips.set(player.id, grip)
    cards?.orientations.set(player.id, actor.root.quaternion.clone().multiply(actor.fan.quaternion))
    const tracker = follow()
    return { actor, grip, tracker, label, id: player.id }
  })
  scene.add(camera)
  const left = myIndex < 0 ? null : forearm(models[myIndex], 1, lite)
  const right = myIndex < 0 ? null : restingRightArm(models[myIndex], lite)
  const body = myIndex < 0 ? null : seatedBody(models[myIndex], lite, Math.hypot(origin.x, origin.z))
  if (body) {
    body.root.rotation.y = origin.yaw
    scene.add(body.root)
  }
  let ending: ReturnType<typeof finale> | undefined
  if (left) camera.add(left)
  if (right) {
    right.root.rotation.y = origin.yaw
    scene.add(right.root)
  }
  if (!state.game) {
    // No player sits between the low lobby camera and the single support.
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
    prevLook = '',
    proof = false
  let width = 1,
    height = 1
  function resize() {
    const rect = canvas.getBoundingClientRect()
    width = rect.width || 1
    height = rect.height || 1
    camera.aspect = width / height
    camera.fov = state.game ? (width / height < 0.92 ? 72 : 65) : clamp(87 / camera.aspect, 27, 48)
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
      return Math.max(Math.abs(hit.x), Math.abs(hit.z)) < 0.645
    })
  let breath = 0
  function viewpoint(now: number) {
    if (!look) {
      const t = state.animate ? Math.sin(now * 0.00032) * 0.12 : 0
      camera.position.set(1.62 + t, 0.93, 2.57 - t * 0.5)
      camera.lookAt(0, 0.716, 0)
    } else {
      const { yaw, pitch, roll } = look.facing
      const down = spectator ? 0 : clamp((-pitch - 42) / 23, 0, 1)
      camera.position.set(
        origin.x - 0.086 * down * Math.sin(origin.yaw),
        spectator ? 1.54 : 1.19 + breath,
        origin.z - 0.086 * down * Math.cos(origin.yaw)
      )
      camera.rotation.set(
        (pitch - (spectator ? 9 : 8.5 + down * 14)) * rad,
        origin.yaw - yaw * rad,
        useSettings.getState().horizon ? (roll * rad * 3) / 14 : 0,
        'YXZ'
      )
    }
    camera.updateMatrixWorld()
  }
  function update(next: StageState) {
    const resume =
      (next.connected && !state.connected) || (state.game?.phase === 'PAUSED' && next.game?.phase !== 'PAUSED')
    state = next
    if (resume) look?.sync()
    if (next.game && cards) {
      const active = next.animate && next.connected && next.game.phase !== 'PAUSED' && !document.hidden
      const now = performance.now()
      cards.update(next.game, next.batch, active, now)
      const result = next.game.result
      if (
        !ending &&
        active &&
        next.game.phase === 'FINISHED' &&
        result?.reason === 'fool' &&
        result.foolId &&
        next.batch?.cues.some((c) => c.kind === 'finish')
      ) {
        const i = players.findIndex((p) => p.id === result.foolId)
        if (i < 0) return
        const actor = actors[i]?.actor ?? man(models[i], lite)
        if (i === myIndex) {
          actor.root.position.set(origin.x, 0, origin.z)
          actor.root.rotation.y = origin.yaw + Math.PI
          scene.add(actor.root)
        }
        look?.release()
        ending = finale(camera, actor, i === myIndex, now, useSettings.getState().animationSpeed)
      }
    }
    dirty = true
  }
  function projectName(label: HTMLElement, root: Object3D) {
    const v = new Vector3(0, 1.464, 0).applyQuaternion(root.quaternion).add(root.position).project(camera)
    const x = ((v.x + 1) * width) / 2,
      y = ((1 - v.y) * height) / 2
    const margin = Math.min(width / 2, label.offsetWidth / 2 + 7)
    const hidden = v.z > 1 || x < -margin || x > width + margin || y < -height * 0.52 || y > height
    label.style.visibility = hidden ? 'hidden' : ''
    if (!hidden) {
      label.style.left = clamp(x, margin, width - margin) + 'px'
      label.style.top = clamp(y, width < 630 || height < 540 ? 24 : 70, height - 36) + 'px'
    }
  }
  function gesture(id: string, now: number) {
    const info = cards?.action.get(id)
    if (!info) return { reach: 0, sweep: 0 }
    const u = ((now - info.time) * useSettings.getState().animationSpeed) / 449
    const reach = u >= 1 ? 0 : Math.sin(Math.PI * clamp(u, 0, 1))
    return {
      reach: info.kind === 'taking' ? reach * 0.55 : reach,
      sweep: info.kind === 'discard' ? -0.23 : info.kind === 'throw' ? -0.115 : 0.082,
    }
  }
  function frame(now: number) {
    if (disposed || document.hidden) return
    raf = requestAnimationFrame(frame)
    const dt = clamp(now - last, 1, 100)
    if (!state.game && !dirty && (!state.animate || now - last < 50)) return
    last = now
    const game = state.game
    const t = state.animate ? now / 1000 : 0
    if (state.animate && !lite) wind(t)
    const seated = !!game && !spectator && state.animate && state.connected && game.phase !== 'PAUSED' && !ending
    breath = seated ? 0.003 * Math.sin(now * 0.00134) : 0
    if (!ending) viewpoint(now)
    if (game && look && cards) {
      const { yaw, pitch, roll } = look.facing
      const angle = yaw + ',' + pitch + ',' + roll
      const changed = prevLook !== angle || dirty
      prevLook = angle
      if (changed) {
        canvas.dataset.angles = angle
        if (Math.abs(yaw) > 43 || pitch > 10) main.dataset.away = 'true'
        else delete main.dataset.away
      }
      if (state.connected && !spectator && game.phase !== 'PAUSED' && game.phase !== 'FINISHED') look.transmit(now)
      for (const [i, a] of actors.entries())
        if (a) {
          const { actor, id, grip, label } = a
          const remote = readPose(id)
          const { head, gaze, shoulder } = a.tracker(remote, now, dt, !state.animate)
          const { reach, sweep } = gesture(id, now)
          actor.pose(head, gaze, shoulder, t, reach, game.players[i].out, sweep)
          grip.copy(actor.grip).applyQuaternion(actor.root.quaternion).add(actor.root.position)
          if (changed) projectName(label, actor.root)
          if (remote && label.dataset.pose !== String(remote.seq)) {
            label.dataset.pose = String(remote.seq)
            label.dataset.angles = [remote.yaw, remote.pitch, remote.roll].join(',')
          }
        }
      const closing = ending && ending.frame(now) > 0.1
      if (closing) {
        if (left) left.visible = false
        if (right) right.root.visible = false
        if (body) body.root.visible = false
        if (cards.fan) cards.fan.root.visible = false
        cards.group.visible = false
      } else {
        const until = (game.proof?.until ?? 0) - Date.now() - useLive.getState().clockOffset
        proof = until > 0 && until <= PROOF_MS
        const motion = cards.render(now, game, changed || seated, proof, seated || (spectator && state.animate))
        right?.pose(motion)
        let elbow: Vector3 | undefined
        if (left && cards.fan) {
          const { grip, wrist } = cards.fan
          left.visible = grip.visible
          if (left.visible) {
            elbow = wrist.clone().add(new Vector3(-0.216, -0.157, -0.043))
            segment(left, elbow, wrist)
            elbow.applyMatrix4(camera.matrixWorld).applyAxisAngle(new Vector3(0, 1, 0), -origin.yaw)
            left.scale.x = left.scale.z = grip.scale.x * 6.8
          }
        }
        if (body && right) body.pose(0.65 * breath, elbow, right.elbow)
      }
    }
    renderer.render(scene, camera)
    dirty = false
  }
  function visibility() {
    cancelAnimationFrame(raf)
    cards?.clear()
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
  document.addEventListener('visibilitychange', visibility)
  return {
    update,
    center: () => look?.center(),
    dispose() {
      disposed = true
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
