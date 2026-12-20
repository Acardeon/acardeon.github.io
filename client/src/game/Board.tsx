import { useEffect, useRef, useState } from 'react'
import type { CSSProperties, MouseEvent } from 'react'
import { TrumpProof } from './TrumpProof.js'
import { CardTransfers } from './CardTransfers.js'
import { Flights } from './Flights.js'
import { useCardDrag } from './useCardDrag.js'
import { fanSlot, highlightedCards, sortHand } from './hand.js'
import { useReducedMotion, motion } from 'framer-motion'
import {
  ArrowDownUp, ArrowLeft, ArrowRight, Bot, Check, ChevronLeft, ChevronRight, Clock3, Eye, Flag, Hand,
  Hourglass, Layers3, LogOut, Pause, Play, RotateCcw, Shield, Swords, WifiOff, X,
} from 'lucide-react'
import { RU_RANK_TEXT, RANK_TEXT, SUIT_NAME } from '../../../shared/game.js'
import type { Card, CardId, CardPair, GamePlayerView, GameView, RoomView } from '../../../shared/game.js'
import { ReactionAvatar } from './ReactionAvatar.js'
import { mobileHint } from './mobileHint.js'
import { canEndSolo, endSolo } from '../components/DurakBar.js'
import { Chat } from '../components/Chat.js'
import { actionMeta, request } from '../services/realtime.js'
import { useLive } from '../stores/live.js'
import { useSettings } from '../stores/settings.js'
import { CardBack, CardFace, SuitMark } from './CardFace.js'
import { positionedSeats } from './positions.js'

const cardName = (card: Card) => (useSettings.getState().russianRanks ? RU_RANK_TEXT : RANK_TEXT)[card.rank] + ', ' + SUIT_NAME[card.suit]

export function useClock(active: boolean): number {
  const offset = useLive(state => state.clockOffset)
  const [, setNow] = useState(Date.now)
  useEffect(() => {
    if (!active) return
    const interval = window.setInterval(() => setNow(Date.now()), 250)
    return () => window.clearInterval(interval)
  }, [active])
  return Date.now() + offset
}

function role(player: GamePlayerView, game: GameView): string {
  if (player.technical) return 'Тех. поражение'
  if (player.out) return 'Вышел из игры'
  if (!player.online) return 'Отключён'
  if (game.phase === 'DEALING') return game.proof && player.id === game.attackerId ? 'Первый ход' : 'Раздача'
  if (game.voting && player.passed) return 'Отбой ✓'
  if (game.phase === 'PAUSED') return 'Ожидает'
  if (game.collecting) return game.defenderId === player.id ? 'Забирает карты' : 'Ожидает'
  if (game.phase === 'ROUND_RESOLUTION') return game.defenderId === player.id ? 'Бито' : 'Ожидает'
  if (player.passed) return 'Пас'
  if (game.defenderId === player.id) return game.phase === 'TAKING' ? 'Взял карты' : game.phase === 'ATTACK' ? 'Защита' : 'Отбивается'
  if (game.attackerId === player.id && game.phase !== 'TAKING') return 'Атакует'
  return game.phase === 'ATTACK' || player.neighborBlocked ? 'Ожидает' : 'Подкидывает'
}

function PlayerSeat({ player, game, position, myself, seconds, phone = false }: {
  player: GamePlayerView; game: GameView; position: string; myself: boolean; seconds: number | null; phone?: boolean
}) {
  const back = useSettings(state => state.back)
  const status = role(player, game)
  const job = phone && status === 'Подкидывает' && (game.table.length >= game.attackLimit || (myself && !game.legal.throw.length))
    ? 'Ожидает' : status
  const turn = game.phase === 'ATTACK' && player.id === game.attackerId
    || game.phase === 'DEFENSE' && player.id === game.defenderId && game.table.some(pair => !pair.defense)
  const tone = player.out || !player.online ? 'away' : game.attackerId === player.id ? 'attack'
    : game.defenderId === player.id ? 'defend' : 'normal'

  return <motion.div layout className={`table-seat seat--${position} tone--${tone}`}
    data-bot={phone && player.bot || undefined}
    data-seat-id={player.id} initial={{ opacity: 0 }} animate={{ opacity: player.online ? 1 : .68 }}>
    {!myself && player.cards > 0 && <div className="mini-hand" aria-hidden="true">
      {Array.from({ length: Math.min(player.cards, 6) }, (_, index) =>
        <span key={index} style={{ '--mini-angle': (index - (Math.min(player.cards, 6) - 1) / 2) * 6 + 'deg' } as CSSProperties}><CardBack theme={back} /></span>)}
    </div>}
    <div className="table-profile">
      <ReactionAvatar player={player} gameId={game.id} key={game.id} />
      <div className="table-profile-text">
        <strong title={player.name}>{player.name}{myself && <small> · Вы</small>}
          {player.bot && <Bot className="bot-mark" aria-label="Игровой бот" size={12} />}</strong>
        <motion.span key={job} initial={{ opacity: 0 }} animate={{ opacity: 1 }}>{job}</motion.span>
      </div>
      <span className="card-count" aria-label={`Карт на руке: ${player.cards}`}>{player.cards}</span>
      {turn && seconds !== null && <span className="seat-timer" role="timer" aria-label="Время на ход">{seconds} с</span>}
    </div>
  </motion.div>
}

function CardPairView({ pair, highlight, selected, onTarget, challenge }: {
  challenge?: (id: CardId) => void
  pair: CardPair; highlight: boolean; selected: boolean; onTarget: (target: CardId) => void
}) {
  return <motion.div className={`table-pair ${selected ? 'table-pair--selected' : ''}`}
    layout="position" data-target={pair.attack.id}>
    <button type="button" disabled={Boolean(pair.defense)} data-played={pair.attack.id}
      className={`table-card table-card--attack ${highlight ? 'table-card--available' : ''}`}
      onClick={() => onTarget(pair.attack.id)} aria-label={'Покрыть ' + cardName(pair.attack)}>
      <CardFace card={pair.attack} />
    </button>
    {pair.defense && <button type="button" disabled={!challenge} data-played={pair.defense.id}
      aria-label={(challenge ? 'Оспорить ' : 'Защита ') + cardName(pair.defense)}
      title={challenge ? 'Оспорить карту защиты' : undefined}
      onClick={() => challenge?.(pair.defense!.id)} className="table-card table-card--defense">
      <CardFace card={pair.defense} />
    </button>}
  </motion.div>
}

function Piles({ game }: { game: GameView }) {
  const back = useSettings(state => state.back)
  return <>
    <div className="table-pile table-pile--deck" aria-label={`Колода: ${game.deckCount} карт`}>
      <div className={game.deckCount === 1 ? "pile-cards last-trump" : "pile-cards"}>
        {game.trumpCard && <div className="trump-card" title={'Открытый козырь: ' + cardName(game.trumpCard)}>
          <CardFace card={game.trumpCard} trumpIndicator />
        </div>}
        <div className={`stack-card ${game.deckCount ? '' : 'stack-card--empty'}`}>
          {game.deckCount > 1 ? <CardBack theme={back} /> : game.deckCount === 0 ? <SuitMark suit={game.trump} /> : null}
        </div>
      </div>
      <span>Колода <b>{game.deckCount}</b></span>
    </div>
    <div className="table-pile table-pile--discard" aria-label={`Отбой: ${game.discardCount} карт`}>
      <div className={`stack-card ${game.discardCount ? '' : 'stack-card--empty'}`}>
        {game.discardCount ? <CardBack theme={back} /> : <Layers3 size={21} />}
      </div>
      <span>Отбой <b>{game.discardCount}</b></span>
    </div>
  </>
}

export function Paused({ game, room, self, now }: { game: Pick<GameView, 'pause'> & { players: { id: string; name: string }[] }; room: RoomView; self: string; now: number }) {
  if (!game.pause) return null
  const seconds = Math.max(0, Math.ceil((game.pause.deadline - now) / 1000))
  const missing = game.players.filter(player => game.pause?.waitingFor.includes(player.id))
  return <div className="pause-overlay">
    <section className="pause-card panel" aria-label="Партия приостановлена">
      <span className="pause-symbol"><Pause size={22} /></span>
      <h2>Партия на паузе</h2>
      <p>Ждём переподключения: {missing.map(player => player.name).join(', ')}.</p>
      {seconds > 0 ? <span className="status-chip"><Hourglass size={16} /> {Math.floor(seconds / 60)}:{String(seconds % 60).padStart(2, '0')}</span>
        : room.hostId === self ? <div className="pause-actions">
          <button className="button primary" onClick={() => void request('game:pauseControl', { command: 'wait' })}><Play size={16} /> Продолжить ожидание</button>
          {missing.map(player => <button className="button secondary" key={player.id} onClick={() => {
            if (window.confirm(`Засчитать игроку «${player.name}» техническое поражение?`)) {
              void request('game:pauseControl', { command: 'kick', playerId: player.id })
            }
          }}>Исключить {player.name}</button>)}
          <button className="button ghost danger" onClick={() => {
            if (window.confirm('Завершить партию досрочно?')) void request('game:pauseControl', { command: 'finish' })
          }}>Завершить партию</button>
        </div> : <p className="muted">Владелец комнаты выбирает, как продолжить.</p>}
    </section>
  </div>
}

export function Board({ room, game, self, phone = false }: { room: RoomView; game: GameView; self: string; phone?: boolean }) {
  const prefs = useSettings()
  const connected = useLive(state => state.connected)
  const report = useLive(state => state.report)
  const now = useClock(game.deadline !== null || game.pause !== null)
  const seconds = game.deadline === null ? null : Math.max(0, Math.ceil((game.deadline - now) / 1000))
  const [selected, setSelected] = useState<CardId[]>([])
  const [target, setTarget] = useState<CardId | null>(null)
  const [order, setOrder] = useState<CardId[]>([])
  const [busy, setBusy] = useState(false)
  const handScroll = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (connected && game.phase !== 'PAUSED') return
    setSelected([])
    setTarget(null)
  }, [connected, game.phase])

  const hand = game.hand
  const handById = new Map(hand.map(card => [card.id, card]))
  const roomMember = room.members.find(member => member.id === self)
  const localSeat = roomMember?.seat === 'player' ? game.players.find(player => player.id === self) : undefined
  const waiting = !connected || busy || game.phase === 'DEALING' || game.phase === 'ROUND_RESOLUTION' || game.phase === 'FINISHED' || game.phase === 'PAUSED' || !localSeat || localSeat.out
  const canAttack = game.legal.attack.length > 0
  const canThrow = game.legal.throw.length > 0
  const chosen = selected.filter(id => handById.has(id))
  const activeTarget = target && game.table.some(pair => pair.attack.id === target && !pair.defense) ? target : null
  const handOrder = [...order.filter(id => handById.has(id)), ...hand.filter(card => !order.includes(card.id)).map(card => card.id)]
  const ordered = sortHand(handOrder.map(id => handById.get(id)!), game.trump, prefs.sort)
  const legal = highlightedCards(game, activeTarget, chosen)
  const defending = game.phase === 'DEFENSE' && game.defenderId === self
  const capacity = game.attackLimit - game.table.length

  const reduced = useReducedMotion()
  const batch = useLive(state => state.batch)

  function moveCard(id: CardId, beforeOrAfter: CardId) {
    if (id === beforeOrAfter) return
    if ((handById.get(id)?.suit === game.trump) !== (handById.get(beforeOrAfter)?.suit === game.trump)) {
      report('Козыри всегда справа. Перемещайте карты внутри своей группы.')
      return
    }
    const current = ordered.map(card => card.id)
    const index = current.indexOf(beforeOrAfter)
    const result = current.filter(cardId => cardId !== id)
    result.splice(index, 0, id)
    prefs.patch({ sort: 'free' })
    setOrder(result)
  }

  async function playCards(ids: CardId[], cover?: CardId) {
    if (waiting || !ids.length) return false
    setBusy(true)
    const meta = actionMeta(game)
    try {
      const reply = cover ? await request('game:defend', { ...meta, card: ids[0], target: cover })
        : canAttack ? await request('game:attack', { ...meta, cards: ids })
          : await request('game:throw', { ...meta, cards: ids })
      if (reply.ok) {
        setSelected([])
        setTarget(null)
      }
      return reply.ok
    } finally {
      setBusy(false)
    }
  }

  function select(card: Card, event: MouseEvent<HTMLButtonElement>) {
    if (drag.suppressClick.current && event.detail !== 0) {
      event.preventDefault()
      return
    }
    if (waiting) return
    if (activeTarget && (game.legal.bluff || game.legal.defend[activeTarget]?.includes(card.id))) {
      void playCards([card.id], activeTarget)
      return
    }
    if (chosen.includes(card.id)) {
      setSelected(chosen.filter(id => id !== card.id))
      return
    }
    if ((canAttack && game.legal.attack.includes(card.id)) || (canThrow && legal.has(card.id))) {
      const matched = chosen.filter(id => legal.has(id) && (!canAttack || handById.get(id)?.rank === card.rank))
      if (matched.length >= capacity) {
        report('Больше карт в этом раунде не поместится.')
        return
      }
      setSelected([...matched, card.id])
    } else if (game.legal.bluff || legal.has(card.id)) {
      setSelected([card.id])
    }
  }

  function chooseTarget(id: CardId) {
    if (waiting || !game.legal.take) return
    const options = game.legal.defend[id] ?? []
    if (!game.legal.bluff && !options.length) {
      report('В вашей руке нет карты для покрытия этой атаки.')
      return
    }
    if (chosen[0] && (game.legal.bluff || options.includes(chosen[0]))) void playCards([chosen[0]], id)
    else setTarget(activeTarget === id ? null : id)
  }

  async function special(kind: 'game:challenge' | 'game:transfer', card: CardId) {
    if (busy || !connected) return false
    setBusy(true)
    try {
      const result = await request(kind, { ...actionMeta(game), card })
      if (result.ok) {
        setTarget(null)
        setSelected([])
      }
      return result.ok
    } finally { setBusy(false) }
  }

  async function confirmMove(kind: 'game:take' | 'game:pass') {
    if (waiting) return
    setBusy(true)
    const reply = await request(kind, actionMeta(game))
    if (reply.ok) {
      setSelected([])
      setTarget(null)
    }
    setBusy(false)
  }

  const visible = ordered.length
  const [overflow, setOverflow] = useState(false)
  useEffect(() => {
    const node = handScroll.current
    if (!node) return
    const update = () => {
      const area = node.parentElement!
      const fan = node.firstElementChild!
      const css = getComputedStyle(node)
      setOverflow(fan.getBoundingClientRect().width + parseFloat(css.paddingLeft) + parseFloat(css.paddingRight) > area.clientWidth + 4)
    }
    update()
    const observer = new ResizeObserver(update)
    observer.observe(node.parentElement!)
    observer.observe(node.firstElementChild!)
    return () => observer.disconnect()
  }, [visible, prefs.scale])
  const selectedCardIndex = ordered.findIndex(card => card.id === chosen[0])
  const layoutKey = ordered.map(c => c.id).join()
  const styles = {
    '--rows': Math.max(1, Math.ceil(visible / 12)),
    '--columns': Math.ceil(visible / Math.max(1, Math.ceil(visible / 12))),
    '--card-scale': prefs.scale / 100,
    '--hand-overlap': 'var(--fan-spacing)',
    '--fan-spacing': visible >= 18 ? '-.79' : visible >= 12 ? '-.65' : visible >= 8 ? '-.48' : visible >= 6 ? '-.26' : '-.18',
  } as CSSProperties
  const transfer = (card: CardId) => special('game:transfer', card)
  const drag = useCardDrag(game, waiting, connected, activeTarget, moveCard, playCards, transfer)
  const canTransfer = !!game.legal.transfer?.length
  const toTransfer = drag.id ?? chosen[0]
  const voters = game.players.filter(p => !p.out)
  const approved = voters.filter(p => p.passed).length
  const focusIndex = ordered.findIndex(c => c.id === drag.focus)
  const showHints = !phone || prefs.mobileTextHints
  const selfHint = !showHints ? null : phone && localSeat
    ? connected ? mobileHint(game, localSeat, prefs.russianRanks) : 'Восстанавливаем соединение…'
    : game.phase === 'DEALING' ? 'Раздаём карты'
    : game.voting ? `Отбой · ${approved} из ${voters.length} подтвердили`
    : game.collecting ? 'Последнее подкидывание'
    : game.legal.challenge ? 'Нажмите на неверную карту защиты'
    : game.legal.transfer?.length ? 'Выберите карту для перевода или защиты'
    : game.legal.bluff ? 'В режиме «Шулеры» можно отбиться любой картой'
    : game.phase === 'ROUND_RESOLUTION' ? 'Бито' : game.result ? 'Партия завершена' : localSeat?.out ? 'Вы вышли из партии'
    : canAttack ? 'Выберите карты для атаки'
      : game.legal.take ? 'Выберите карту в руке и цель на столе'
        : defending ? 'Всё побито. Ждём остальных'
        : canThrow ? 'Выберите карты, чтобы подкинуть'
          : 'Ожидайте хода других игроков'

  return <main className="game-main durak-main" data-phase={game.phase} style={styles}>
    {!phone && <div className="game-toolbar">
      <div><h1>{room.settings.name}</h1><span className="status-chip code-chip">{room.code}</span></div>
      <div className="game-toolbar-right">
        <span className="status-chip">Раунд {game.round} · {game.table.length}/{game.attackLimit}</span>
        <span className={`status-chip trump-indicator trump--${game.trump}`}><SuitMark suit={game.trump} /> Козырь · {SUIT_NAME[game.trump]}</span>
        {seconds !== null && <span className={`status-chip timer-chip ${seconds <= 5 ? 'timer-chip--low' : ''}`} role="timer" aria-label="Время на ход"><Clock3 size={15} /> {seconds} с</span>}
        {!game.result && canEndSolo(room, self) &&
          <button type="button" className="button ghost end-tournament" onClick={() => endSolo(game)}><Flag size={14} />Завершить</button>}
        {roomMember?.seat === 'spectator' && <button className="icon-button" title="Выйти из комнаты"
          aria-label="Выйти из комнаты" onClick={() => void request('room:leave', {})}><LogOut size={18} /></button>}
      </div>
    </div>}
    <div className="game-workspace">
        <div className="game-core">
          <div className={`felt felt--${prefs.table}`} data-table-drop>
            <div className="felt-ring" />
            <div className="table-seats">
              {positionedSeats(game.players, self).map(({ player, position }) => player.id !== localSeat?.id &&
                <PlayerSeat key={player.id} player={player} position={position} game={game}
                  myself={false} seconds={seconds} phone={phone} />)}
            </div>
            <Piles game={game} />
            <div className={`table-center ${game.table.length ? 'table-center--cards' : ''}`}>
              {game.phase === 'DEALING' ? game.proof && <TrumpProof proof={game.proof} playerId={game.attackerId} self={self} />
              : game.table.length ? <div className={`table-pairs pairs--${game.table.length + Number(canTransfer)}`} aria-label="Карты на столе">
                {game.table.map(pair => <CardPairView key={pair.attack.id} pair={pair} selected={(drag.target ?? activeTarget) === pair.attack.id}
                  challenge={game.legal.challenge && !busy && connected ? id => void special('game:challenge', id) : undefined}
                  highlight={drag.target === pair.attack.id || (prefs.hints && !drag.id && Boolean(chosen[0] && game.legal.defend[pair.attack.id]?.includes(chosen[0])))}
                  onTarget={chooseTarget} />)}
                {canTransfer && <button type="button" data-transfer-slot aria-label="Перевод на следующего игрока"
                  className={`transfer-slot ${toTransfer && game.legal.transfer?.includes(toTransfer) ? 'transfer-slot--ready' : ''}`}
                  onClick={() => {
                    const id = chosen[0] ?? (game.legal.transfer?.length === 1 ? game.legal.transfer[0] : undefined)
                    if (id && game.legal.transfer?.includes(id)) void transfer(id)
                    else report('Выберите карту того же достоинства для перевода.')
                  }}><ArrowRight aria-hidden="true" /></button>}
              </div> : !game.result && <div className="table-empty">
                <SuitMark suit={game.trump} /><strong>{canAttack ? 'Ваш ход' : 'Ожидание атаки'}</strong>
                {showHints && <span>{canAttack ? 'Выберите карты одного достоинства' : `${game.players.find(player => player.id === game.attackerId)?.name ?? ''} начинает раунд`}</span>}
              </div>}
            </div>
            <Flights self={self} paused={game.phase === 'PAUSED'} />
            {game.phase === 'PAUSED' && <Paused game={game} room={room} self={self} now={now} />}
            {!connected && <div className="table-offline"><WifiOff size={18} /> Соединение потеряно. Выполняется переподключение…</div>}
          </div>
          {localSeat && <div className="round-controls" role="group" aria-label="Действия игрока">
            {(canAttack || canThrow) && <button type="button" className="button primary play-button"
              disabled={waiting || !chosen.length || chosen.length > capacity || chosen.some(card => !legal.has(card))}
              onClick={() => void playCards(chosen)}><Swords size={19} /> {canAttack ? 'Атаковать' : 'Подкинуть'}</button>}
            {!!game.legal.transfer?.length && <button type="button" className="button primary play-button"
              disabled={waiting || chosen.length !== 1 || !game.legal.transfer.includes(chosen[0])}
              onClick={() => void special('game:transfer', chosen[0])}>Перевести</button>}
            <PlayerSeat player={localSeat} position="self" game={game} myself seconds={seconds} phone={phone} />
            {defending && !game.voting && <button type="button" className="button primary take-button"
              title={game.legal.take ? undefined : 'Все карты уже побиты'}
              disabled={waiting || !game.legal.take} onClick={() => void confirmMove('game:take')}><Hand size={19} /> Взять</button>}
            {(game.legal.pass || (game.voting && !localSeat.out)) && <button type="button" className="button pass-button"
              disabled={waiting || !game.legal.pass}
              onTouchEnd={event => {
                // A just-mounted button can lose the synthesized click while the last card is landing.
                if (!event.cancelable || event.touches.length || event.currentTarget.disabled) return
                const finger = event.changedTouches[0]
                if (!finger || !event.currentTarget.contains(document.elementFromPoint(finger.clientX, finger.clientY))) return
                event.preventDefault()
                void confirmMove('game:pass')
              }}
              onClick={() => void confirmMove('game:pass')}>
              {game.phase === 'TAKING' ? <X size={19} /> : <Shield size={19} />} {game.voting ? 'Отбой' : game.phase === 'TAKING' ? 'Пас' : 'Бито'}
            </button>}
          </div>}
          <div className="hand-tray">
            <div className="hand-toolbar">
              {(!phone || !localSeat) && <span>{roomMember?.seat === 'spectator' ? <><Eye size={17} /> Режим зрителя</> : <><Layers3 size={17} /> Ваша рука <b>{visible}</b></>}</span>}
              {phone ? <div className="phone-status muted">
                {localSeat && selfHint && <span className="hand-hint" role="status">{selfHint}</span>}
                {!showHints && game.phase === 'ROUND_RESOLUTION' && !game.collecting && <span role="status">Бито</span>}
                {seconds !== null && (game.phase === 'TAKING' || (game.phase === 'DEFENSE' && game.table.every(pair => pair.defense))) &&
                  <span role="timer">{seconds} с</span>}
              </div> : localSeat && selfHint && <span className="hand-hint muted" role="status">{selfHint}</span>}
              {localSeat && visible > 0 && <div className="hand-options">
                {selectedCardIndex > 0 && <button type="button" className="icon-button"
                  aria-label="Передвинуть карту влево" onClick={() => moveCard(chosen[0], ordered[selectedCardIndex - 1].id)}><ArrowLeft size={15} /></button>}
                {selectedCardIndex >= 0 && selectedCardIndex < visible - 1 && <button type="button" className="icon-button"
                  aria-label="Передвинуть карту вправо" onClick={() => moveCard(chosen[0], ordered[selectedCardIndex + 1].id)}><ArrowRight size={15} /></button>}
                <button type="button" className="button ghost sort-button"
                  aria-label={phone ? 'Сортировка карт: ' + (prefs.sort === 'suit' ? 'по масти' : prefs.sort === 'rank' ? 'по достоинству' : 'вручную') : undefined}
                  onClick={() => {
                  const sort = prefs.sort === 'suit' ? 'rank' : prefs.sort === 'rank' ? 'free' : 'suit'
                  if (sort === 'free') setOrder(ordered.map(card => card.id))
                  prefs.patch({ sort })
                }}><ArrowDownUp size={16} /> {prefs.sort === 'suit' ? 'По масти' : prefs.sort === 'rank' ? 'По достоинству' : 'Сортировать карты'}</button>
              </div>}
            </div>
            {localSeat && <div className="hand-scroll-wrap">
              {overflow && <button type="button" className="icon-button hand-scroll-button" aria-label="Прокрутить карты влево"
                onClick={() => handScroll.current?.scrollBy({ left: -170, behavior: prefs.animated ? 'smooth' : 'instant' })}><ChevronLeft size={19} /></button>}
              <div className="hand-scroll" ref={handScroll}>
                <div className="hand-fan">
                  {ordered.map((card, index) => <motion.button type="button" layout="position" layoutDependency={layoutKey} key={card.id}
                    data-hand-card={card.id} className={`hand-card ${drag.focus === card.id ? 'hand-card--focus' : ''} ${drag.id === card.id ? 'hand-card--gap' : ''} ${chosen.includes(card.id) ? 'hand-card--selected' : ''} ${prefs.hints ? legal.has(card.id) ? 'hand-card--legal' : 'hand-card--dim' : ''}`}
                    style={{ ...fanSlot(index, visible, focusIndex), '--angle': Math.max(-9, Math.min(9, (index - (visible - 1) / 2) * 3)) + 'deg' } as CSSProperties}
                    aria-pressed={chosen.includes(card.id)} aria-label={cardName(card)}
                    onContextMenu={e => e.preventDefault()} onPointerDown={event => drag.start(event, card)} onPointerMove={drag.follow}
                    onPointerUp={event => drag.end(event)} onPointerCancel={event => drag.end(event, true)}
                    onLostPointerCapture={event => drag.end(event, true)}
                    onClick={event => select(card, event)}
                    initial={false}>
                    <CardFace card={card} />
                  </motion.button>)}
                </div>
              </div>
              {overflow && <button type="button" className="icon-button hand-scroll-button" aria-label="Прокрутить карты вправо"
                onClick={() => handScroll.current?.scrollBy({ left: 170, behavior: prefs.animated ? 'smooth' : 'instant' })}><ChevronRight size={19} /></button>}
            </div>}
          </div>
        </div>
      {!phone && room.settings.chat && <Chat messages={room.chat} closedInitially />}
    </div>
    {showHints && game.players.length === 6 && <p className="orientation-hint"><RotateCcw size={14} /> Для шестерых удобнее развернуть экран.</p>}
    <CardTransfers self={self} game={game} batch={batch} speed={prefs.animationSpeed}
      enabled={connected && game.phase !== 'PAUSED' && prefs.animated && !reduced} />
    {drag.preview}
    {localSeat?.passed && <span className="sr-only"><Check size={14} /> Вы подтвердили завершение раунда.</span>}
  </main>
}
