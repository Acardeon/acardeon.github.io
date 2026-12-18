import type { CardId, LegalMoves } from '../../../shared/game.js'

type Box = Pick<DOMRect, 'left' | 'top' | 'width' | 'height'>
interface Drop {
  held: Box
  attacks: { id: CardId; rect: Box }[]
  direct?: CardId
  pair?: CardId
  chosen: CardId | null
  slot: boolean
  freeTable: boolean
  overlapOnly?: boolean
}

// A hand card can be much larger than an attack on a small screen.
// Measure how much of the smaller card is covered, ignoring grazing edges.
function overlap(a: Box, b: Box) {
  const width = Math.min(a.left + a.width, b.left + b.width) - Math.max(a.left, b.left)
  const height = Math.min(a.top + a.height, b.top + b.height) - Math.max(a.top, b.top)
  if (width <= 0 || height <= 0) return 0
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
