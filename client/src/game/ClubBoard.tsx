import { useEffect, useRef, useState } from 'react'
import type { CSSProperties, PointerEvent } from 'react'
import { Crown, Flag, RotateCcw, Trophy, Clock3, ArrowLeft, Spade, Plus, Minus } from 'lucide-react'
import type { RoomView } from '../../../shared/game.js'
import type { ClubView, Checkers, Blackjack, ClubMove, Piece } from '../../../shared/club.js'
import { MIN_BET, options, ROUNDS, total } from '../../../shared/club.js'
import { request, actionMeta } from '../services/realtime.js'
import { useLive } from '../stores/live.js'
import { useSettings } from '../stores/settings.js'
import { Avatar } from '../components/Avatar.js'
import { Chat } from '../components/Chat.js'
import { CardFace, CardBack } from './CardFace.js'
import { Chip, Chips } from './Chips.js'
import { useClock } from './Board.js'
import { sound } from '../services/audio.js'

type Send=(move:ClubMove)=>void
function Stone({side,king}:{side:number;king?:boolean}){
  return <span className={'stone '+(side?'onyx':'ivory')} aria-hidden="true">
    <i>{king&&<Crown strokeWidth={1.7} fill="currentColor"/>}</i>
  </span>
}
export function CheckersArt(){
  return <div className="hero-art draught-art" aria-hidden="true">
    <div className="hero-felt">
      <div className="d-board sample-board">
        {Array.from({length:25},(_,i)=><div className={'tile '+(i%2?'dark':'')} key={i}>
          {[1,3,9,11,13,17,21,23].includes(i)&&<Stone side={Number(i<12)} king={i===13}/>}
        </div>)}
      </div>
    </div>
  </div>
}
const coord=(i:number)=>'abcdefgh'[i%8]+(8-Math.floor(i/8))
function pieceLabel(p:Piece|null){
  return p?(p.side?'чёрная':'белая')+(p.king?' дамка':' шашка'):''
}
type Drag={id:number;from:number;x:number;y:number;rect:DOMRect;moving:boolean;version:number}
function DraughtBoard({g,self,enabled,send}:{g:Checkers;self:string;enabled:boolean;send:Send}){
  const mine=g.players.findIndex(p=>p.id===self)
  const [pick,setPick]=useState<{version:number;from:number}>()
  const [over,setOver]=useState(-1)
  const drag=useRef<Drag|null>(null)
  const ghost=useRef<HTMLDivElement>(null)
  const selected=g.chain??(pick?.version===g.version?pick.from:-1)
  const rotate=(i:number)=>mine===1?63-i:i
  const can=(i:number)=>enabled&&g.legal.some(m=>m.from===i)
  const target=(i:number)=>enabled&&g.legal.some(m=>m.from===selected&&m.to===i)
  const captured=(i:number)=>g.captured.includes(i)
  function reset(){
    drag.current=null
    if(ghost.current)ghost.current.hidden=true
    setOver(-1)
  }
  useEffect(()=>{reset();setPick(undefined)},[g.version,enabled])
  function choose(i:number){
    if(target(i))send({kind:'step',from:selected,to:i})
    else if(can(i))setPick({from:i,version:g.version})
    else if(g.chain===null)setPick(undefined)
  }
  function down(e:PointerEvent<HTMLButtonElement>,i:number){
    if(!enabled||e.button!==0||drag.current||!e.isPrimary)return
    const rect=e.currentTarget.parentElement!.getBoundingClientRect()
    drag.current={id:e.pointerId,from:i,rect,x:e.clientX,y:e.clientY,moving:false,version:g.version}
    e.currentTarget.setPointerCapture(e.pointerId)
    if(can(i))setPick({from:i,version:g.version})
  }
  function field(e:PointerEvent,r:DOMRect){
    const x=Math.floor((e.clientX-r.left)*8/r.width),y=Math.floor((e.clientY-r.top)*8/r.height)
    return x<0||x>=8||y<0||y>=8?-1:rotate(y*8+x)
  }
  function move(e:PointerEvent){
    const d=drag.current, el=ghost.current
    if(!d||d.id!==e.pointerId||!el||!can(d.from)||d.version!==g.version)return
    if(!d.moving&&Math.hypot(e.clientX-d.x,e.clientY-d.y)<5)return
    d.moving=true
    el.hidden=false
    el.style.transform='translate3d('+(e.clientX-d.rect.left)+'px,'+(e.clientY-d.rect.top)+'px,0) translate(-50%,-55%)'
    setOver(field(e,d.rect))
  }
  function up(e:PointerEvent){
    const d=drag.current
    if(!d||e.pointerId!==d.id)return
    const to=field(e,d.rect)
    reset()
    if(!enabled||d.version!==g.version)return
    if(d.moving || (to!==d.from&&can(d.from))){
      if(g.legal.some(m=>m.from===d.from&&m.to===to))send({kind:'step',from:d.from,to})
    }else if(to===d.from)choose(to)
  }
  const priority=g.legal.some(m=>m.take!==undefined)
  return <div className="draught-zone">
    {[mine===1?0:1,mine===1?1:0].map((s,index)=>{
      const p=g.players[s]
      return <div className={'draught-player dp-'+index} key={p.id} data-turn={g.actor===s&&!g.result}>
        <Avatar name={p.avatar}/><strong>{p.name}{s===mine?' · Вы':''}</strong>
        <span>{s?'Чёрные':'Белые'}</span>
        <b>{g.board.filter((x,i)=>x?.side===s&&!captured(i)).length}</b><Stone side={s}/>
      </div>
    })}
    <div className="d-frame">
      <div className="d-board" role="group" aria-label="Шашечная доска" onContextMenu={e=>e.preventDefault()}>
        {Array.from({length:64},(_,k)=>{
          const i=rotate(k),p=g.board[i],dark=(i+Math.floor(i/8))%2
          return <button key={i} type="button" className={'tile '+(dark?'dark':'')}
            aria-label={coord(i)+' '+pieceLabel(p)+(target(i)?' · ход':'')} aria-pressed={selected===i}
            data-source={can(i)} data-target={target(i)} data-over={over===i} data-last={g.last?.from===i||g.last?.to===i}
            disabled={!enabled||!dark} onPointerDown={e=>down(e,i)} onPointerMove={move} onPointerUp={up}
            onPointerCancel={reset} onLostPointerCapture={e=>{if(e.pointerId===drag.current?.id)reset()}}
            onClick={e=>{if(e.detail===0)choose(i)}}>
            {k<8&&<small className="file">{coord(i)[0]}</small>}
            {k%8===0&&<small className="rank">{coord(i)[1]}</small>}
            {target(i)&&<i className="landing"/>}
          </button>
        })}
        {g.board.map((p,i)=>{
          if(!p)return null
          const k=rotate(i)
          return <div key={'piece'+p.id} className="d-piece" data-selected={selected===i&&enabled}
            data-faded={captured(i)||(over!==-1&&selected===i)}
            style={{transform:'translate3d('+(k%8*100)+'%,'+(Math.floor(k/8)*100)+'%,0)'}}>
            <Stone {...p}/>
          </div>
        })}
        <div className="d-piece d-ghost" hidden ref={ghost}>{g.board[selected]&&<Stone {...g.board[selected]!}/>}</div>
      </div>
    </div>
    <div className="d-hint" role="status">{g.result?g.result.message:enabled?g.chain!==null?'Продолжайте взятие той же шашкой':priority?'Взятие обязательно':selected>=0?'Выберите отмеченное поле':'Ваш ход · выберите шашку':'Ходит '+g.players[g.actor].name}</div>
  </div>
}

function Wager({stack,send,enabled}:{stack:number;send:Send;enabled:boolean}){
  const max=stack-stack%2
  const [bet,setBet]=useState(Math.min(100,max))
  const adjust=(delta:number)=>setBet(v=>Math.min(max,Math.max(MIN_BET,v+delta)))
  return <div className="bj-wager">
    <button className="icon-button" aria-label="Уменьшить ставку" disabled={bet===MIN_BET} onClick={()=>adjust(-10)}><Minus/></button>
    <input aria-label="Ставка" type="range" min={MIN_BET} max={max} value={bet} step={2} onChange={e=>setBet(+e.target.value)}/>
    <button className="icon-button" aria-label="Увеличить ставку" disabled={bet===max} onClick={()=>adjust(10)}><Plus/></button>
    <button className="button primary" disabled={!enabled} onClick={()=>send({kind:'bet',amount:bet})}>Поставить {bet}</button>
  </div>
}
function TwentyOne({g,self,enabled,send}:{g:Blackjack;self:string;enabled:boolean;send:Send}){
  const back=useSettings(s=>s.back)
  const mine=g.players.find(p=>p.id===self)
  const acting=g.players[g.actor]
  const legal=options(g)
  return <>
    <div className="felt bj-table">
      <div className="felt-ring"/>
      <section className="house">
        <strong>Дилер {g.dealer.length>0&&<b>{total(g.dealer)}</b>}</strong>
        <div className="bj-cards">
          {g.dealer.map((card,i)=><div key={i}><CardFace card={card}/></div>)}
          {g.hidden&&<div className="hole"><CardBack theme={back}/></div>}
          {!g.dealer.length&&<><div><CardBack theme={back}/></div><div><CardBack theme={back}/></div></>}
        </div>
      </section>
      <div className="felt-text"><Spade fill="currentColor"/> БЛЭКДЖЕК 3 : 2 <Spade fill="currentColor"/></div>
      <div className="bj-seats" style={{'--seats':g.players.length} as CSSProperties}>
        {g.players.map((p,i)=><section key={p.id} data-active={i===g.actor&&!g.result} data-own={self===p.id}>
          <div className="boxes">{p.boxes.map((b,j)=><div className="bj-box" key={j} data-current={i===g.actor&&j===g.box}>
            <div className="bj-cards" style={{'--count':b.cards.length} as CSSProperties}>
              {b.cards.map((card,index)=><div key={index}><CardFace card={card}/></div>)}
            </div>
            <div className="bj-count">{b.cards.length>0&&<b data-bust={total(b.cards)>21}>{total(b.cards)}</b>} <Chips amount={b.bet}/> {b.bet}</div>
            {b.label&&<small data-profit={Math.sign(b.net??0)}>{b.label} {b.net!>0?'+':''}{b.net}</small>}
          </div>)}</div>
          <div className="bj-id"><Avatar name={p.avatar}/><strong>{p.name}{self===p.id?' · Вы':''}</strong>
            <span><Chip value={100}/>{p.technical?'Выбыл':p.stack}</span></div>
        </section>)}
      </div>
    </div>
    {!g.result&&<div className="bj-dock">
      {acting?.id===self?g.phase==='BET'?<Wager stack={mine!.stack} enabled={enabled} send={send}/>:
        <div className="bj-actions">
          <button className="button primary" disabled={!enabled} onClick={()=>send({kind:'hit'})}>Ещё</button>
          <button className="button soft" disabled={!enabled} onClick={()=>send({kind:'stand'})}>Хватит</button>
          {legal.double&&<button className="button secondary" disabled={!enabled} onClick={()=>send({kind:'double'})}>Удвоить</button>}
          {legal.split&&<button className="button secondary" disabled={!enabled} onClick={()=>send({kind:'split'})}>Разделить</button>}
        </div>:<strong role="status">{g.phase==='PAYOUT'?'Итоги раздачи':g.phase==='DEALER'?'Ход дилера':acting?.name+(g.phase==='BET'?' делает ставку':' выбирает ход')}</strong>}
    </div>}
  </>
}
export function ClubBoard({room,game:g,self}:{room:RoomView;game:ClubView;self:string}){
  const connected=useLive(s=>s.connected)
  const [busy,setBusy]=useState(false)
  const guard=useRef(false)
  const now=useClock(g.deadline)
  const mine=g.players[g.actor]?.id===self
  const enabled=mine&&connected&&!busy&&!g.result
  const eligible=room.members.filter(m=>m.seat==='player'&&m.online)
  const ready=room.rematch.includes(self)
  const title=g.mode==='checkers'?'Русские шашки':'Блэкджек'
  const champ=g.players.filter(p=>g.result?.winners.includes(p.id)).map(p=>p.name).join(' и ')
  const previous=useRef(g.version)
  useEffect(()=>{
    if(previous.current===g.version)return
    previous.current=g.version
    sound(g.result?'fanfare':g.mode==='checkers'?g.last?.take!==undefined?'hit':'keypad':g.phase==='PAYOUT'?'award':g.phase==='BET'?'chips':'deal',room.settings.sound)
  },[g,room.settings.sound])
  const send=async(move:ClubMove)=>{
    if(guard.current||!enabled)return
    guard.current=true
    setBusy(true)
    try{await request('club:move',{...actionMeta(g),move})}
    finally{guard.current=false;setBusy(false)}
  }
  return <main className={'club-board '+g.mode}>
    <div className="club-title">
      <h1>{title}</h1><span className="status-chip">{room.code}</span>
      <b>{g.mode==='checkers'?'Ход '+(g.turns+1):'Раздача '+g.round+' / '+ROUNDS}</b>
      {g.deadline&&!g.result&&<span className="club-clock"><Clock3 size={14}/>{Math.max(0,Math.ceil((g.deadline-now)/1000))} с</span>}
      {g.mode==='checkers'&&enabled&&<button type="button" className="button ghost" onClick={()=>{if(window.confirm('Сдаться в этой партии?'))void send({kind:'resign'})}}><Flag size={14}/>Сдаться</button>}
    </div>
    {g.mode==='checkers'?<DraughtBoard g={g} self={self} enabled={!!enabled} send={send}/>:<TwentyOne g={g} self={self} enabled={!!enabled} send={send}/>}
    {g.result&&<section className="club-end panel">
      <h2><Trophy size={20}/>{champ||g.result.message}</h2>
      {champ&&<span>{g.result.message}</span>}
      <div>{eligible.some(p=>p.id===self)&&eligible.length>=(g.mode==='checkers'?2:1)&&<button className="button primary" disabled={!connected} onClick={()=>void request('game:rematch',{ready:!ready})}><RotateCcw size={16}/>{ready?'Отменить':'Реванш'} · {room.rematch.length}/{eligible.filter(p=>!p.bot).length}</button>}
      {self===room.hostId&&<button className="button secondary" onClick={()=>void request('room:lobby',{})}><ArrowLeft size={16}/>В лобби</button>}
      {self!==room.hostId&&<button className="button secondary" onClick={()=>void request('room:leave',{})}>Выйти</button>}</div>
    </section>}
    {room.settings.chat&&<Chat messages={room.chat} closedInitially/>}
    {!connected&&<div className="table-offline">Восстанавливаем соединение…</div>}
  </main>
}
