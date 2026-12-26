import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { useReducedMotion } from 'framer-motion'
import { EMOTIONS, PROJECTILES } from '../../../shared/game.js'
import type { Profile, Reaction } from '../../../shared/game.js'
import { Avatar } from '../components/Avatar.js'
import { onReaction, request } from '../services/realtime.js'
import { useLive } from '../stores/live.js'
import { useSettings } from '../stores/settings.js'

type Seat = Profile & { id: string; online: boolean; technical: boolean }

export function ReactionAvatar({ player, gameId }: { player: Seat; gameId: string }) {
  const button = useRef<HTMLButtonElement>(null)
  const panel = useRef<HTMLDivElement>(null)
  const [open, setOpen] = useState(false)
  const sequence = useRef(0)
  const [face, setFace] = useState<{ emoji: Reaction; id: number } | null>(null)
  const mine = useLive(s => s.playerId === player.id)
  const allowed = useLive(s => {
    const game = s.room?.game ?? s.room?.poker
    return s.connected && !!game && game.phase !== 'FINISHED' && game.phase !== 'PAUSED'
      && game.players.some(p => p.id === s.playerId && !p.technical)
  }) && !player.technical
  const reduced = useReducedMotion()
  const label = mine ? 'Моя эмоция' : 'Бросить смайлик в игрока ' + player.name

  useEffect(() => {
    let clearFace: number | undefined
    const flying = new Set<HTMLSpanElement>()
    const off = onReaction(({ sender, target, emoji, gameId: match }) => {
      if (match !== gameId || target !== player.id || !button.current) return
      if (sender === target) {
        window.clearTimeout(clearFace)
        setFace({ emoji, id: ++sequence.current })
        clearFace = window.setTimeout(() => setFace(null), 5000)
        return
      }
      const source = button.current.closest('main')?.querySelector('[data-seat-id="' + sender + '"] .seat-avatar')
      if (!source) return
      const a = source.getBoundingClientRect()
      const b = button.current.getBoundingClientRect()
      const x = a.left + a.width / 2 - b.left - b.width / 2
      const y = a.top + a.height / 2 - b.top - b.height / 2
      const arc = Math.min(95, Math.hypot(x, y) * .22, (a.top + b.top) / 2)
      const sprite = document.createElement('span')
      sprite.className = 'reaction-flight'
      sprite.textContent = emoji
      sprite.style.left = b.left + b.width / 2 + 'px'
      sprite.style.top = b.top + b.height / 2 + 'px'
      document.body.append(sprite)
      flying.add(sprite)
      const prefs = useSettings.getState()
      const animate = prefs.animated && (!reduced || !!button.current.closest(".yard"))
      const frames = animate ? [
        { transform: 'translate(' + x + 'px,' + y + 'px) rotate(-35deg) scale(.6)' },
        { transform: 'translate(' + x/2 + 'px,' + (y/2 - arc) + 'px) rotate(10deg) scale(1.35)', offset: .24 },
        { transform: 'scale(1.2)', offset: .48 },
        { transform: 'scale(.94)', offset: .56 },
        { transform: 'scale(1)', opacity: 1, offset: .8 },
        { transform: 'translateY(12px)', opacity: 0 },
      ] : [{ opacity: 1 }, { opacity: 1 }]
      const flight = sprite.animate(frames, { duration: animate ? 1060 / prefs.animationSpeed : 1050 })
      flight.onfinish = () => { sprite.remove(); flying.delete(sprite) }
    })
    return () => {
      off()
      window.clearTimeout(clearFace)
      for (const node of flying) node.remove()
    }
  }, [gameId, player.id, reduced])

  useLayoutEffect(() => {
    if (!allowed) setOpen(false)
    if (!open || !panel.current || !button.current) return
    const popup = panel.current
    const r = button.current.getBoundingClientRect()
    const { offsetWidth: w, offsetHeight: h } = popup
    popup.style.left = Math.max(8, Math.min(innerWidth - w - 8, r.left + (r.width - w) / 2)) + 'px'
    const y = r.top >= h + 18 ? r.top - h - 9 : r.bottom + 9
    popup.style.top = Math.max(8, Math.min(innerHeight - h - 8, y)) + 'px'
    popup.querySelector('button')?.focus({ preventScroll: true })
    const close = () => setOpen(false)
    const outside = (e: Event) => {
      if (!popup.contains(e.target as Node) && !button.current?.contains(e.target as Node)) close()
    }
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { close(); button.current?.focus() }
    }
    document.addEventListener('pointerdown', outside)
    document.addEventListener('keydown', key)
    window.addEventListener('resize', close)
    return () => {
      document.removeEventListener('pointerdown', outside)
      document.removeEventListener('keydown', key)
      window.removeEventListener('resize', close)
    }
  }, [open, allowed])

  return <>
    <button ref={button} type="button" className="seat-avatar" aria-expanded={open} aria-label={label}
      title={allowed ? label : undefined} disabled={!allowed} onClick={() => setOpen(!open)}>
      <Avatar name={player.avatar} />
      {face && <span key={face.id} className="reaction-face" aria-hidden="true">{face.emoji}</span>}
      <i className={player.online ? 'online' : ''} />
    </button>
    {open && allowed && createPortal(<div ref={panel} role="group" aria-label={label} className="reaction-panel">
      {(mine ? EMOTIONS : PROJECTILES).map(emoji =>
        <button type="button" key={emoji} onClick={() => {
          setOpen(false)
          button.current?.focus({ preventScroll: true })
          void request('game:reaction', { gameId, target: player.id, emoji })
        }}>{emoji}</button>)}
    </div>, document.body)}
  </>
}
