import { useSettings } from '../../stores/settings.js'
import { yardInputBlocked } from './keys.js'
import { clamp } from './mesh.js'
import { neutral } from './men.js'
import { sendPose } from '../../services/realtime.js'

export function controls(canvas: HTMLCanvasElement) {
  const main = canvas.closest('main')!
  const facing = { ...neutral }
  const signal = new AbortController()
  const opts = { signal: signal.signal }
  let suppress = false
  let pointer = -1,
    x = 0,
    y = 0,
    lastSent = -Infinity,
    dirty = true,
    free = false,
    locked = false
  const keyboard = () => useSettings.getState().yardControls === 'free'
  const blocked = () =>
    main.dataset.phase === 'FINISHED' ||
    main.dataset.phase === 'PAUSED' ||
    yardInputBlocked() ||
    !!main.querySelector('.yard-gesture-list')
  const unsubscribe = useSettings.subscribe((next, prev) => {
    if (next.yardControls === prev.yardControls) return
    release()
    delete main.dataset.cursor
    center()
  })
  function change(dx: number, dy: number) {
    // At 150% a drag covers the same angle as before sensitivity was configurable.
    const gain = useSettings.getState().cameraSensitivity / 150
    facing.yaw = clamp(facing.yaw + dx * gain, -105, 105)
    facing.pitch = clamp(facing.pitch - dy * gain, -65, 40)
    dirty = true
  }
  function tilt(n: number) {
    facing.roll = n * 14
    dirty = true
  }
  function center() {
    Object.assign(facing, neutral)
    dirty = true
  }
  function release() {
    pointer = -1
    free = false
    delete main.dataset.free
    if (document.pointerLockElement === canvas) document.exitPointerLock()
    tilt(0)
  }
  function lock() {
    if (!canvas.requestPointerLock) return
    try {
      void canvas.requestPointerLock()?.catch(() => {})
    } catch {
      /* Right drag stays available. */
    }
  }
  window.addEventListener(
    'keydown',
    (e) => {
      if (blocked() || e.metaKey || e.ctrlKey || e.altKey || e.repeat) return
      if (keyboard() && main.dataset.away && (e.code === 'Space' || e.code === 'KeyE')) center()
      switch (e.code) {
        case 'KeyA':
        case 'KeyD':
        case 'KeyZ':
        case 'KeyC':
          if (keyboard() && main.dataset.away) center()
          return
        case 'KeyQ':
          tilt(1)
          break
        case 'KeyE':
        case 'KeyR':
          if (keyboard() !== (e.code === 'KeyR')) return
          tilt(-1)
          break
        case 'KeyV':
          delete main.dataset.cursor
          if (free) release()
          else {
            free = true
            main.dataset.free = 'true'
            lock()
          }
          break
        case 'Space':
        case 'KeyF':
          if (keyboard() !== (e.code === 'KeyF')) return
          center()
          break
        case 'Escape':
          if (keyboard()) {
            if (main.dataset.cursor) delete main.dataset.cursor
            else main.dataset.cursor = 'true'
          }
          release()
          break
        default:
          return
      }
      e.preventDefault()
    },
    opts
  )
  window.addEventListener(
    'keyup',
    (e) => {
      if (e.code === 'KeyQ' || e.code === (keyboard() ? 'KeyR' : 'KeyE')) tilt(0)
    },
    opts
  )
  window.addEventListener('blur', release, opts)
  document.addEventListener(
    'focusin',
    () => {
      if (blocked()) release()
    },
    opts
  )
  document.addEventListener(
    'pointerlockchange',
    () => {
      const active = document.pointerLockElement === canvas
      if (locked && !active) release()
      locked = active
    },
    opts
  )
  main.addEventListener(
    'pointerdown',
    (e) => {
      suppress = false
      if (free && e.button === 0) {
        suppress = true
        e.preventDefault()
        e.stopPropagation()

        release()
        return
      }
      if (!e.isPrimary || pointer !== -1) return
      const target = e.target as HTMLElement
      if (target === canvas && keyboard() && !blocked()) delete main.dataset.cursor
      if (target.closest('[data-center]')) {
        center()
        return
      }
      const lean = target.closest<HTMLElement>('[data-lean]')
      if (lean) {
        lean.setPointerCapture(e.pointerId)
        tilt(Number(lean.dataset.lean))
        return
      }
      if (blocked() || target !== canvas || (e.pointerType !== 'touch' && e.button !== 2)) return
      e.preventDefault()
      pointer = e.pointerId
      canvas.setPointerCapture(pointer)
      x = e.clientX
      y = e.clientY
    },
    { ...opts, capture: true }
  )
  main.addEventListener(
    'click',
    (e) => {
      if (suppress) {
        suppress = false
        e.preventDefault()
        e.stopPropagation()
      }
    },
    { ...opts, capture: true }
  )
  const up = (e: PointerEvent) => {
    if (e.pointerId === pointer) pointer = -1
    if ((e.target as Element)?.closest?.('[data-lean]')) tilt(0)
  }
  main.addEventListener('pointerup', up, opts)
  main.addEventListener('pointercancel', up, opts)
  main.addEventListener('lostpointercapture', up, opts)
  document.addEventListener(
    'pointermove',
    (e) => {
      if (blocked()) return
      if (free) change(e.movementX * 0.21, e.movementY * 0.19)
      else if (keyboard() && e.pointerType === 'mouse' && !e.buttons && !main.dataset.cursor) {
        const node = e.target as Element
        if (
          !main.contains(node) ||
          node.closest('.yard-view-tools,.yard-gestures,.game-toolbar,.chat,.round-controls,.hand-options')
        )
          return
        change(e.movementX * 0.215, e.movementY * 0.195)
      } else if (e.pointerId === pointer) {
        const sensitivity = e.pointerType === 'touch' ? 0.285 : 0.205
        change((e.clientX - x) * sensitivity, (e.clientY - y) * sensitivity)
        x = e.clientX
        y = e.clientY
      }
    },
    opts
  )
  canvas.addEventListener('contextmenu', (e) => e.preventDefault(), opts)
  function transmit(now: number) {
    if (!dirty || now - lastSent < 55) return
    sendPose({ ...facing })
    lastSent = now
    dirty = false
  }
  return {
    facing,
    transmit,
    release,
    center,
    sync: () => {
      dirty = true
    },
    dispose: () => {
      unsubscribe()
      signal.abort()
      delete main.dataset.cursor
      release()
      sendPose({ ...neutral })
      delete main.dataset.away
    },
  }
}
