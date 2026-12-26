import { useLayoutEffect, useRef, useState, type PointerEvent, type ReactNode } from 'react'
import { useReducedMotion } from 'framer-motion'
import { assignModels, yardChairs, type RoomMember } from '../../../../shared/game.js'
import { request } from '../../services/realtime.js'
import { useSettings } from '../../stores/settings.js'

type Drag = {
  pointer: number
  from: number
  playerId: string
  seats: Map<number, string>
  x: number
  y: number
  moving: boolean
}

type Props = {
  players: RoomMember[]
  host: boolean
  plan?: boolean
  train?: boolean
  busy?: boolean
  report: (message: string) => void
  children: ReactNode
}

// Translate each portrait from its old position along its own side of the
// arc. Measure relative to the plan so a resized dialog doesn't move the seats.
function useSeatMotion(enabled: boolean) {
  const ref = useRef<HTMLDivElement>(null)
  const previous = useRef(new Map<string, { x: number; y: number }>())
  const animated = useSettings((s) => s.animated)
  const yard = useSettings(s => s.yard && !s.oled)
  const reduced = useReducedMotion() && !yard
  useLayoutEffect(() => {
    if (!enabled || !ref.current) return
    const next = new Map<string, { x: number; y: number }>()
    for (const el of ref.current.querySelectorAll<HTMLElement>('[data-person]')) {
      const id = el.dataset.person!
      const x = el.offsetLeft + el.offsetWidth / 2,
        y = el.offsetTop + el.offsetHeight / 2
      next.set(id, { x, y })
      const last = previous.current.get(id)
      if (!last || !animated || reduced) continue
      const dx = last.x - x,
        dy = last.y - y
      if (!dx && !dy) continue
      const curve = Math.min(0.38, 58 / Math.hypot(dx, dy))
      el.animate(
        [
          { transform: 'translate(' + dx + 'px,' + dy + 'px)', zIndex: 1 },
          {
            transform: 'translate(' + (dx / 2 - dy * curve) + 'px,' + (dy / 2 + dx * curve) + 'px) scale(.86)',
            zIndex: 2,
          },
          { transform: 'none', zIndex: 1 },
        ],
        { duration: 480, easing: 'cubic-bezier(.36,0,.25,1)' }
      )
    }
    previous.current = next
  })
  return ref
}

export function SeatArea({ players, host, plan, train, report, busy, children }: Props) {
  const ref = useSeatMotion(!!plan)
  const drag = useRef<Drag | null>(null)
  const suppressClick = useRef(false)
  const [ghost, setGhost] = useState<{ id: string; x: number; y: number; to?: number } | null>(null)
  const enabled = host && !busy
  const from = drag.current?.from
  const to = ghost?.to
  useLayoutEffect(() => {
    if (!ghost || !ref.current) return
    const source = ref.current.querySelector<HTMLElement>('[data-chair="' + from + '"]')
    const target = ref.current.querySelector<HTMLElement>('[data-chair="' + to + '"]')
    if (source) source.dataset.dragging = 'true'
    if (target && target !== source) target.dataset.drop = 'true'
    return () => {
      if (source) delete source.dataset.dragging
      if (target) delete target.dataset.drop
    }
  }, [ref, ghost?.id, from, to])
  const index = players.findIndex((p) => p.id === ghost?.id)
  function start(e: PointerEvent<HTMLDivElement>) {
    suppressClick.current = false
    if (!enabled || !e.isPrimary || e.button !== 0 || drag.current) return
    const target = e.target as Element
    if (target.closest('.seat-commands') || (!plan && e.pointerType === 'touch' && !target.closest('.avatar'))) return
    const source = target.closest<HTMLElement>('[data-person]')
    if (!source?.dataset.person) return
    const seats = new Map(yardChairs(players).map((place, i) => [place, players[i].id]))
    drag.current = {
      pointer: e.pointerId,
      from: Number(source.dataset.chair),
      playerId: source.dataset.person,
      seats,
      x: e.clientX,
      y: e.clientY,
      moving: false,
    }
    source.setPointerCapture(e.pointerId)
  }
  function destination(e: PointerEvent<HTMLDivElement>) {
    const target = document.elementFromPoint(e.clientX, e.clientY)?.closest<HTMLElement>('[data-chair]')
    if (target && e.currentTarget.contains(target)) return Number(target.dataset.chair)
  }
  function move(e: PointerEvent<HTMLDivElement>) {
    const d = drag.current
    if (!d || d.pointer !== e.pointerId) return
    if (!d.moving && Math.hypot(e.clientX - d.x, e.clientY - d.y) < 6) return
    d.moving = true
    setGhost({ id: d.playerId, x: e.clientX, y: e.clientY, to: destination(e) })
  }
  function finish(e: PointerEvent<HTMLDivElement>) {
    const d = drag.current
    if (!d || d.pointer !== e.pointerId) return
    drag.current = null
    if (!d.moving) return
    setGhost(null)
    suppressClick.current = true
    if (!enabled || e.type !== 'pointerup') return
    const to = destination(e)
    if (to === undefined || to === d.from) return
    const places = yardChairs(players)
    if (places.length !== d.seats.size || places.some((p, i) => d.seats.get(p) !== players[i].id)) {
      report('Рассадка изменилась. Перетащите игрока ещё раз.')
      return
    }
    void request(
      'room:moveSeat',
      { playerId: d.playerId, from: d.from, to, occupantId: d.seats.get(to) ?? null },
      false
    ).then((reply) => {
      if (!reply.ok) report(reply.message)
    })
  }
  return (
    <div
      ref={ref}
      className={plan ? 'chair-plan' + (train ? ' is-train' : players.length === 4 ? ' is-four' : '') : 'seat-grid'}
      role="group"
      aria-label={plan ? 'Вид на стол сверху' : 'Места игроков'}
      aria-busy={busy}
      data-reorder={enabled || undefined}
      onPointerDown={start}
      onPointerMove={move}
      onPointerUp={finish}
      onPointerCancel={finish}
      onLostPointerCapture={finish}
      onDragStart={(e) => {
        if (enabled) e.preventDefault()
      }}
      onClickCapture={(e) => {
        if (suppressClick.current && e.detail) {
          e.preventDefault()
          e.stopPropagation()
        }
        suppressClick.current = false
      }}
    >
      {children}
      {ghost && index >= 0 && (
        <div className="seat-ghost" aria-hidden="true" style={{ left: ghost.x, top: ghost.y }}>
          <img src={import.meta.env.BASE_URL + 'yard/' + assignModels(players)[index] + '.webp'} alt="" />
          <span>{players[index].name}</span>
        </div>
      )}
    </div>
  )
}
