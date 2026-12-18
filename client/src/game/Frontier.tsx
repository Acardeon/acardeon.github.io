import { useState, useEffect } from 'react'
import { Bot, Castle, Check, Clock3, Trophy } from 'lucide-react'
import { regions } from '../../../shared/frontier.js'
import type { FrontierView } from '../../../shared/frontier.js'
import type { RoomView } from '../../../shared/game.js'
import { actionMeta, request } from '../services/realtime.js'
import { useLive } from '../stores/live.js'
import { Chat } from '../components/Chat.js'

const colors = ['#ff997c', '#78cafa', '#91dfac']
const land = ['#934d40','#2b6489','#327354']
const example = [0,0,0,0,0,0,1,1,1,1,2,1,2,2,2]
export function Atlas({ game, choose }: { game?: FrontierView; choose?: (i:number) => void }) {
  const owners = game?.owners ?? example
  return <svg className="ru-atlas" viewBox="0 0 1000 500" aria-label="Игровая карта России">
    <defs>
      <pattern id="grid-ru" width="50" height="50" patternUnits="userSpaceOnUse">
        <path d="M50 0H0V50" stroke="#bae6e4" opacity=".14" fill="none" />
      </pattern>
      <linearGradient id="relief" x1="0" x2="0.4" y1="0" y2="1">
        <stop stopColor="#fbe8bf" stopOpacity=".22"/><stop offset="1" stopColor="#031211" stopOpacity=".15"/>
      </linearGradient>
    </defs>
    <rect width="1000" height="500" fill="url(#grid-ru)"/>
    <g transform="translate(52 64)" fill="#d2b988">
      <circle r="26" stroke="currentColor" fill="none" opacity=".4"/>
      <path d="M0 -37L7 -7 33 0 7 6 0 33 -7 6 -33 0 -7 -7Z"/>
      <path fill="#183533" d="M0 0V-29L5 -5ZM0 0H-27L-5 5ZM0 0V27L5 5ZM0 0H27L-5 -5Z"/>
      <text y="-42" textAnchor="middle" fontSize="16">С</text>
    </g>
    <path d="M243 100L269 68 312 44 322 49 277 77 259 108ZM790 275L812 311 809 361 799 336ZM668 75L679 56 699 68 685 83ZM710 76L725 61 736 71 730 81Z" fill="#70928c" opacity=".55"/>
    {regions.map((r,i) => {
      const owner = owners[i]
      const fort = game ? game.players.find(p=>p.fort===i)?.shields : [1,7,12].includes(i) ? 2 : 0
      const enabled = choose && game?.legal.includes(i)
      return <g key={r.name} className={enabled ? 'ru-open' : ''} onClick={enabled ? ()=>choose(i) : undefined}>
        <title>{r.name} · {game?.players[owner]?.name ?? (game ? 'Свободно' : 'Россия')}</title>
        <polygon points={r.shape} fill={land[owner] ?? '#495952'} stroke="#142925" strokeWidth="4" strokeLinejoin="round"/>
        <polygon points={r.shape} fill="url(#relief)" stroke="#ffedc8" strokeOpacity=".4" strokeLinejoin="round"/>
        {!!fort && <g transform={'translate('+r.x+' '+(r.y-10)+')'} fill="#ffdfa1" stroke="#172924" strokeWidth="2">
          <path d="M-18 12V-12H-11V-6H-5V-12H3V-6H9V-12H16V12H4V6Q-1 -3 -6 6V12Z"/>
          <text x="19" y="8" fontSize="20" paintOrder="stroke">{fort}</text>
        </g>}
        <text x={r.x} y={r.y+(fort ? 22 : 6)} textAnchor="middle" fill="#fff6e3" fontWeight="650" stroke="#11201ba8" strokeWidth="3" paintOrder="stroke">
          <tspan className="ru-label" fontSize="17">{r.name}</tspan><tspan className="ru-number" fontSize="26">{i+1}</tspan>
        </text>
      </g>
    })}
    {regions.map((r,i)=>game?.target===i || (choose && game?.legal.includes(i)) ?
      <polygon key={i} pointerEvents="none" points={r.shape} stroke="#ffdb83" strokeWidth="4" strokeLinejoin="round" fill="#ffcb631a"/> : null)}
  </svg>
}

function TimeLeft({deadline}:{deadline:number}) {
  const offset = useLive(s=>s.clockOffset)
  const [now, setNow] = useState(Date.now)
  useEffect(()=>{
    const timer = window.setInterval(()=>setNow(Date.now()),250)
    return ()=>window.clearInterval(timer)
  },[])
  const seconds = Math.max(0,Math.ceil((deadline-now-offset)/1000))
  return <span className="ru-time" data-low={seconds<=4}><Clock3 size={16}/> {seconds} с</span>
}

type Props = {game:FrontierView; room:RoomView; self:string}
export function Frontier(props:Props) {
  const {game:g,room,self} = props
  return <main className="frontier">
    <div className="ru-scores">
      {g.players.map((p,i)=>{
        const count = g.owners.filter(o=>o===i).length
        return <div key={p.id} style={{borderColor:colors[i]}} data-active={g.actor===i || g.involved.includes(i)}>
          <strong style={{color:colors[i]}}>{p.bot && <Bot size={15}/>} {p.name}{p.id===self && ' · вы'}</strong>
          <b title="Очки">{p.score}</b>
          <small>{count ? <><Castle size={14}/> {g.owners[p.fort]===i ? p.shields : 0} · Земли {count}</> : 'Выбыл'} {g.answered.includes(i) && <Check size={15} aria-label="Ответил"/>}</small>
        </div>
      })}
    </div>
    <Turn key={g.version} game={g} room={room} self={self} />
    {room.settings.chat && <Chat messages={room.chat} closedInitially />}
  </main>
}
function Turn({game:g,room,self}:Props) {
  const seat = g.players.findIndex(p=>p.id===self)
  const connected = useLive(s=>s.connected)
  const [entry, setEntry] = useState('')
  const [busy, setBusy] = useState(false)
  const selecting = g.phase==='CLAIM' || g.phase==='TARGET'
  const survey = g.phase==='CLAIM' || g.involved.length===3
  const canChoose = selecting && seat===g.actor && seat>=0
  const attacker = g.players[g.actor]?.name
  const defender = g.players[g.involved[1]]?.name
  const watching = !g.involved.includes(seat)
  const locked = !connected || busy
  const voters = room.members.filter(m=>m.seat==='player' && m.online)
  const ready = room.rematch.includes(self)
  async function send(value:number) {
    if (locked) return
    setBusy(true)
    const reply = await request('frontier:move',{...actionMeta(g),value})
    if (!reply.ok) setBusy(false)
  }
  return <div className="ru-board">
    <section className="ru-terrain">
      <div className="ru-caption"><span>Квизтадор</span><strong>{g.result ? 'Итоги' : survey ? 'Разведка '+g.round+'/6' : 'Поход '+g.round+'/4'}</strong></div>
      <Atlas game={g} choose={canChoose && !locked ? send : undefined}/>
      <div className="ru-foot">{g.target>=0 ? attacker+' → '+regions[g.target].name+' · '+defender : g.summary}</div>
    </section>
    <section className="ru-panel" aria-live="polite">
      <div className="ru-caption">
        {g.result ? <Trophy size={22}/> : <><strong>{g.reveal ? 'Ответы' : selecting ? 'Выбор земли' :
          g.phase==='SURVEY' ? 'Кто ближе?' : g.phase==='TIE' ? 'Решающий вопрос' : 'Дуэль'}</strong>
          <TimeLeft deadline={g.deadline}/></>}
      </div>
      {g.result ? <>
        <h2>{g.summary}</h2>
        {g.players.map((p,i)=><div className="ru-line" key={p.id}><span>{p.name}</span><b>{g.result!.scores[i]}</b></div>)}
        {seat>=0 && voters.length===3 && <button className="button primary" disabled={!connected} onClick={()=>void request('game:rematch',{ready:!ready})}>
          {ready ? 'Отменить реванш' : 'Реванш'} · {room.rematch.length}/{voters.filter(m=>!m.bot).length}</button>}
        {room.hostId===self && <button className="button secondary" onClick={()=>void request('room:lobby',{})}>В комнату</button>}
      </> : selecting ? <>
        <h2>{canChoose ? (survey ? 'Какую землю займёте?' : 'Куда направите удар?') : g.players[g.actor].name+' выбирает область'}</h2>
        {canChoose && <div className="ru-options">{g.legal.map(i=><button key={i} disabled={locked} onClick={()=>void send(i)}>
          <span className="ru-number">{i+1} · </span>{regions[i].name} {g.players.some(p=>p.fort===i) && <Castle size={16}/>}
        </button>)}</div>}
      </> : <>
        <div>
          {g.topic && <div className="ru-topic">{g.topic}</div>}
          <h2>{g.prompt}</h2>
        </div>
        {g.reveal ? <>
          <strong className="ru-correct">Верно · {g.reveal.correct}</strong>
          {g.involved.map(i=>{
            const a = g.reveal!.answers.find(item=>item.seat===i)
            return <div key={i} className="ru-line"><span style={{color:colors[i]}}>{g.players[i].name}</span>
              <b>{a ? a.label : 'Нет ответа'}{a && <small> · {(a.ms/1000).toFixed(2)} с</small>}</b></div>
          })}
          <p>{g.summary}</p>
        </> : <>
          {g.choices.length ? <div className="ru-options">{g.choices.map((choice,i)=>
            <button key={choice} disabled={locked || watching || g.mine!==null} aria-pressed={g.mine===i} onClick={()=>void send(i)}>{choice}</button>)}</div>
          : !watching && g.mine===null && <form onSubmit={e=>{e.preventDefault(); if(entry) void send(Number(entry))}}>
            <input aria-label="Числовой ответ" autoComplete="off" inputMode="numeric" placeholder="Введите число" maxLength={9}
              disabled={locked} value={entry} onChange={e=>setEntry(e.target.value.replace(/\D/g,''))}/>
            <button type="submit" className="button primary" disabled={locked || !entry}>Ответить</button>
          </form>}
          <p>{watching ? 'Отвечают '+g.involved.map(i=>g.players[i].name).join(' и ') :
            g.mine!==null ? 'Ваш ответ принят · '+(g.choices[g.mine] ?? g.mine) :
            g.choices.length ? 'Выберите один вариант' : 'Ближайшее число выигрывает. При равной точности важна скорость.'}</p>
        </>}
      </>}
    </section>
  </div>
}
