import type { Card, CardId, GameView, Suit } from '../../../shared/game.js'
import { canCover, SUITS } from '../../../shared/game.js'
import type { SortMode } from '../stores/settings.js'
import type { Point2 } from './yard/hit.js'

type Bounds = Pick<DOMRect, 'top' | 'bottom' | 'left' | 'right'>

// Use the original fan, including the space left by the lifted card. Its
// projected shape changes slightly while the player breathes or looks down.
export function attackDrop(x: number, y: number, downY: number, height: number, hand: Bounds[]) {
  const gap = Math.min(42, Math.max(16, height * .04))
  if (downY - y < gap || y >= height * .82) return false
  return !hand.some(r => x >= r.left - gap && x <= r.right + gap && y >= r.top - gap && y <= r.bottom + gap)
}

// A fast flick can pass over the entire 3D table between samples. Arm it
// outside the original fan and keep the last point through small rebounds
// in the margin. Returning to the cards or the bottom cancels it.
export function yardThrowPoint(
  last: Point2 | undefined, x: number, y: number, downY: number, height: number, hand: Bounds[],
) {
  if (attackDrop(x, y, downY, height, hand)) return { x, y }
  if (!last || y >= height * .82 || y >= downY - 5) return
  if (hand.some(r => x >= r.left && x <= r.right && y >= r.top && y <= r.bottom)) return
  return last
}

// Use the original rectangles. The enlarged card and its neighbours move while
// browsing, and a second row may cover the lower part of the row behind it.
export function touchRow<T extends { rect: Bounds; row?: number }>(slots: T[], start: Bounds, lane?: number) {
  // A projected fan has no common screen Y, even within a single row.
  if (lane !== undefined) {
    const row = slots.filter(s => s.row === lane).reverse()
    const bottom = slots.reduce((edge, s) =>
      s.row === lane + 1 ? Math.min(edge, s.rect.top) : edge, start.bottom)
    return { row, middle: (start.top + bottom) / 2 }
  }
  const row = slots.filter(s => Math.abs(s.rect.top - start.top) < 1).reverse()
  const bottom = slots.reduce((edge, { rect }) =>
    rect.top > start.top + 1 ? Math.min(edge, rect.top) : edge, start.bottom)
  return { row, middle: (start.top + bottom) / 2 }
}

export function touchIntent<T extends { rect: Bounds }>(
  range: { row: T[]; middle: number }, x: number, y: number, lowestY: number,
  anchor?: { x: number; y: number; lifting?: boolean },
) {
  // Keep the last preview on an upward flick, even when the next event is
  // already over the table. Small movements near the midpoint are finger jitter.
  if (y < range.middle && lowestY - y >= 7) return 'pickup'
  if (anchor) {
    // A diagonal lift can cross several narrow slots before it reaches
    // the midpoint. Keep the preview until the finger comes back down.
    const up = anchor.y - y
    const across = Math.abs(anchor.x - x)
    if (up > 0 && up >= across * .65) {
      if (up >= 4) anchor.lifting = true
      return
    }
    if (anchor.lifting && up > 3) return
    anchor.lifting = false
    if (across < 2) {
      if (up < 0) anchor.y = y
      return
    }
    anchor.x = x
    anchor.y = y
  }
  return range.row.find(({ rect }) => x >= rect.left && x <= rect.right)
}

export function sortHand(cards: Card[], trump: Suit, sort: SortMode) {
  return cards.slice().sort((a, b) => {
    const group = Number(a.suit === trump) - Number(b.suit === trump)
    if (group || sort === 'free') return group
    const suit = SUITS.indexOf(a.suit) - SUITS.indexOf(b.suit)
    return sort === 'rank' ? a.rank - b.rank || suit : suit || a.rank - b.rank
  })
}

export function highlightedCards(game: Pick<GameView, 'hand' | 'legal'>, target: CardId | null, chosen: CardId[]) {
  const { attack, defend, throw: extra } = game.legal
  if (target) return new Set(defend[target] ?? [])
  if (attack.length && chosen.length) {
    const rank = game.hand.find(c => c.id === chosen[0])?.rank
    return new Set(game.hand.filter(c => c.rank === rank && attack.includes(c.id)).map(c => c.id))
  }
  return new Set([...attack, ...extra, ...(game.legal.transfer ?? []), ...Object.values(defend).flat()])
}

// Coordinates are fractions of the available run between the first and last card.
// Reserve a lane for the card under the finger without moving the outside edges.
export function fanSlot(index: number, count: number, focus: number) {
  const lane = count > 1 ? index / (count - 1) : .5
  const zoom = focus >= 0 && focus < count
  return {
    '--lane': lane, '--reflow': zoom && index !== focus ? Number(index > focus) - lane : 0,
    '--origin': lane * 100 + '%',
    '--neighbour': zoom && Math.abs(index - focus) === 1 ? 1 : 0,
    '--tilt': (lane - .5) * 7 + 'deg',
  }
}

// During a bot's multi-card attack the server can temporarily withhold legal
// moves. Only preview the already visible attacks, keeping actions server-gated.
export function previewCovers(game: Pick<GameView,'hand'|'table'|'trump'>, target: CardId | null) {
  const covers = new Set<CardId>()
  for (const {attack, defense} of game.table) {
    if (defense || (target && target !== attack.id)) continue
    for (const card of game.hand) if (canCover(attack, card, game.trump)) covers.add(card.id)
  }
  return covers
}
