export type FoodKind = 'herring' | 'sausage'
export const SAUSAGE_SLICES = 5
export const FOOD_PORTIONS = { herring: 8, sausage: SAUSAGE_SLICES + 12 } as const

export interface FoodSchedule {
  kind: FoodKind
  /** Zero-based serving, including the slices already on the board. */
  index: number
  /** Player IDs from the person cutting the food to the person eating it. */
  route: string[]
  /** Absolute room time. A reservation in the queue has no start yet. */
  startAt?: number
  endAt: number
}

// Physical places, clockwise from the aisle. For a diagonal delivery the
// knife goes past both window seats, then returns along the same route.
export function foodRoute(kind: FoodKind, eater: number): number[] {
  const chef = kind === 'herring' ? 2 : 1
  if (eater === chef) return [chef]
  if (eater === (chef + 2) % 4) return [chef, 3 - chef, eater]
  return [chef, eater]
}

// All offsets are relative to startAt. Both handoff lists are chronological.
export function foodTiming({ kind, index, route }: Pick<FoodSchedule, 'kind' | 'index' | 'route'>) {
  const cuts = kind === 'herring' || index >= SAUSAGE_SLICES
  const knifeAt = 1050
  const cutAt = 2860
  const stabAt = cuts ? 3880 : 1880
  const liftAt = stabAt + 600
  const passAt = route.slice(1).map((_, i) => liftAt + 2150 * (i + 1))
  const biteAt = (passAt.at(-1) ?? liftAt) + 1650
  const bites: [number, number, number] = [biteAt, biteAt + 1750, biteAt + 3500]
  const returnAt = route.slice(1).map((_, i) => bites[2] + 2850 + 2150 * i)
  const dropAt = returnAt.length ? returnAt.at(-1)! + 1550 : bites[2] + 2150
  return { cuts, knifeAt, cutAt, stabAt, liftAt, passAt, biteAt, bites, returnAt, dropAt, endAt: dropAt + 950 }
}
