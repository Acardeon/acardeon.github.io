import { RANK_TEXT, RU_RANK_TEXT, type GameView, type GamePlayerView } from '../../../shared/game.js'

const alternatives = new Intl.ListFormat('ru', { type: 'disjunction' })

// Use the viewer's legal moves. Matching ranks alone do not account for
// the round limit, neighbours-only rooms or a transfer.
export function mobileHint(game: GameView, player: GamePlayerView, russianRanks: boolean): string {
  const { phase, legal, table } = game
  if (game.result || phase === 'FINISHED') return 'Партия завершена'
  if (phase === 'PAUSED') return 'Партия на паузе'
  if (player.out || player.technical) return 'Вы вышли из партии'
  if (phase === 'DEALING') return 'Раздаём карты'
  if (game.voting) {
    const active = game.players.filter(p => !p.out)
    return 'Отбой · ' + active.filter(p => p.passed).length + ' из ' + active.length + ' подтвердили'
  }
  if (game.collecting) return 'Защитник забирает карты'
  if (legal.pass && !legal.throw.length) return phase === 'TAKING' ? 'Нажмите «Пас»' : 'Нажмите «Бито»'
  if (legal.challenge) return 'Можно оспорить карту защиты'
  if (phase === 'ROUND_RESOLUTION') return 'Бито'
  if (legal.attack.length) return 'Ваш ход. Выберите карту для атаки'
  if (phase === 'ATTACK') return 'Ждём карту атакующего'
  if (legal.transfer?.length) return 'Переведите ход, отбейтесь или возьмите карты'
  if (legal.bluff) return 'В «Шулерах» можно отбиться любой картой'
  if (legal.take) return Object.values(legal.defend).some(ids => ids.length)
    ? 'Побейте карту или заберите карты' : 'Нечем побить. Заберите карты'
  if (game.defenderId === player.id) {
    if (phase === 'TAKING') return 'Ждём, пока остальные подкинут'
    return table.some(pair => !pair.defense) ? 'Противник атакует' : 'Всё побито. Ждём остальных'
  }
  if (legal.throw.length) {
    const labels = russianRanks ? RU_RANK_TEXT : RANK_TEXT
    const ranks = new Set(game.hand.filter(c => legal.throw.includes(c.id)).map(c => c.rank))
    const names = [...ranks].sort((a,b) => a-b).map(r => labels[r])
    return 'Можно подкинуть ' + alternatives.format(names)
  }
  if (phase === 'DEFENSE' && table.some(pair => !pair.defense)) return 'Противник отбивается'
  if (player.neighborBlocked) return 'Подкидывают только соседи'
  if (player.passed) return 'Ход подтверждён. Ждём остальных'
  if (table.length >= game.attackLimit) return 'Достигнут лимит карт на столе'
  if (phase === 'DEFENSE' || phase === 'TAKING') return 'Нет карт для подкидывания'
  return 'Ждём следующего хода'
}
