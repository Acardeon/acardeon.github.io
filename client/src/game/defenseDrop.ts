import type { CardId, LegalMoves } from '../../../shared/game.js'

import type { Point2 } from './yard/hit.js'

type Box = { face?: Point2[] } & Pick<DOMRect, 'left' | 'top' | 'width' | 'height'>
interface Drop {
  held: Box
  attacks: { id: CardId; rect: Box }[]
  direct?: CardId
  pair?: CardId
  chosen: CardId | null
  slot: boolean
  freeTable: boolean
  overlapOnly?: boolean
  world?: boolean
  transferBox?: Box
}

// Clip an oblique card against the four sides of the dragged rectangle.
// In particular, its empty bounding-box corners must not count as a cover.
function coveredArea(held: Box, face: Point2[]) {
  const area = (points: Point2[]) => Math.abs(points.reduce((sum, a, i) => {
    const b = points[(i+1) % points.length]
    return sum + a.x*b.y - b.x*a.y
  }, 0)) / 2
  let polygon = face
  const clip = (axis: keyof Point2, edge: number, sign: number) => {
    const result: Point2[] = []
    for (const [i, a] of polygon.entries()) {
      const b = polygon[(i+1) % polygon.length]
      const inside = (a[axis] - edge) * sign >= 0
      if (inside) result.push(a)
      if (inside !== ((b[axis] - edge) * sign >= 0)) {
        const t = (edge - a[axis]) / (b[axis] - a[axis])
        result.push({ x: a.x + t*(b.x-a.x), y: a.y + t*(b.y-a.y) })
      }
    }
    polygon = result
  }
  clip('x', held.left, 1)
  clip('x', held.left + held.width, -1)
  clip('y', held.top, 1)
  clip('y', held.top + held.height, -1)
  const base = Math.min(held.width*held.height, area(face))
  return base > 0 ? area(polygon)/base : 0
}

// A hand card can be much larger than an attack on a small screen.
// Measure how much of the smaller card is covered, ignoring grazing edges.
function overlap(a: Box, b: Box) {
  const width = Math.min(a.left + a.width, b.left + b.width) - Math.max(a.left, b.left)
  const height = Math.min(a.top + a.height, b.top + b.height) - Math.max(a.top, b.top)
  if (width <= 0 || height <= 0) return 0
  if (b.face) return coveredArea(a, b.face)
  return width * height / Math.min(a.width * a.height, b.width * b.height)
}

export function defenseDrop(legal: LegalMoves, card: CardId, drop: Drop): CardId | 'transfer' | undefined {
  const { held, attacks, direct, pair, chosen, slot, freeTable } = drop
  const transferable = legal.transfer?.includes(card)
  if (slot) return transferable ? 'transfer' : undefined
  const normal = (id: CardId) => legal.defend[id]?.includes(card)
  const valid = (id: CardId) => legal.bluff || normal(id)
  // A deliberate hit on a face takes priority over any neighbouring attack.
  if (direct) return valid(direct) ? direct : undefined

  let best: CardId | undefined
  let most = 0
  let overAttack = false
  for (const { id, rect } of attacks) {
    const score = overlap(held, rect)
    if (score < .15) continue
    overAttack = true
    if (!valid(id)) continue
    if (score > most) {
      best = id
      most = score
    } else if (score === most) {
      best = undefined
    }
  }
  if (drop.world) {
    // In the yard free space is also used to look around. The dashed slot is
    // an explicit transfer target and competes with faces only on near misses.
    const extra = drop.transferBox && transferable && !drop.overlapOnly ? overlap(held,drop.transferBox) : 0
    if (extra >= .15 && extra > most) return 'transfer'
    if (most > 0 && most > extra) return best
    return
  }
  if (best) return best
  if (drop.overlapOnly) return
  if (most === 0 && freeTable && transferable) return 'transfer'

  // Preserve the wider pair hit area and the single-target shortcut on empty felt.
  const explicit = pair ?? chosen
  if (explicit) return attacks.some(a => a.id === explicit) && valid(explicit) ? explicit : undefined
  // Never send an attempted cover of an incompatible card to a distant attack.
  if (overAttack) return
  if (legal.bluff && attacks.length === 1) return attacks[0].id
  const options = attacks.filter(a => normal(a.id))
  if (options.length === 1) return options[0].id
}
