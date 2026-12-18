const byCount: Record<number, string[]> = {
  1: ['self'],
  2: ['self', 'top'],
  3: ['self', 'top-left', 'top-right'],
  4: ['self', 'mid-left', 'top', 'mid-right'],
  5: ['self', 'bottom-left', 'top-left', 'top-right', 'bottom-right'],
  6: ['self', 'bottom-left', 'top-left', 'top', 'top-right', 'bottom-right'],
}

export function positionedSeats<T extends { id: string }>(players: T[], viewerId: string) {
  const index = players.findIndex(player => player.id === viewerId)
  const circle = index === -1 ? players : [...players.slice(index), ...players.slice(0, index)]
  return circle.map((player, index) => ({ player, position: byCount[circle.length][index] }))
}
