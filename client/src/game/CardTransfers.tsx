import { Component, createRef } from 'react'
import type { CardId, CardPair, GameCue, GameView } from '../../../shared/game.js'
import { CARD_PLAY_MS } from '../../../shared/game.js'
import { animateTransfer, measure } from './cardMotion.js'
import type { Face } from './cardMotion.js'
import { isPlacement, type Landings } from './landings.js'

interface Props {
  landings: Landings
  game: GameView
  self: string
  batch: { id: number; cues: GameCue[] } | null
  enabled: boolean
  speed: number
}

const cards = (table: CardPair[]) => table.flatMap(({ attack, defense }) => defense ? [attack, defense] : [attack])
const seat = (id: string) => `[data-seat-id="${id}"] .mini-hand span:last-child`
const hand = (id: CardId) => `[data-hand-card="${id}"]`
const played = (id: CardId) => `[data-played="${id}"]`
const deck = '.table-pile--deck .stack-card'
const trump = '.trump-card'

// Read only the departing cards, before React removes them or reflows the hand.
function capture(main: Element, previous: GameView, next: GameView, cues: GameCue[], self: string) {
  const sources = new Map<string, Face>()
  function remember(key: string, selector: string) {
    const svg = main.querySelector<SVGSVGElement>(selector + ' .card-art')
    if (svg) sources.set(key, measure(svg))
  }
  const action = cues.find(isPlacement)
  const resolving = cues.some(c => c.kind === 'take' || c.kind === 'discard')
  const table = cards(next.table)
  const old = new Set(cards(previous.table).map(c => c.id))
  const added = action ? table.filter(c => !old.has(c.id)) : []
  for (const cue of cues) {
    if (cue.kind === 'challenge' && cue.cardId) remember(cue.cardId, played(cue.cardId))
  }
  if (resolving) for (const id of old) remember(id, played(id))
  if (action?.playerId) {
    for (const { id } of added) {
      const ghost = `[data-pickup="${id}"]`
      remember(id, action.playerId !== self ? seat(action.playerId) : main.querySelector(ghost) ? ghost : hand(id))
    }
  }
  if (previous.deckCount > next.deckCount) {
    remember(deck, deck)
    if (!next.deckCount) remember(trump, trump)
  }
  return { sources, added, old, resolving, cues, action }
}

type Snapshot = ReturnType<typeof capture>
type Transfer = Parameters<typeof animateTransfer>[1]

function plan(main: Element, before: GameView, { game, self }: Props, snapshot: Snapshot) {
  const { sources, added, old, cues } = snapshot
  const moves: Transfer[] = []
  // Several cards can travel to the same seat or discard pile in one frame.
  const destinations = new Map<string, Face | null>()
  function find(selector: string) {
    if (!destinations.has(selector)) {
      const svg = main.querySelector<SVGSVGElement>(selector + ' .card-art')
      destinations.set(selector, svg && measure(svg))
    }
    return destinations.get(selector) ?? null
  }
  function recipient(playerId: string, id?: CardId) {
    return playerId !== self ? find(seat(playerId)) : id ? find(hand(id)) : null
  }
  const playTime = CARD_PLAY_MS
  for (const { id } of added) {
    const from = sources.get(id)
    const to = find(played(id))
    if (from && to) {
      moves.push({ from, to, kind: 'play', duration: playTime, delay: 0, target: to.svg.parentElement! })
    }
  }
  for (const cue of cues) {
    if (cue.kind !== 'challenge' || !cue.playerId || !cue.cardId) continue
    const from = sources.get(cue.cardId)
    const to = recipient(cue.playerId, cue.cardId)
    if (from && to) moves.push({ from, to, kind: 'take', duration: 285, delay: 0, hold: true,
      target: cue.playerId === self ? to.svg : undefined })
  }
  const result = cues.find(c => c.kind === 'take' || c.kind === 'discard')
  if (result) {
    const take = result.kind === 'take'
    const returned = cues.find(c => c.kind === 'challenge')?.cardId
    const ids = [...old].filter(id => id !== returned)
    ids.forEach((id, i) => {
      const from = sources.get(id)
      const to = take ? recipient(result.playerId!, id) : find('.table-pile--discard .stack-card')
      if (!from || !to) return
      const delay = i * 19
      moves.push({ from, to, kind: take ? 'take' : 'discard', duration: 285,
        delay, hold: true, target: take && result.playerId === self ? to.svg : undefined })
    })
  }

  // A penalty can be followed by a take and a refill in the very same update.
  // Locate each local draw by its offset from the end of the resulting hand.
  let drawn = 0
  for (const cue of cues) {
    if (cue.kind !== 'draw' || !cue.playerId) continue
    const count = cue.count ?? 1
    const following = cues.slice(cues.indexOf(cue) + 1).reduce((n, c) =>
      n + (c.playerId === self && (c.kind === 'draw' || c.kind === 'take') ? c.count ?? 0 : 0), 0)
    for (let i = 0; i < count; i++) {
      drawn++
      const open = cue.openTrump && i === count - 1
      const id = cue.playerId === self ? game.hand.at(i - count - following)?.id : undefined
      const from = sources.get(open ? trump : deck)
      const to = recipient(cue.playerId, id)
      if (!from || !to) continue
      moves.push({ from, to, kind: open ? 'trump' : 'draw', duration: 290,
        delay: 130 + (drawn - 1) * 38, hold: open || (drawn === before.deckCount - 1 && game.deckCount <= 1),
        target: id ? to.svg : undefined })
    }
  }
  return moves
}

// React's pre-commit snapshot is the last moment the old table, fan and
// pointer ghost all have their actual on-screen coordinates.
export class CardTransfers extends Component<Props, object, Snapshot> {
  private layer = createRef<HTMLDivElement>()
  private running = new Map<() => void, Transfer>()
  private stop = () => {
    for (const cancel of this.running.keys()) cancel()
    this.running.clear()
    this.props.landings.clear()
  }
  private settle() {
    const pending = new Set<CardId>()
    for (const move of this.running.values()) {
      const id = move.kind === 'play' && move.target?.getAttribute('data-played')
      if (id) pending.add(id as CardId)
    }
    this.props.landings.settle(pending)
  }
  componentDidMount() {
    window.addEventListener('resize', this.stop)
  }
  componentWillUnmount() {
    window.removeEventListener('resize', this.stop)
    this.stop()
  }
  getSnapshotBeforeUpdate(prev: Props) {
    const { enabled, game, batch, self } = this.props
    const main = this.layer.current?.closest('main')
    if (!main || !enabled || !prev.enabled || !batch || batch.id === prev.batch?.id ||
        game.version !== prev.game.version + 1) return null
    return capture(main, prev.game, game, batch.cues, self)
  }
  componentDidUpdate(prev: Props, _state: unknown, snapshot?: Snapshot) {
    const { enabled, speed, game } = this.props
    const skipped = game.version > prev.game.version + 1
    if (!enabled || !this.props.batch || skipped) this.stop()
    if (!snapshot) return
    const layer = this.layer.current!
    const main = layer.closest('main')!
    const moves = plan(main, prev.game, this.props, snapshot)
    // A bot can open the next round before the last draw lands. Let
    // unrelated flights finish, but never keep flying to a removed slot.
    for (const [cancel, move] of this.running) {
      if ((move.target && !move.to.svg.isConnected) ||
          (move.kind === 'play' && (snapshot.resolving || snapshot.added.length)) ||
          (move.target && moves.some(m => m.from.svg === move.to.svg))) {
        cancel()
        this.running.delete(cancel)
      }
    }
    if (snapshot.action) this.props.landings.start(snapshot.added.map(c => c.id), snapshot.action)
    for (const move of moves) {
      const cancel = animateTransfer(layer, move, speed, () => {
        this.running.delete(cancel)
        if (move.kind === 'play') this.settle()
      })
      this.running.set(cancel, move)
    }
    this.settle()
  }
  render() {
    return <div ref={this.layer} className="card-motion-layer" aria-hidden="true" />
  }
}
