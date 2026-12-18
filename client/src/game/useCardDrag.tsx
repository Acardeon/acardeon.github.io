import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import type { PointerEvent } from 'react'
import { useReducedMotion } from 'framer-motion'
import type { Card, CardId, GameView } from '../../../shared/game.js'
import { useSettings } from '../stores/settings.js'
import { CardFace } from './CardFace.js'
import { defenseDrop } from './defenseDrop.js'
import { touchIntent, touchRow } from './hand.js'

type Slot = { card: Card; rect: DOMRect }
interface Pickup {
  pointer: number
  slot: Slot
  x: number
  y: number
  downX: number
  downY: number
  grabX: number
  grabY: number
  touch?: { row: Slot[]; middle: number; lowestY: number; started: number }
  held: boolean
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
  const element = useRef<HTMLDivElement>(null)
  const suppressClick = useRef(false)
  const [focus, setFocus] = useState<CardId | null>(null)
  const [ghost, setGhost] = useState<Ghost | null>(null)
  const reduce = useReducedMotion()
  const prefs = useSettings()
  const canAnimate = prefs.animated && !reduce
  const id = ghost?.pickup.slot.card.id

  useEffect(() => {
    if (connected && game.phase !== 'PAUSED') return
    drag.current = null
    setFocus(null)
    setGhost(null)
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
    window.addEventListener('keydown', onKey)
    return () => {
      window.removeEventListener('blur', cancel)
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

  function start(event: PointerEvent<HTMLButtonElement>, card: Card) {
    if (drag.current || ghost || !event.isPrimary) { suppressClick.current = true; return }
    suppressClick.current = false
    if (waiting || event.button !== 0) return
    const rect = event.currentTarget.getBoundingClientRect()
    const touch = event.pointerType === 'touch'
    // Snapshot the hit regions before the fan expands. Sliding over an expanding
    // neighbour must not switch the focus back and forth under a stationary finger.
    const slots = touch ? Array.from(event.currentTarget.parentElement!.querySelectorAll<HTMLElement>('[data-hand-card]'),
      el => ({ card: game.hand.find(c => c.id === el.dataset.handCard)!, rect: el.getBoundingClientRect() })) : []
    const x = event.clientX, y = event.clientY
    const p: Pickup = {
      pointer: event.pointerId, slot: { card, rect }, x, y, downX: x, downY: y,
      grabX: x - rect.left, grabY: y - rect.top, held: false,
      touch: touch ? { ...touchRow(slots, rect), lowestY: y, started: event.timeStamp } : undefined,
    }
    drag.current = p
    event.currentTarget.setPointerCapture(event.pointerId)
    if (touch) setFocus(card.id)
  }

  function follow(event: PointerEvent<HTMLButtonElement>, releasing = false) {
    const p = drag.current
    if (!p || event.pointerId !== p.pointer) return
    p.x = event.clientX
    p.y = event.clientY
    if (!p.held) {
      const distance = Math.hypot(p.x - p.downX, p.y - p.downY)
      if (p.touch) {
        p.touch.lowestY = Math.max(p.touch.lowestY, p.y)
        if (distance > 7 || event.timeStamp - p.touch.started > 300) suppressClick.current = true
        const hit = touchIntent(p.touch, p.x, p.y, p.touch.lowestY)
        if (hit !== 'pickup') {
          if (hit && hit.card.id !== p.slot.card.id) {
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
      p.held = true
      suppressClick.current = true
    }
    const node = !waiting && (releasing || game.legal.take) ? document.elementFromPoint(p.x, p.y) : null
    const table = node?.closest('[data-table-drop]')
    // A fingertip can finish below the felt while the raised card still covers
    // an attack. Outside the felt allow only an actual overlap, never a shortcut.
    const surface = table ?? (game.legal.take && node && !node.closest('button, input, dialog, [data-hand-card]')
      ? node.closest('.game-main')?.querySelector('[data-table-drop]') : null)
    const slot = !!node?.closest('[data-transfer-slot]')
    // Measure live attack faces, not the wider pair containers. Derive the held
    // card from this event, even when the first movement arrives with pointerup.
    const drop = surface && node && game.legal.take ? defenseDrop(game.legal, p.slot.card.id, {
      held: { left: p.x - p.grabX, top: p.y - p.grabY, width: p.slot.rect.width, height: p.slot.rect.height },
      overlapOnly: !table,
      attacks: Array.from(surface.querySelectorAll<HTMLButtonElement>('.table-card--attack:enabled'),
        el => ({ id: el.dataset.played as CardId, rect: el.getBoundingClientRect() })),
      direct: node.closest<HTMLElement>('.table-card--attack:enabled')?.dataset.played as CardId | undefined,
      pair: node.closest<HTMLElement>('[data-target]')?.dataset.target as CardId | undefined,
      chosen: chosenTarget, slot, freeTable: !node.closest('.table-card,.table-pile,.table-seat'),
    }) : undefined
    const target = drop === 'transfer' ? undefined : drop
    if (!releasing && (!ghost || ghost.target !== target)) setGhost({ pickup: p, landing: 'held', target })
    if (element.current) element.current.style.transform = transform(p)
    return { node, table, slot, target, translate: drop === 'transfer' }
  }

  function end(event: PointerEvent<HTMLButtonElement>, cancel = false) {
    const p = drag.current
    if (!p || p.pointer !== event.pointerId) return
    const hit = cancel ? undefined : follow(event, true)
    if (cancel) suppressClick.current = true
    drag.current = null
    setFocus(null)
    if (!p.held) return
    const other = hit?.node?.closest<HTMLElement>('[data-hand-card]')?.dataset.handCard as CardId | undefined
    const card = p.slot.card.id
    if (other) move(card, other)
    if (hit?.table || hit?.target) {
      const legal = game.legal
      const { translate, target: cover, slot } = hit
      if (translate || cover || (!slot && (legal.attack.includes(card) || legal.throw.includes(card)))) {
        setGhost({ pickup: p, landing: 'pending' })
        void (translate ? transfer(card) : play([card], cover)).then(ok => setGhost(current => {
          if (current?.pickup !== p || current.landing !== 'pending') return current
          return ok ? current : { pickup: p, landing: 'return' }
        }))
        return
      }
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
