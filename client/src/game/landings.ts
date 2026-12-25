import type { CardId, GameCue } from '../../../shared/game.js'

// A snapshot changes the rules immediately. Only the renderer knows when
// the corresponding card has actually finished moving on this client.
export function isPlacement(cue: GameCue) {
  return ['attack', 'throw', 'defend', 'transfer'].includes(cue.kind)
}

export class Landings {
  private packets = new Map<CardId, GameCue>()

  constructor(
    private changed: (airborne: ReadonlySet<CardId>) => void,
    private impact: (cue: GameCue) => void,
  ) {}

  start(ids: CardId[], cue: GameCue) {
    if (!ids.length) return
    for (const id of ids) this.packets.set(id, cue)
    this.changed(new Set(this.packets.keys()))
  }

  // A player can throw several cards together. Play one tap per packet,
  // even when different frames or individual 2D animations finish it.
  settle(flying: ReadonlySet<CardId>) {
    if (!this.packets.size) return
    const landed = new Set<GameCue>()
    for (const [id, cue] of this.packets) {
      if (flying.has(id)) continue
      this.packets.delete(id)
      landed.add(cue)
    }
    if (!landed.size) return
    this.changed(new Set(this.packets.keys()))
    const waiting = new Set(this.packets.values())
    for (const cue of landed) if (!waiting.has(cue)) this.impact(cue)
  }

  clear() {
    if (!this.packets.size) return
    this.packets.clear()
    this.changed(new Set())
  }
}
