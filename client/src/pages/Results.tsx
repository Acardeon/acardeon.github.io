import { motion } from 'framer-motion'
import { ArrowLeft, Bot, Clock3, RotateCcw, Shield, Trophy } from 'lucide-react'
import { cheaters } from '../../../shared/game.js'
import type { PlayerResult, RoomView } from '../../../shared/game.js'
import { JesterHat } from '../components/JesterHat.js'
import { CardFace } from '../game/CardFace.js'
import { Avatar } from '../components/Avatar.js'
import { request } from '../services/realtime.js'

const status: Record<PlayerResult['status'], string> = {
  out: 'Вышел', fool: 'Дурак', technical: 'Тех. поражение', unfinished: 'Партия прервана',
}

export function Results({ room, self, showLobby, inYard }: { room: RoomView; self: string; showLobby: () => void; inYard?: boolean }) {
  const result = room.game?.result
  if (!result) return null
  const loser = result.players.find(player => player.id === result.foolId)
  const straps = result.epaulettes
  const title = straps ? 'Дурак с погонами' : 'Дурак этой партии'
  const fullInfo = cheaters(room.members)
  const optedIn = room.rematch.includes(self)
  const available = room.members.filter(member => member.seat === 'player' && member.online)
  const answering = available.filter(member => !member.bot)
  const minutes = Math.floor(result.durationMs / 60000)
  const seconds = Math.floor(result.durationMs / 1000) % 60

  const Container = inYard ? 'aside' : 'main'
  return <Container className={inYard ? 'results-main yard-results' : 'results-main'} aria-label="Итоги партии">
    <motion.section className="panel results-panel" initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }}>
      {inYard ? <h1>{loser ? <><span>{loser.name}</span> <small>{title}</small></> : 'Ничья'}</h1> : <>
      {loser ? <div className="fool-portrait">
        <Avatar name={loser.avatar} />
        <JesterHat />
        {straps?.cards.map((card, i) => <span key={card.id} className={'shoulder-six shoulder-six--' + i}>
          <CardFace card={card} />
        </span>)}
      </div> : <span className="result-symbol"><Trophy size={25} /></span>}
      <h1>{loser ? loser.name : result.reason === 'draw' ? 'Ничья' : 'Партия завершена'}</h1>
      <p className="result-detail">{loser ? title : result.reason === 'technical'
        ? 'Зафиксировано техническое поражение' : result.reason === 'aborted' ? 'Партия завершена досрочно' : 'Оставшиеся игроки вышли в одном раунде'}</p>
      </>}
      <div className="result-facts"><span><Clock3 size={17} /> {minutes} мин {seconds} с</span>
        <span><Shield size={17} /> Раундов: {result.rounds}</span>
        <span>Взято карт: {result.players.reduce((total, player) => total + player.takenCards, 0)}</span>
      </div>
      <div className="results-table">
        <table>
          <thead><tr><th>Место</th><th>Игрок</th><th>Итог</th><th>Раунд выхода</th><th>Взято</th><th>Защиты</th><th>Очки</th></tr></thead>
          <tbody>{result.players.map(player => <tr key={player.id} className={player.id === self ? 'result-self' : ''}>
            <td>{player.place ?? '—'}</td>
            <td><div className="result-player"><Avatar name={player.avatar} /> {player.name}
              {player.bot && <Bot size={15} aria-label="Игровой бот" />}</div></td>
            <td>{status[player.status]}</td>
            <td>{player.exitRound ?? '—'}</td><td>{player.takenCards}</td><td>{player.successfulDefenses}</td>
            <td>{player.points}</td>
          </tr>)}</tbody>
        </table>
      </div>
      <div className="result-actions">
        {answering.some(member => member.id === self) && <button type="button" className="button primary"
          disabled={available.length < 2} onClick={() => void request('game:rematch', { ready: !optedIn, acceptCheaters: fullInfo.length ? fullInfo : undefined })}>
          <RotateCcw size={18} /> {optedIn ? 'Отменить реванш' : fullInfo.length ? 'Согласен на реванш с Читером' : 'Реванш'} · {room.rematch.length}/{answering.length}
        </button>}
        <button type="button" className="button secondary" onClick={showLobby}><ArrowLeft size={17} /> Вернуться в лобби</button>
      </div>
    </motion.section>
  </Container>
}
