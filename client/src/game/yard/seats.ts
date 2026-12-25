import { MODELS, type ModelId, type Profile } from '../../../../shared/game.js'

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
      const x = 0.9 * Math.sin(angle) + offset * Math.cos(angle)
      const z = 0.9 * Math.cos(angle) - offset * Math.sin(angle)
      return { x, z, angle, yaw: Math.atan2(x, z) }
    })
  )
}
export function cast(players: Pick<Profile, 'model'>[]): ModelId[] {
  const available = MODELS.filter((id) => !players.some((p) => p.model === id))
  return players.map((p, i) => p.model ?? available.shift() ?? MODELS[i])
}

// Give the close-up a short hold even at the fastest card speed.
export const finaleTime = (speed: number) => 5500 / Math.max(0.88, Math.min(speed, 1.25))

// x, z and rotation about the normal in the viewer's table coordinates.
// Leave the outside rim for resting hands, including diagonal benches.
export const piles = {
  deck: [-0.444, 0.006, -3],
  trump: [-0.436, -0.131, 3],
  discard: [0.437, 0.033, 3],
} as const
