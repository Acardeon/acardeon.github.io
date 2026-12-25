import { YARD_PLACES, yardChairs, yardSlots } from '../../../../shared/game.js'
export { assignModels as cast } from '../../../../shared/game.js'

// Looking down on the table, +Z is the near bench, +X the right one.
export function seats(count: number) {
  const benches =
    count === 2
      ? [1, 0, 1, 0]
      : count === 3
        ? [1, 1, 1, 0]
        : count === 4
          ? [1, 1, 1, 1]
          : count === 5
            ? [2, 1, 1, 1]
            : [2, 1, 2, 1]
  return benches.flatMap((n, i) =>
    Array.from({ length: n }, (_, j) => {
      const angle = (-Math.PI * i) / 2
      const offset = n === 2 ? (j === 0 ? 0.32 : -0.32) : 0
      const sin = Math.round(Math.sin(angle)),
        cos = Math.round(Math.cos(angle))
      const x = 0.9 * sin + offset * cos || 0
      const z = 0.9 * cos - offset * sin || 0
      return { x, z, angle, yaw: Math.atan2(x, z) }
    })
  )
}

// The same four clockwise slot IDs are used for swapping in both layouts.
export function compartmentSeats() {
  return [1, -1, -1, 1].map((side, i) => {
    const x = side * 0.465
    const z = i < 2 ? 0.9 : -0.9
    const restDepth = i === 0 || i === 2 ? 0.247 : 0.39
    return { x, z, angle: i < 2 ? 0 : -Math.PI, yaw: Math.atan2(x, z), train: true, restDepth }
  })
}

// In the yards four players always get a whole side each. At other counts keep the
// original chairs (including gaps) so a fifth arrival restores the layout.
type SeatPoint = ReturnType<typeof seats>[number] & { train?: boolean; restDepth?: number }
export function seatPlan(players: { chair?: number }[], train = false): SeatPoint[] {
  if (players.length === 4 || (train && players.length < 4)) {
    const sides = yardSlots(players, train)
    const points = train ? compartmentSeats() : seats(4)
    return yardChairs(players).map((chair) => points[sides.indexOf(chair)])
  }
  const fixed = seats(YARD_PLACES)
  if (players.length && players.every((p) => p.chair !== undefined && fixed[p.chair])) {
    return players.map((p) => fixed[p.chair!])
  }
  return seats(players.length).slice(0, players.length)
}

// Give the close-up a short hold even at the fastest card speed.
export const finaleTime = (speed: number, epaulettes = false) =>
  (epaulettes ? 6600 : 5500) / Math.max(0.88, Math.min(speed, 1.25))

// x, z and rotation about the normal in the viewer's table coordinates.
// Leave the outside rim for resting hands, including diagonal benches.
export const piles = {
  deck: [-0.444, 0.006, -3],
  trump: [-0.436, -0.131, 3],
  discard: [0.437, 0.033, 3],
} as const
