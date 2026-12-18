import { useLayoutEffect, useRef } from 'react'
import { useReducedMotion } from 'framer-motion'
import type { GameCue } from '../../../shared/game.js'
import { useLive } from '../stores/live.js'
import { useSettings } from '../stores/settings.js'
import { sound } from '../services/audio.js'
import { CardBack } from './CardFace.js'
import { Chip, Chips } from './Chips.js'

type Flight = { kind: GameCue['kind']; recipient?: string; index: number; delay: number; amount?: number }

function sequence(cues: GameCue[], winners: string[]): Flight[] {
  const flights: Flight[] = []
  const collecting = cues.some(cue => cue.kind === 'collect')
  const deals = cues.filter(cue => cue.kind === 'deal')
  const count = deals.reduce((sum, cue) => sum + (cue.count ?? 1), 0)
  const gap = Math.min(64, 1300 / Math.max(1, count))
  for (let i = 0; i < Math.max(0, ...deals.map(c => c.count ?? 1)); i++) {
    for (const deal of deals) if (i < (deal.count ?? 1)) {
      flights.push({ kind: 'deal', recipient: deal.playerId, index: i, delay: flights.length * gap })
    }
  }
  for (const cue of cues) {
    if (cue.kind === 'award') {
      winners.forEach(recipient => flights.push({ kind: 'award', recipient, index: 0, delay: collecting ? 490 : 110 }))
    } else if (cue.kind === 'collect' && cue.playerId && cue.amount) {
      flights.push({ kind: 'collect', recipient: cue.playerId, amount: cue.amount, index: 0, delay: 175 })
    }
  }
  return flights
}

// Measure after React has placed every seat and hand. Animations never delay incoming snapshots.
export function Flights({ self, paused }: { self: string; paused: boolean }) {
  const batch = useLive(state => state.batch)
  const connected = useLive(state => state.connected)
  const enabled = useSettings(state => state.animated)
  const back = useSettings(state => state.back)
  const reduced = useReducedMotion()
  const layer = useRef<HTMLDivElement>(null)
  const winners = useLive(state => state.room?.poker?.awards)
  const flights = sequence(batch?.cues ?? [], [...new Set(winners?.flatMap(a => a.winners))])
  const active = connected && !paused && enabled && !reduced
  const played = useRef(0)

  useLayoutEffect(() => {
    if (!batch || played.current === batch.id) return
    played.current = batch.id
    const root = layer.current
    const felt = root?.closest<HTMLElement>('.felt')
    if (!active || !root || !felt) return
    const core = felt.closest('.game-core')!
    const speed = useSettings.getState().animationSpeed
    const animations: Animation[] = []
    const timers: number[] = []
    const bounds = root.getBoundingClientRect()
    const center = { x: bounds.width / 2, y: bounds.height / 2, width: 62 }
    const position = (node: Element | null | undefined) => {
      if (!node) return center
      const rect = node.getBoundingClientRect()
      return { x: rect.x - bounds.x + rect.width * .5, y: rect.y - bounds.y + rect.height * .5, width: rect.width }
    }
    const deck = position(felt.querySelector('.table-pile--deck .stack-card'))
    const pot = position(felt.querySelector('.poker-pot'))
    const local = core.querySelectorAll<HTMLElement>('[data-hand-card], .pocket-card')
    flights.forEach(({ kind, recipient, index, delay }, i) => {
      const node = root.children[i] as HTMLElement
      const seat = core.querySelector(`[data-seat-id="${recipient}"]`)
      const profile = position(seat?.querySelector('.table-profile'))
      const target = kind === 'deal' ? recipient === self ? local[index]
        : seat?.querySelectorAll<HTMLElement>('.mini-hand > span, .poker-hole > span')[index] : undefined
      const chip = kind === 'collect' || kind === 'award'
      const from = kind === 'collect' ? position(seat?.querySelector('.bet-anchor')) : kind === 'award' ? pot : deck
      const to = kind === 'collect' ? pot : target ? position(target) : profile
      const duration = (chip ? 290 : 320) / speed
      const start = delay / speed
      const width = kind === 'collect' ? from.width : chip ? 43 : Math.max(40, deck.width)
      node.style.width = width + 'px'
      const frame = (x: number, y: number, angle: number, scale: number) =>
        `translate3d(${x}px,${y}px,0) translate(-50%,-50%) rotate(${angle}deg) scale(${scale})`
      animations.push(node.animate([
        { transform: frame(from.x, from.y, -9, 1), opacity: 1 },
        { transform: frame((from.x + to.x) / 2, (from.y + to.y) / 2 - 22, 6, 1.08), opacity: 1, offset: .46 },
        { transform: frame(to.x, to.y, 0, target ? to.width / width : .66), opacity: target ? 1 : .05 },
      ], { duration, delay: start, fill: kind === 'collect' ? 'backwards' : 'none', easing: 'cubic-bezier(.22,.62,.34,1)' }))
      if (target) {
        const front = target.querySelector('.card-art') ?? target
        animations.push(front.animate([{ opacity: 0 }, { opacity: 1 }], {
          duration: 85 / speed, delay: start + duration - 40, fill: 'backwards',
        }))
      }
      if (kind === 'deal' && i > 0 && i % 3 === 0) timers.push(window.setTimeout(() =>
        sound('throw', useLive.getState().room?.settings.sound), start))
    })
    return () => {
      for (const animation of animations) animation.cancel()
      for (const timer of timers) window.clearTimeout(timer)
    }
  }, [batch, active, self])

  if (!active || !batch || !flights.length) return null
  return <div ref={layer} className="flight-layer" key={batch.id} aria-hidden="true">
    {flights.map(({ kind, amount }, index) => <span key={index} data-flight={kind} className="flying-card">
      {kind === 'collect' ? <span className="player-bet"><Chips amount={amount!} /><b>{amount}</b></span>
        : kind === 'award' ? <Chip value={25} height={3} /> : <CardBack theme={back} />}
    </span>)}
  </div>
}
