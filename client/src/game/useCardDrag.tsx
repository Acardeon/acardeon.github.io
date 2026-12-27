import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import type { PointerEvent } from 'react'
import { useReducedMotion } from 'framer-motion'
import type { Card, CardId, GameView } from '../../../shared/game.js'
import { useSettings } from '../stores/settings.js'
import { CardFace } from './CardFace.js'
import { projectedFace, tabletop, type Point2 } from './yard/hit.js'
import { defenseDrop } from './defenseDrop.js'
import { canDefend } from './defenseIntent.js'
import { attackDrop, touchIntent, touchRow, yardThrowPoint } from './hand.js'

type Slot = { card: Card; rect: DOMRect; row?: number; face?: Point2[] }
interface Pickup {
  pointer: number
  slot: Slot
  x: number
  y: number
  downX: number
  downY: number
  grabX: number
  grabY: number
  touch?: { row: Slot[]; middle: number; lowestY: number; started: number; anchor: { x: number; y: number } }
  held: boolean
  mouse: boolean
  yard: boolean
  hand: DOMRect[]
  throwAt?: Point2
  aim?: Point2 & { target: CardId }
  lifted?: boolean
}
type Landing = 'held' | 'pending' | 'return'
interface Ghost { pickup: Pickup; landing: Landing; target?: CardId }
function transform(p: Pickup) {
  return `translate3d(${p.x - p.grabX}px,${p.y - p.grabY}px,0) rotate(-2deg)`
}

export function useCardDrag(game: GameView, waiting: boolean, connected: boolean,
  chosenTarget: CardId | null, move: (card: CardId, other: CardId) => void, play: (ids: CardId[], cover?: CardId) => Promise<boolean>,
  transfer: (card: CardId) => Promise<boolean>) {
  const drag = useRef<Pickup | null>(null)
  const raised = useRef<Slot | null>(null)
  const element = useRef<HTMLDivElement>(null)
  const suppressClick = useRef(false)
  const [focus, setFocus] = useState<CardId | null>(null)
  const [ghost, setGhost] = useState<Ghost | null>(null)
  const reduce = useReducedMotion()
  const prefs = useSettings()
  const canAnimate = prefs.animated && ((prefs.yard && !prefs.oled) || !reduce)
  const id = ghost?.pickup.slot.card.id

  useEffect(() => {
    if (connected && game.phase !== 'PAUSED') return
    drag.current = null
    setFocus(null)
    // A reconnect may deliver the authoritative hand after the transport
    // goes offline. Only that snapshot or a rejection may settle this move.
    setGhost(current => current?.landing === 'pending' ? current : null)
  }, [connected, game.phase])
  useEffect(() => {
    function cancel() {
      const current = drag.current
      if (current) suppressClick.current = true
      drag.current = null
      setFocus(null)
      if (current?.held) setGhost({ pickup: current, landing: 'return' })
    }
    function onKey(event: KeyboardEvent) { if (event.key === 'Escape') cancel() }
    window.addEventListener('blur', cancel)
    window.addEventListener('resize', cancel)
    window.addEventListener('keydown', onKey)
    return () => {
      window.removeEventListener('blur', cancel)
      window.removeEventListener('resize', cancel)
      window.removeEventListener('keydown', onKey)
    }
  }, [])

  // The board captures the pointer ghost just before the accepted snapshot
  // removes the card. Only rejected or cancelled drops animate back here.
  const accepted = Boolean(ghost) && !game.hand.some(card => card.id === id)
  useLayoutEffect(() => {
    if (accepted) { drag.current = null; setGhost(null); return }
    const node = element.current
    if (!ghost || !node || ghost.landing !== 'return') return
    const { pickup } = ghost
    const destination = document.querySelector<HTMLElement>(`[data-hand-card="${id}"]`)
    if (!canAnimate || !destination) { setGhost(null); return }
    const rect = destination.getBoundingClientRect()
    const origin = pickup.slot.rect
    const endX = rect.x + (rect.width - origin.width) / 2
    const endY = rect.y + (rect.height - origin.height) / 2
    const animation = node.animate([
      { transform: transform(pickup) },
      { transform: `translate3d(${endX}px,${endY}px,0) scale(${rect.width / origin.width})` },
    ], { duration: 225 / prefs.animationSpeed, easing: 'cubic-bezier(.2,.7,.25,1)', fill: 'forwards' })
    animation.onfinish = () => setGhost(null)
    return () => animation.cancel()
  }, [ghost, accepted, id, canAnimate, prefs.animationSpeed])

  useEffect(()=>{
    if(!focus || !prefs.yard)return
    const clear=()=>{if(!drag.current)setFocus(null)}
    window.addEventListener('pointerdown',clear,{once:true,capture:true})
    return ()=>window.removeEventListener('pointerdown',clear,true)
  },[focus,ghost,prefs.yard,game.version])

  function start(event: PointerEvent<HTMLButtonElement>, card: Card) {
    if (drag.current || ghost || !event.isPrimary) { suppressClick.current = true; return }
    suppressClick.current = false
    if (waiting || event.button !== 0) return
    const touch = event.pointerType === 'touch'
    // Snapshot the hit regions before the fan expands. Sliding over an expanding
    // neighbour must not switch the focus back and forth under a stationary finger.
    const yard = !!event.currentTarget.closest('.yard')
    const projected = yard ? projectedFace.get(event.currentTarget) : undefined
    const buttons = event.currentTarget.parentElement!.querySelectorAll<HTMLElement>('[data-hand-card]')
    const slots = touch ? Array.from(buttons, el => {
      // Re-grabbing a preview should use its original dimensions, not
      // treat the whole enlarged face as a slot in the next swipe.
      if (el.dataset.touchFocus && raised.current && raised.current.card.id === el.dataset.handCard) return raised.current
      return {
        card: game.hand.find(c => c.id === el.dataset.handCard)!, rect: el.getBoundingClientRect(),
        row: projected ? Number(el.style.getPropertyValue('--row')) : undefined,
        face: projected && projectedFace.get(el),
      }
    }) : []
    const slot = slots.find(s => s.card.id === card.id) ?? { card, rect: event.currentTarget.getBoundingClientRect(), face: projected }
    const { rect } = slot
    const x = event.clientX, y = event.clientY
    const p: Pickup = {
      pointer: event.pointerId, slot, x, y, downX: x, downY: y,
      grabX: x - rect.left, grabY: y - rect.top, held: false,
      yard, mouse: event.pointerType === 'mouse',
      hand: touch ? slots.map(s => s.rect) : Array.from(buttons, el => el.getBoundingClientRect()),
      touch: touch ? { ...touchRow(slots, rect, slot.row), lowestY: y, started: event.timeStamp, anchor: { x, y } } : undefined,
    }
    drag.current = p
    event.currentTarget.setPointerCapture(event.pointerId)
    setFocus(touch ? card.id : null)
  }

  function sample(p: Pickup, event: Pick<PointerEvent, 'clientX' | 'clientY' | 'timeStamp'>, releasing: boolean) {
    p.x = event.clientX
    p.y = event.clientY
    if (!p.held) {
      const distance = Math.hypot(p.x - p.downX, p.y - p.downY)
      if (p.touch) {
        p.touch.lowestY = Math.max(p.touch.lowestY, p.y)
        if (distance > 7 || event.timeStamp - p.touch.started > 300) suppressClick.current = true
        const hit = touchIntent(p.touch, p.x, p.y, p.touch.lowestY, p.touch.anchor)
        if (hit !== 'pickup') {
          if (!releasing && hit && hit.card.id !== p.slot.card.id) {
            suppressClick.current = true
            p.slot = hit
            setFocus(hit.card.id)
          }
          return
        }
        p.grabX = p.slot.rect.width * .5
        p.grabY = p.slot.rect.height * .78
        setFocus(null)
      } else if (distance < 5) return
      if (p.slot.face) {
        // Straightening a tilted card should preserve its printed width. Its
        // screen-aligned bounding box can be much wider than the sheet.
        const [a, b, c, d] = p.slot.face
        const { rect } = p.slot
        const w = (Math.hypot(b.x - a.x, b.y - a.y) + Math.hypot(c.x - d.x, c.y - d.y)) / 2
        const h = w * 10 / 7
        p.grabX *= w / rect.width
        p.grabY *= h / rect.height
        p.slot = { ...p.slot, rect: new DOMRect(rect.x, rect.y, w, h) }
      }
      p.held = true
      suppressClick.current = true
    }
    const down = p.touch?.lowestY ?? p.downY
    if ((p.yard || p.mouse) && down - p.y > Math.max(16, p.slot.rect.height * .25)) p.lifted = true
    if (p.yard) p.throwAt = yardThrowPoint(p.throwAt, p.x, p.y, down, window.innerHeight, p.hand)
  }

  function follow(event: PointerEvent<HTMLButtonElement>, releasing = false) {
    const p = drag.current
    if (!p || event.pointerId !== p.pointer) return
    // A browser can batch the horizontal browse and the lift into a single
    // move. Lock the previewed card in order, then hit-test only once. The
    // release itself is also a sample even when no move was dispatched.
    if (p.yard) for (const point of event.nativeEvent.getCoalescedEvents?.() ?? []) sample(p, point, false)
    sample(p, event, releasing)
    if (!p.held) return
    let node = !waiting && (releasing || game.legal.take) ? document.elementFromPoint(p.x, p.y) : null
    // A single fast flick can finish before the next 3D frame retracts
    // the enlarged card. Hit-test the actual table underneath it.
    const preview = p.throwAt ? '[data-hand-card]' : '[data-touch-focus]'
    if (p.touch && node?.closest(preview)) {
      node = document.elementsFromPoint(p.x, p.y).find(el => !el.closest(preview)) ?? null
    }
    const area = node?.closest('[data-table-drop]')
    const onTable = area && tabletop.get(area)
    const table = onTable && !node?.closest('.table-card,[data-transfer-slot]') && !onTable(p.x,p.y) ? null : area
    // A fingertip can finish below the felt while the raised card still covers
    // an attack. Outside the felt allow only an actual overlap, never a shortcut.
    const surface = table ?? (game.legal.take && node && !node.closest('button, input, dialog, [data-hand-card]')
      ? node.closest('.game-main')?.querySelector('[data-table-drop]') : null)
    const slot = !!node?.closest('[data-transfer-slot]')
    // Measure live attack faces, not the wider pair containers. Derive the held
    // card from this event, even when the first movement arrives with pointerup.
    const bounds = (el: Element) => {
      const { left, top, width, height } = el.getBoundingClientRect()
      return { left, top, width, height, face: projectedFace.get(el) }
    }
    const transferSlot = surface?.querySelector('[data-transfer-slot]')
    const direct = node?.closest<HTMLElement>('.table-card--attack:enabled')?.dataset.played as CardId | undefined
    let drop = surface && node && game.legal.take ? defenseDrop(game.legal, p.slot.card.id, {
      held: { left: p.x - p.grabX, top: p.y - p.grabY, width: p.slot.rect.width, height: p.slot.rect.height },
      overlapOnly: !table || p.mouse,
      world: !!tabletop.get(surface),
      transferBox: transferSlot ? bounds(transferSlot) : undefined,
      attacks: Array.from(surface.querySelectorAll<HTMLButtonElement>('.table-card--attack:enabled'),
        el => ({ id: el.dataset.played as CardId, rect: bounds(el) })),
      direct,
      pair: node.closest<HTMLElement>('[data-target]')?.dataset.target as CardId | undefined,
      chosen: chosenTarget, slot, freeTable: !node.closest('.table-card,.table-pile,.table-seat'),
    }) : undefined
    // The projected faces can move under a stationary pointer between
    // pointermove and pointerup. Keep the lit attack in the gesture itself,
    // before React paints, without drifting along a chain of small moves.
    const aim = p.aim
    const delta = aim ? Math.hypot(p.x - aim.x, p.y - aim.y) : Infinity
    const steady = aim && delta <= (p.touch ? 7 : 4) && surface && !slot &&
      (!direct || direct === aim.target || delta < 1) && !node?.closest('.table-card--defense')
    if (steady) drop = canDefend(game, p.slot.card.id, aim.target) ? aim.target : undefined
    const target = drop === 'transfer' ? undefined : drop
    if (p.yard && !steady) p.aim = target ? { target, x: p.x, y: p.y } : undefined
    if (!releasing && (!ghost || ghost.target !== target)) setGhost({ pickup: p, landing: 'held', target })
    if (element.current) element.current.style.transform = transform(p)
    return { node, table, surface, slot, target, translate: drop === 'transfer' }
  }

  function end(event: PointerEvent<HTMLButtonElement>, cancel = false) {
    const p = drag.current
    if (!p || p.pointer !== event.pointerId) return
    const hit = cancel ? undefined : follow(event, true)
    if (cancel) suppressClick.current = true
    drag.current = null
    if(!p.held && !cancel && p.touch && prefs.yard && suppressClick.current) {
      raised.current = p.slot
      setFocus(p.slot.card.id)
      return
    }
    setFocus(null)
    if (!p.held) return
    const other = hit?.node?.closest<HTMLElement>('[data-hand-card]')?.dataset.handCard as CardId | undefined
    const card = p.slot.card.id
    // Keep a deliberate sideways reorder, but returning from a throw must
    // not silently change the sort mode or the position in the hand.
    if (other && !p.lifted && !p.throwAt) move(card, other)
    const { legal } = game
    const drop = hit?.node && !other ? hit : undefined
    // Only an attack/throw can survive an overshoot or a lost capture.
    // Covering and transferring always require the actual release target.
    const attack = !waiting && (legal.attack.includes(card) || legal.throw.includes(card)) &&
      (p.yard ? !!p.throwAt : drop && !drop.slot &&
        (p.mouse ? attackDrop(p.x, p.y, p.downY, window.innerHeight, p.hand) : !!drop.table))
    if (drop?.translate || drop?.target || attack) {
      if (attack && p.throwAt) {
        // Keep the entire pending sheet visible even after an off-screen flick.
        const { width, height } = p.slot.rect
        p.x = Math.max(0, Math.min(window.innerWidth - width, p.throwAt.x - p.grabX)) + p.grabX
        p.y = Math.max(0, Math.min(window.innerHeight - height, p.throwAt.y - p.grabY)) + p.grabY
      }
      setGhost({ pickup: p, landing: 'pending', target: drop?.target })
      void (drop?.translate ? transfer(card) : play([card], drop?.target)).then(ok => setGhost(current => {
        if (current?.pickup !== p || current.landing !== 'pending') return current
        return ok ? current : { pickup: p, landing: 'return' }
      }))
      return
    }
    setGhost({ pickup: p, landing: 'return' })
  }

  return {
    id, focus, suppressClick, start, follow, end, target: ghost?.target,
    preview: ghost && !accepted && <div className="drag-ghost" data-pickup={id} ref={element} aria-hidden="true" data-landing={ghost.landing} data-cover={ghost.target}
      style={{ width: ghost.pickup.slot.rect.width, transform: transform(ghost.pickup) }}>
      <CardFace card={ghost.pickup.slot.card} />
    </div>,
  }
}
