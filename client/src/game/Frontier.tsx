import { useEffect, useRef, useState } from 'react'
import { AnimatePresence } from 'framer-motion'
import { BookOpen, Check, Hourglass, Maximize, Settings, Shield, Swords, Volume2, VolumeX } from 'lucide-react'
import { attackOrder, regions, numericLands } from '../../../shared/frontier.js'
import type { FrontierView } from '../../../shared/frontier.js'
import type { RoomView } from '../../../shared/game.js'
import { actionMeta, request } from '../services/realtime.js'
import { sound, unlockAudio } from '../services/audio.js'
import { useLive } from '../stores/live.js'
import { useSettings } from '../stores/settings.js'
import { Chat } from '../components/Chat.js'
import { LeaveGame } from '../components/SettingsPanel.js'
import { Brand } from '../components/Brand.js'
import { Avatar } from '../components/Avatar.js'
import { Podium } from './Quiztador/Podium.js'
import { banner } from './Quiztador/Pieces.js'
import { RussiaMap } from './Quiztador/RussiaMap.js'
import { QuestionOverlay } from './Quiztador/QuestionOverlay.js'
export { Atlas } from './Quiztador/RussiaMap.js'

type Props={game:FrontierView; room:RoomView; self:string; home?:()=>void; settings?:()=>void; rules?:()=>void}

function Score({points}:{points:number}){
  const [shown,set]=useState(points)
  const [delta,pop]=useState(0)
  const last=useRef(points)
  const animated=useSettings(s=>s.animated)
  useEffect(()=>{
    const from=last.current
    last.current=points
    if(!animated || from===points){set(points);pop(0);return}
    pop(points-from)
    const start=performance.now()
    let frame=0
    function count(t:number){
      const k=Math.min(1,(t-start)/540)
      set(Math.round(from+(points-from)*k))
      if(k<1)frame=requestAnimationFrame(count)
    }
    frame=requestAnimationFrame(count)
    const timer=setTimeout(()=>pop(0),1400)
    return ()=>{cancelAnimationFrame(frame);clearTimeout(timer)}
  },[points,animated])
  return <b>{shown}{delta!==0&&<em key={points}>{delta>0?'+':''}{delta}</em>}</b>
}

function PlayerPanels({game:g,room,self}:Props){
  return <div className="q-scores">{g.players.map((p,i)=>{
    const online=p.bot||room.members.some(m=>m.id===p.id&&m.online)
    const active=g.involved.length ? g.involved.includes(i)&&!g.answered.includes(i)&&!g.reveal : g.actor===i
    return <section key={p.id} style={banner(i)} data-active={!!active} data-out={p.fort>=0&&!g.owners.includes(i)}>
      <Avatar name={p.avatar}/>
      <strong title={p.name}>{p.name}</strong>
      <span><i data-online={!!online} title={online?'В сети':'Нет связи'}/>{p.id===self?'Вы':p.bot?'Бот':''}
        {g.involved.length===2&&g.actor===i&&<Swords aria-label="Атака"/>}
        {g.target>=0&&g.involved[1]===i&&<Shield aria-label="Защита"/>}
        {g.answered.includes(i)&&<Check aria-label="Ответил"/>}
      </span>
      <Score points={p.score}/>
    </section>
  })}</div>
}

function NextTurn({game:g}:{game:FrontierView}){
  const next=g.nextActor
  if(next==null||!g.players[next])return null
  const p=g.players[next]
  return <aside key={p.id} className="q-next" style={banner(next)} role="status" aria-atomic="true">
    <Avatar name={p.avatar}/><strong title={p.name}>{p.name}</strong>
    <Hourglass aria-hidden="true"/><span>Следующий</span>
  </aside>
}

function TurnIndicator({game:g,room,self}:Props){
  const offset=useLive(s=>s.clockOffset)
  const timer=useRef<HTMLSpanElement>(null)
  const local=g.players.findIndex(p=>p.id===self)
  const audio=room.settings.sound
  useEffect(()=>{
    let last=-1
    function update(){
      const ms=Math.max(0,g.deadline-Date.now()-offset)
      const seconds=Math.ceil(ms/1000)
      const node=timer.current
      if(!node)return
      if(last===seconds)return
      last=seconds
      node.textContent=g.phase==='PLANTED'?'':seconds+' с'
      node.dataset.low=String(seconds<=3)
      if(g.phase!=='PLANTED'&&seconds>0&&seconds<=3&&!g.reveal&&(g.involved.length?g.involved.includes(local)&&g.mine===null:g.actor===local))sound('tick',audio)
    }
    update()
    const id=setInterval(update,250)
    return ()=>clearInterval(id)
  },[g.version,g.mine,offset,audio,local])
  const base=g.phase==='BASE', claim=g.phase==='CLAIM', flag=g.phase==='FLAG'
  const free=g.owners.filter(s=>s<0).length
  const order:readonly number[]=g.final?g.involved:g.turn>=0?attackOrder:
    claim||flag?g.claimOrder:g.involved.length?g.involved:g.order
  const cursor=g.final?-1:g.turn>=0?g.turn:order.indexOf(g.actor)
  const phase=g.final?'Финал · +1':base?'Крепости':g.turn>=0?'Поход '+g.round+'/'+(attackOrder.length/3):
    free<=numericLands&&!g.flags?.length?'Разведка · осталось '+free:'Разведка · раунд '+g.round
  const caption=g.reveal||g.final||g.phase==='PLANTED'||g.phase==='SCOUT'||g.phase==='REPAIR'?g.summary:
    g.target>=0?'Битва за «'+regions[g.target].name+'»':g.prompt?'Кто ближе?':
    g.actor!==local?g.players[g.actor]?.name+(flag?' ставит флаг':' выбирает область'):
    base?'Выберите место для крепости':flag?'Поставьте флаг на выделенной земле':claim?'Займите одну свободную область':
    g.legal.includes(g.players[local]?.fort)?'Атакуйте или почините столицу':'Выберите цель атаки'
  return <div className="q-turn">
    <div className="q-order" data-campaign={g.turn>=0&&!g.final} aria-label="Порядок ходов">{order.map((s,i)=><i key={i} style={banner(s)} title={g.players[s].name} aria-label={g.players[s].name} aria-current={i===cursor?'step':undefined} data-out={g.turn>=0&&!g.owners.includes(s)} data-current={i===cursor} data-past={i<cursor}/>)}</div>
    <div><small>{phase}</small><strong>{caption}</strong></div><span ref={timer}/>
  </div>
}

function Results({room,self,game:g}:Props){
  const seat=g.players.findIndex(p=>p.id===self)
  const voters=room.members.filter(m=>m.seat==='player'&&m.online)
  const ready=room.rematch.includes(self)
  const connected=useLive(s=>s.connected)
  return <Podium game={g} seat={seat}>
    {seat>=0&&voters.length===3&&<button disabled={!connected} onClick={()=>void request('game:rematch',{ready:!ready})}>
      {ready?'Отменить реванш':'Реванш'} · {room.rematch.length}/{voters.filter(m=>!m.bot).length}</button>}
    {room.hostId===self&&<button disabled={!connected} onClick={()=>void request('room:lobby',{})}>В комнату</button>}
  </Podium>
}

async function fullscreen(){
  try{
    if(document.fullscreenElement)await document.exitFullscreen()
    else await document.documentElement.requestFullscreen()
  }catch{useLive.getState().report('Браузер не поддерживает полноэкранный режим.')}
}

export function Frontier(props:Props){
  const {game:g,room,self}=props
  const seat=g.players.findIndex(p=>p.id===self)
  const audio=room.settings.sound
  const {sound:enabled,patch,animated}=useSettings()
  const connected=useLive(s=>s.connected)
  const guard=useRef(-1)
  const [pending,setPending]=useState(-1)
  const [shown,show]=useState(-1)
  const offset=useLive(s=>s.clockOffset)
  const locked=!connected||pending===g.version
  const waiting=g.effect && shown!==g.version
  const siege=g.effect?.kind==='hit'||(g.effect?.kind==='capture'&&g.players.some(p=>p.fort===g.target))
  // Damage is shown inside the answer sheet. Reserve the closing second
  // for the territory transfer only when the last tower falls.
  useEffect(()=>{
    if(!g.effect||shown===g.version)return
    const mapTime=siege?(g.effect.kind==='hit'?0:1050):1650
    const id=setTimeout(()=>show(g.version),Math.max(0,g.deadline-Date.now()-offset-mapTime))
    return ()=>clearTimeout(id)
  },[g.version,g.deadline,offset,shown,g.effect?.kind,siege])
  const board=waiting && g.effect ? {...g,effect:undefined,
    owners:g.owners.map((owner,i)=>g.effect!.lands.includes(i)?g.effect!.from:owner),
    players:g.players.map((p,i)=>{
      if(g.effect!.kind==='scout')return {...p,score:p.score-300*g.effect!.lands.filter(j=>g.owners[j]===i).length}
      const effect=g.effect!
      const score=effect.kind==='capture' ? p.score+300*effect.lands.length*(Number(i===effect.from)-Number(i===g.actor)) : p.score
      return p.fort!==g.target ? {...p,score} : {...p,score,shields:effect.kind==='capture'?1:p.shields+(effect.kind==='hit'?1:-1)}
    })}:g
  useEffect(()=>{
    if(!g.reveal||g.choices.length)return
    const timers=g.involved.flatMap((s,i)=>g.answered.includes(s)?[
      setTimeout(()=>sound('arrow',audio),550+i*470),
      setTimeout(()=>sound('hit',audio),830+i*470)
    ]:[])
    return ()=>timers.forEach(clearTimeout)
  },[g.version,audio])
  useEffect(()=>{
    if(g.effect?.kind==='scout'&&!waiting&&g.effect.lands.length)sound('occupy',audio)
  },[g.version,waiting,audio])
  async function send(value:number){
    const v=g.version
    if(locked||guard.current===v)return
    guard.current=v
    setPending(v)
    if(g.prompt)sound('submit',audio)
    const reply=await request('frontier:move',{...actionMeta(g),value})
    if(!reply.ok&&guard.current===v){guard.current=-1;setPending(-1)}
  }
  const selecting=!locked&&seat>=0&&seat===g.actor&&g.legal.length>0
  return <main className="frontier">
    <Brand home={props.home} compact />
    <RussiaMap game={board} choose={selecting?send:undefined} />
    <PlayerPanels {...props} game={board}/>
    <nav className="q-tools" aria-label="Игра">
      <button aria-label="Правила" onClick={props.rules}><BookOpen/></button>
      <button aria-label="Полноэкранный режим" onClick={()=>void fullscreen()}><Maximize/></button>
      <button aria-label="Звук" aria-pressed={enabled&&audio} disabled={!audio}
        onClick={()=>{patch({sound:!enabled});if(!enabled)unlockAudio()}}>{enabled&&audio?<Volume2/>:<VolumeX/>}</button>
      <button aria-label="Настройки" onClick={props.settings}><Settings/></button>
      <LeaveGame room={room} self={self} disabled={!connected} done={()=>{}}/>
    </nav>
    {!g.result&&<NextTurn game={g}/>}
    {!g.result&&<TurnIndicator {...props}/>}
    {!g.prompt&& !g.result&&<small className="q-rotate">Для большей карты поверните телефон</small>}
    <AnimatePresence>
      {g.prompt&&(!g.effect||waiting||g.effect.kind==='hit')&&<QuestionOverlay key={g.version} game={g} seat={seat} locked={locked} audio={audio} animated={animated} send={send}/>}
    </AnimatePresence>
    {g.result&&<Results {...props}/>}
    {room.settings.chat&&<Chat messages={room.chat} closedInitially/>}
  </main>
}
