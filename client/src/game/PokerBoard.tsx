import { useState } from 'react'
import type { CSSProperties } from 'react'
import { motion, useReducedMotion } from 'framer-motion'
import { ArrowLeft, Bot, ChevronDown, ChevronUp, History, Clock3, Flag, LogOut, RotateCcw, Trophy, WifiOff } from 'lucide-react'
import type { CardId, RoomView } from '../../../shared/game.js'
import type { PokerMove, PokerPlayerView, PokerView } from '../../../shared/poker.js'
import { STREET_LABEL } from '../../../shared/poker.js'
import { ReactionAvatar } from './ReactionAvatar.js'
import { Chat } from '../components/Chat.js'
import { actionMeta, request } from '../services/realtime.js'
import { useLive } from '../stores/live.js'
import { useSettings } from '../stores/settings.js'
import { Paused, useClock } from './Board.js'
import { CardBack, CardFace, SuitMark } from './CardFace.js'
import { Chip, Chips } from './Chips.js'
import { Flights } from './Flights.js'
import { positionedSeats } from './positions.js'

const number = (n: number) => n.toLocaleString('ru-RU')

function winClass(id:CardId, five?:CardId[], made?:CardId[]) {
  return made?.includes(id) ? 'winning-card made-card' : five?.includes(id) ? 'winning-card' : ''
}

function HandHistory({game}:{game:PokerView}){
  const [open,setOpen]=useState(false)
  return <aside className={'chat panel hand-history'+(open?' chat--open':'')}>
    <button className="chat-toggle" type="button" aria-label="История раздач" aria-expanded={open} onClick={()=>setOpen(!open)}>
      <History size={18}/><strong>История раздач</strong>{open?<ChevronUp size={16}/>:<ChevronDown size={16}/>}
    </button>
    {open&&<div className="chat-log" key={game.history?.[0]?.round}>
      {!game.history?.length && <p className="muted">Здесь появятся итоги раздач.</p>}
      {game.history?.map(h=><article key={h.round}>
        {h.pots.map((pot,i)=><div key={i}>
          <b>№ {h.round} · {number(pot.amount)} ф.</b>
          {pot.winners.map(w=><div key={w.id}><strong>{w.name}</strong> · {pot.label}
            {!!w.five.length && <span className="mini-five">{w.five.map(c=><CardFace key={c.id} card={c} className={w.made.includes(c.id)?'made-card':''}/>)}</span>}
          </div>)}
        </div>)}
      </article>)}
    </div>}
  </aside>
}

function PokerSeat({ player: p, game, position, mine }: {
  player: PokerPlayerView; game: PokerView; position: string; mine: boolean
}) {
  const back = useSettings(state => state.back)
  const turn = p.id === game.actorId && !game.pause
  const winner = game.awards.some(a => a.winners.includes(p.id))
  const status = p.technical ? 'Исключён' : !p.online ? 'Отключён' : turn ? 'Ходит' :
    p.combination ?? (p.place ? `Место ${p.place}` : p.folded ? 'Фолд' : !p.stack ? 'Олл-ин' : p.action || 'Ожидает')
  return <div data-seat-id={p.id} className={`table-seat poker-seat seat--${position} ${turn ? 'is-acting' : ''}
    ${winner ? 'is-winner' : ''} ${p.folded || !p.online || (p.place && !p.cards) ? 'is-away' : ''}`}>
    <div className="bet-anchor">
      {p.bet > 0 && <span key={p.bet} className="player-bet" aria-label={`Ставка ${p.name} · ${p.bet}`}>
        <Chips amount={p.bet} /><b>{number(p.bet)}</b>
      </span>}
    </div>
    {!mine && <div className={`poker-hole ${p.cards && !p.folded ? '' : 'hole-empty'}`}>
      {[0, 1].map(i => <span key={i}>{p.revealed[i] ? <CardFace card={p.revealed[i]} className={winClass(p.revealed[i].id,p.winningCards,p.madeCards)} /> : <CardBack theme={back} />}</span>)}
    </div>}
    <div className="table-profile">
      <ReactionAvatar player={p} gameId={game.id} key={game.id} />
      <div className="table-profile-text">
        <strong title={p.name}>{p.name}{mine && <small> · Вы</small>}
          {p.bot && <Bot className="bot-mark" aria-label="Игровой бот" size={13} />}</strong>
        <span className="poker-balance"><Chip value={100} />{number(p.stack)}</span>
        <span className="poker-action">{status}</span>
      </div>
      {game.dealerId === p.id && <i className="dealer" title="Дилер">D</i>}
      {winner && <Trophy size={18} className="won-chip" />}
    </div>
  </div>
}

function Betting({ game, connected }: { game: PokerView; connected: boolean }) {
  const legal = game.legal!
  const [amount, setAmount] = useState(String(legal.minRaiseTo ?? 0))
  const [busy, setBusy] = useState(false)
  const to = Number(amount)
  const min = legal.minRaiseTo
  const max = legal.maxRaiseTo
  const valid = min !== null && Number.isInteger(to) && to >= min && to <= max
  const disabled = busy || !connected
  const play = async (move: PokerMove) => {
    if (disabled) return
    setBusy(true)
    try { await request('poker:move', { ...actionMeta(game), move }) }
    finally { setBusy(false) }
  }
  const cap = (n: number) => Math.min(max, Math.max(min ?? 0, Math.round(n)))
  const potRaise = (ratio: number) => cap(game.currentBet + (game.pot + legal.call) * ratio)
  // Equal track segments keep nearby preflop sizes distinct even with a deep stack.
  const presets = [
    {label:'Мин.',n:min??0}, {label:'2 ББ',n:game.bigBlind*2},
    {label:'½ банка',n:potRaise(.5)}, {label:'Банк',n:potRaise(1)}, {label:'Олл-ин',n:max}
  ].filter(({n})=>n>=(min??0)&&n<=max)
  const stops = Array.from(new Set(presets.map(x=>x.n))).sort((a,b)=>a-b)
  const end=(stops.length-1)*100
  const pos=(n:number)=>{
    const i=stops.findIndex(x=>x>=n)
    return i<=0?0:100*(i-1+(n-stops[i-1])/(stops[i]-stops[i-1]))
  }
  function slide(t:number){
    const i=Math.floor(t/100), f=t/100-i
    const snapped=f<.105?0:f>.895?1:f
    setAmount(String(cap(stops[i]+((stops[i+1]??max)-stops[i])*snapped)))
  }
  return <div className="betting">
    {min !== null && min !== max && <div className="bet-sizing">
      <div className="bet-presets">
        {stops.map(n=><button type="button" className="button secondary" key={n} aria-pressed={to===n}
          onClick={()=>setAmount(String(n))}>{n===max?'Олл-ин':n===2*game.bigBlind?'2 ББ':presets.find(p=>p.n===n)?.label}</button>)}
      </div>
      <div className="raise-track">
        <input type="range" min={0} max={end} step="any" value={pos(cap(to))} aria-label="Размер ставки" aria-valuetext={number(cap(to))}
          onKeyDown={e=>{
            const step=['ArrowLeft','ArrowDown'].includes(e.key)?-1:['ArrowRight','ArrowUp'].includes(e.key)?1:0
            if(step){e.preventDefault();setAmount(String(cap(to+step)))}
          }} onChange={event => slide(Number(event.target.value))} />
        <div>{stops.map((n,i)=><i key={n} data-active={to===n} style={{left:100*i/(stops.length-1)+'%'}}/>)}</div>
      </div>
      <input type="number" step={1} min={min} max={max} inputMode="numeric" aria-label="Ставка до" value={amount}
        onChange={event => setAmount(event.target.value)} aria-invalid={!valid} />
    </div>}
    <div className="bet-actions">
      <button className="button secondary danger" disabled={disabled} onClick={() => void play({ kind: 'fold' })}>Фолд</button>
      <button className="button secondary call" disabled={disabled} onClick={() => void play({ kind: legal.call ? 'call' : 'check' })}>
        {legal.call ? 'Колл ' + number(legal.call) : 'Чек'}
      </button>
      {min !== null && <button className="button primary" disabled={!valid || disabled}
        onClick={() => void play({ kind: 'raise', to })}>
        {valid ? (to === max ? 'Олл-ин ' : game.currentBet ? 'Рейз до ' : 'Ставка ') + number(to) : `${min}–${max}`}
      </button>}
    </div>
  </div>
}

function PokerResults({ room, game, self, showLobby }: {
  room: RoomView; game: PokerView; self: string; showLobby: () => void
}) {
  const result = game.result!
  const players = result.players.slice().sort((a, b) => (a.place ?? 0) - (b.place ?? 0) || b.stack - a.stack)
  const opting = room.rematch.includes(self)
  const here = room.members.filter(m => m.online && m.seat === 'player')
  return <motion.div className="panel tournament-results" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}>
    <div>
      <h2><Trophy size={20} /> {result.reason === 'winner' ? 'Победитель — ' + players[0].name : 'Турнир завершён досрочно'}</h2>
      <p className="muted">{result.hands} разд. · {Math.floor(result.durationMs / 60000)} мин {Math.floor(result.durationMs / 1000) % 60} с</p>
    </div>
    <div className="tournament-places">
      {players.map(p => <span key={p.id} className={p.id === self ? 'positive' : ''}>{p.place ? p.place + '. ' : ''}{p.name} · {number(p.stack)}</span>)}
    </div>
    <div className="result-actions">
      {here.some(p => p.id === self) && <button className="button primary" disabled={here.length < 2}
        onClick={() => void request('game:rematch', { ready: !opting })}>
        <RotateCcw size={17} />{opting ? 'Отменить реванш' : 'Реванш'} · {room.rematch.length}/{here.filter(m => !m.bot).length}
      </button>}
      <button className="button secondary" onClick={showLobby}><ArrowLeft size={17} /> Вернуться в лобби</button>
    </div>
  </motion.div>
}

export function PokerBoard({ room, game, self, showLobby }: {
  room: RoomView; game: PokerView; self: string; showLobby: () => void
}) {
  const prefs = useSettings()
  const reduce = useReducedMotion()
  const animate = prefs.animated && !reduce
  const connected = useLive(state => state.connected)
  const now = useClock(game.pause?.deadline ?? game.deadline)
  const seconds = game.deadline === null ? null : Math.max(0, Math.ceil((game.deadline - now) / 1000))
  const [preview, setPreview] = useState<{ key: string; pinned: boolean } | null>(null)
  const streetKey = game.round + '-' + game.phase
  const inspect = Boolean(game.combination && !game.awards.length && !game.pause && !game.result)
  const previewing = inspect && preview?.key === streetKey
  const winning = game.players.flatMap(p => p.winningCards ?? [])
  const made = game.players.flatMap(p => p.madeCards ?? [])
  const highlight = (id: CardId) => winning.includes(id) ? winClass(id,winning,made)
    : previewing && game.combinationCards?.includes(id) ? 'preview-card' : ''
  const name = (id: string) => game.players.find(p => p.id === id)?.name
  const me = room.members.some(m => m.id === self && m.seat === 'player') ? game.players.find(p => p.id === self) : undefined
  const acting = game.actorId && name(game.actorId)
  const total = game.pot || game.awards.reduce((sum, a) => sum + a.amount, 0)
  const hint = game.pause ? 'Партия приостановлена' : !me ? 'Режим зрителя' : me.place ? 'Вы заняли место ' + me.place :
    game.phase === 'SHOWDOWN' ? 'Раздача завершена' : me.folded ? 'Вы сбросили карты' :
    game.legal ? 'Ваш ход' : me.stack === 0 ? 'Вы в олл-ине' : 'Ходит ' + acting
  return <main className="game-main poker-main" style={{ '--card-scale': prefs.scale / 100 } as CSSProperties}>
    <div className="game-toolbar">
      <div><h1>{room.settings.name}</h1><span className="status-chip code-chip">{room.code}</span></div>
      <div className="game-toolbar-right">
        <span className="status-chip">Раздача {game.round}</span>
        <span className="status-chip">Блайнды {game.bigBlind / 2}/{game.bigBlind}</span>
        {seconds !== null && game.actorId && <span className={`status-chip timer-chip ${seconds <= 5 ? 'timer-chip--low' : ''}`}><Clock3 size={15} />{seconds} с</span>}
        {!me && <button className="icon-button" aria-label="Выйти из комнаты" onClick={() => void request('room:leave', {})}><LogOut size={18} /></button>}
        {self === room.hostId && !game.result && <button className="button ghost end-tournament" onClick={() => {
          if (window.confirm('Завершить турнир для всех участников? Незавершённая раздача будет отменена.')) void request('poker:end', actionMeta(game))
        }}><Flag size={14} />Завершить</button>}
      </div>
    </div>
    <div className="game-workspace">
      <div className="game-core">
        <div className={`felt poker-felt felt--${prefs.table}`}>
          <div className="felt-ring" />
          <div className="table-seats">
            {positionedSeats(game.players, self).map(({ player, position }) =>
              <PokerSeat player={player} key={player.id} position={position} mine={me?.id === player.id} game={game} />)}
          </div>
          <div className="table-pile table-pile--deck"><div className="stack-card"><CardBack theme={prefs.back} /></div></div>
          <section className="poker-center" aria-label="Общие карты">
            <div className="poker-pot"><Chips amount={total} /><span>Банк <b>{number(total)}</b></span></div>
            <div className="community">
              {Array.from({ length: 5 }, (_, i) => <div key={i} className="community-slot">
                {game.board[i] ? <motion.div key={game.board[i].id}
                  initial={animate ? { opacity: 0, rotateY: 87, y: -8 } : false} animate={{ opacity: 1, rotateY: 0, y: 0 }}
                  transition={{ duration: animate ? .24 / prefs.animationSpeed : 0, delay: animate ? i * .035 : 0 }}>
                  <CardFace card={game.board[i]} className={highlight(game.board[i].id)} />
                </motion.div> : <SuitMark />}
              </div>)}
            </div>
            <div className="poker-street" aria-live="polite">
              {game.awards.length ? game.awards.map((a, i) => <span key={i}>
                <strong>{a.winners.map(name).join(' и ')}</strong> · {a.label} · {number(a.amount)}
              </span>) : <span>{STREET_LABEL[game.phase]}{game.currentBet && game.actorId ? ' · Ставка ' + number(game.currentBet) : ''}</span>}
              {game.phase === 'SHOWDOWN' && <small>Новая раздача через {seconds} с</small>}
            </div>
          </section>
          <Flights self={self} paused={game.phase === 'PAUSED'} />
          {game.pause && <Paused game={game} room={room} self={self} now={now} />}
          {!connected && <div className="table-offline"><WifiOff size={18} /> Соединение потеряно. Выполняется переподключение…</div>}
        </div>
        <section className="poker-dock">
            <div className="poker-own">
              {game.hand.length > 0 && <div className={`pocket ${me?.folded ? 'folded' : ''}`} aria-label="Ваши карты">
                {game.hand.map(card => <div className="pocket-card" key={card.id}><CardFace card={card} className={highlight(card.id)} /></div>)}
              </div>}
              <div className="pocket-caption"><strong>{hint}</strong>
                {inspect ? <button type="button" className="combination" aria-pressed={previewing}
                  title="Показать карты комбинации"
                  onPointerEnter={e => {
                    if (e.pointerType === 'mouse') setPreview(old => old?.pinned && old.key === streetKey ? old : { key: streetKey, pinned: false })
                  }}
                  onPointerLeave={() => setPreview(old => old?.pinned ? old : null)}
                  onKeyDown={e => { if (e.key === 'Escape') setPreview(null) }}
                  onBlur={() => setPreview(null)}
                  onClick={() => setPreview(old => old?.key === streetKey && old.pinned ? null : { key: streetKey, pinned: true })}>
                  {game.combination}
                </button> : <span>{game.combination ?? (me ? number(me.stack) + ' фишек' : 'Техасский холдем')}</span>}
              </div>
            </div>
            {game.legal && <Betting key={game.version} game={game} connected={connected} />}
            {game.result && <PokerResults {...{ room, self, game, showLobby }} />}
          </section>
      </div>
      <HandHistory game={game}/>
      {room.settings.chat && <Chat messages={room.chat} closedInitially />}
    </div>
  </main>
}
