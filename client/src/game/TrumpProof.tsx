import { useLayoutEffect, useRef } from 'react'
import { useReducedMotion } from 'framer-motion'
import { PROOF_MS } from '../../../shared/game.js'
import type { GameView } from '../../../shared/game.js'
import { useLive } from '../stores/live.js'
import { useSettings } from '../stores/settings.js'
import { CardFace } from './CardFace.js'

// The server owns the time window. A late join or rotation resumes at the current frame.
export function TrumpProof({ proof, playerId, self }: {
  proof: NonNullable<GameView['proof']>; playerId: string; self: string
}) {
  const ref = useRef<HTMLDivElement>(null)
  const reduced = useReducedMotion()
  const animate = useSettings(s => s.animated) && !reduced
  useLayoutEffect(() => {
    const node = ref.current!
    const core = node.closest('.game-core')!
    const source = core.querySelector<HTMLElement>(playerId === self
      ? '[data-hand-card="' + proof.card.id + '"]'
      : '[data-seat-id="' + playerId + '"] .mini-hand > span:last-child')
    const animations: Animation[] = []
    function stop() {
      for (const animation of animations.splice(0)) animation.cancel()
    }
    function run() {
      stop()
      const delay = proof.until - PROOF_MS - Date.now() - useLive.getState().clockOffset
      if (delay <= -PROOF_MS) return
      const center = node.getBoundingClientRect()
      const origin = source?.getBoundingClientRect() ?? center
      const x = origin.left + (origin.width - center.width) / 2 - center.left
      const y = origin.top + (origin.height - center.height) / 2 - center.top
      const start = 'translate3d(' + x + 'px,' + y + 'px,0) scale(' + origin.width / center.width + ')'
      const frames = animate ? [
        { transform: start, opacity: 1, easing: 'ease-out' },
        { transform: 'translate3d(0,0,0) scale(1)', opacity: 1, offset: .23 },
        { transform: 'translate3d(0,0,0) scale(1)', opacity: 1, offset: .77, easing: 'ease-in-out' },
        { transform: start, opacity: 1 },
      ] : [{ opacity: 1 }, { opacity: 1 }]
      const timing = { duration: PROOF_MS, delay }
      animations.push(node.animate(frames, timing))
      if (source && animate) animations.push(source.animate([{ opacity: 0 }, { opacity: 0 }], timing))
    }
    run()
    window.addEventListener('resize', run)
    return () => { window.removeEventListener('resize', run); stop() }
  }, [proof.card.id, proof.until, playerId, self, animate])
  return <div ref={ref} className="trump-proof" aria-label="Козырь первого хода">
    <CardFace card={proof.card} />
  </div>
}
