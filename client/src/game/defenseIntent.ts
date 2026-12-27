import { canCover, type CardId, type GameView } from '../../../shared/game.js'

// A bot's opening packet is revealed one card at a time. These options
// are for aiming only. Never send these locally computed moves to the server.
export function defenseInput(game: GameView, self: string, visible: GameView['table']) {
  if (game.phase !== 'ATTACK' || game.defenderId !== self || !visible.length ||
      !game.players.some(player => player.id === game.attackerId && player.bot)) return game
  const defend: GameView['legal']['defend'] = {}
  for (const { attack, defense } of visible) {
    if (defense) continue
    const cards = game.hand.filter(card => canCover(attack, card, game.trump))
    if (cards.length) defend[attack.id] = cards.map(card => card.id)
  }
  return { ...game, legal: { ...game.legal, defend, take: true } }
}

export function canDefend(game: GameView, card: CardId, target: CardId) {
  return game.legal.take && (game.legal.bluff || !!game.legal.defend[target]?.includes(card)) &&
    game.table.some(pair => pair.attack.id === target && !pair.defense) && game.hand.some(c => c.id === card)
}

// One immutable pair per gesture. React can deliver another layout pass,
// or a second attack, before the original request is acknowledged.
export class DefenseIntent {
  private submitted = false
  private readonly gameId: string
  private readonly round: number
  private readonly attacker: string
  private readonly defender: string
  private finish!: (ok: boolean) => void
  readonly result = new Promise<boolean>(resolve => { this.finish = resolve })

  constructor(game: GameView, readonly card: CardId, readonly target: CardId) {
    this.gameId = game.id
    this.round = game.round
    this.attacker = game.attackerId
    this.defender = game.defenderId
  }

  update(game: GameView, self: string, connected: boolean, send: (card: CardId, target: CardId) => Promise<boolean>) {
    if (this.submitted) return
    const same = connected && game.id === this.gameId && game.round === this.round &&
      game.attackerId === this.attacker && game.defenderId === this.defender && self === this.defender &&
      game.players.some(player => player.id === self && !player.out && !player.technical)
    if (same && game.phase === 'ATTACK' && canDefend(defenseInput(game, self, game.table), this.card, this.target)) return
    this.submitted = true
    if (!same || game.phase !== 'DEFENSE' || !canDefend(game, this.card, this.target)) {
      this.finish(false)
      return
    }
    void send(this.card, this.target).then(this.finish, () => this.finish(false))
  }
}
