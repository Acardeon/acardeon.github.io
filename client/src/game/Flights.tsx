import { useLayoutEffect, useMemo, useRef } from 'react'
import { useReducedMotion } from 'framer-motion'
import type { GameCue } from '../../../shared/game.js'
import { useLive } from '../stores/live.js'
import { useSettings } from '../stores/settings.js'
import { sound } from '../services/audio.js'
import { CardBack } from './CardFace.js'
import { Chip, stacksFor, type Value } from './Chips.js'

type Flight = { kind: GameCue['kind']; recipient?: string; index: number; delay: number; value?: Value }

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
      winners.forEach(recipient => flights.push({ kind: 'award', recipient, index: 0, delay: collecting ? 780 : 110 }))
    } else if (cue.kind === 'collect' && cue.playerId && cue.amount) {
      const pieces=stacksFor(cue.amount).flatMap(({value,count})=>Array<Value>(count).fill(value))
      pieces.forEach((value,index)=>flights.push({kind:'collect',recipient:cue.playerId,value,index,
        delay:85+index*Math.min(38,210/pieces.length)}))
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
  const flights = useMemo(() => sequence(batch?.cues ?? [], [...new Set(winners?.flatMap(a => a.winners))]), [batch, winners])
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
    const measured = new Map<Element, typeof center>()
    const position = (node: Element | null | undefined) => {
      if (!node) return center
      const cached = measured.get(node)
      if (cached) return cached
      const rect = node.getBoundingClientRect()
      const point = { x: rect.x - bounds.x + rect.width * .5, y: rect.y - bounds.y + rect.height * .5, width: rect.width }
      measured.set(node, point)
      return point
    }
    const deck = position(felt.querySelector('.table-pile--deck .stack-card'))
    const pile=felt.querySelector('.poker-pot .chip-stacks')
    const pot=position(pile ?? felt.querySelector('.poker-pot'))
    const local = core.querySelectorAll<HTMLElement>('[data-hand-card], .pocket-card')
    // Measure every route before mutating styles. A deal or a collection
    // should not force a fresh layout between individual cards and chips.
    const seats = new Map(Array.from(core.querySelectorAll<HTMLElement>('[data-seat-id]'), seat => [seat.dataset.seatId, seat]))
    const routes = flights.map(({kind, recipient, index, delay}) => {
      const seat = seats.get(recipient)
      const target = kind === 'deal' ? recipient === self ? local[index]
        : seat?.querySelectorAll<HTMLElement>('.mini-hand > span, .poker-hole > span')[index] : undefined
      const chip = kind === 'collect' || kind === 'award'
      const from = kind === 'collect' ? position(seat?.querySelector('.bet-anchor')) : kind === 'award' ? pot : deck
      const to = kind === 'collect' ? pot : position(target ?? seat?.querySelector('.table-profile'))
      return {kind, index, delay, target, chip, from, to}
    })
    if(pile && flights.some(f=>f.kind==='collect')) animations.push(pile.animate([
      {transform:'scale(1)'},{transform:'scale(1.15) translateY(-3px)'},{transform:'scale(.97)'},{transform:'scale(1)'}
    ],{duration:290/speed,delay:480/speed}))
    routes.forEach(({kind, index, delay, target, chip, from, to}, i) => {
      const node = root.children[i] as HTMLElement
      const duration = (chip ? 440 : 320) / speed
      const start = delay / speed
      const width = kind === 'collect' ? Math.min(39,Math.max(16,bounds.width*.03)) : chip ? 43 : Math.max(40, deck.width)
      node.style.width = width + 'px'
      const frame = (x: number, y: number, angle: number, scale: number) =>
        `translate3d(${x}px,${y}px,0) translate(-50%,-50%) rotate(${angle}deg) scale(${scale})`
      const drift=(index%5-2)*width*.23
      const arc=Math.min(65,bounds.height*.09)+index%3*5
      animations.push(node.animate(chip ? [
        {transform:frame(from.x+drift,from.y-index*1.7,-10,1),opacity:1},
        {transform:frame((from.x+to.x)/2+drift*2,(from.y+to.y)/2-arc,14,1.16),opacity:1,offset:.47},
        {transform:frame(to.x+drift,to.y+2,-4,.88),opacity:1,offset:.86},
        {transform:frame(to.x+drift,to.y-3,0,.94),opacity:.85,offset:.94},
        {transform:frame(to.x+drift,to.y,0,.87),opacity:0}
      ] : [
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
    {flights.map(({ kind, value }, index) => <span key={index} data-flight={kind} className="flying-card">
      {kind === 'collect' ? <Chip value={value!}/>
        : kind === 'award' ? <Chip value={25} height={3} /> : <CardBack theme={back} />}
    </span>)}
  </div>
}
