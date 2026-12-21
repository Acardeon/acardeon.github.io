import { useEffect, useRef, useState } from 'react'
import { motion, useIsPresent, useReducedMotion } from 'framer-motion'
import { Globe, FlaskConical, Trophy, Telescope, MapPin, BookOpen, Check, Delete, DraftingCompass, Feather, Film, Gamepad2, Play, Swords } from 'lucide-react'
import type { FrontierView } from '../../../../shared/frontier.js'
import { Avatar } from '../../components/Avatar.js'
import { useLive } from '../../stores/live.js'
import { sound } from '../../services/audio.js'
import { banner, colors, Siege } from './Pieces.js'
import { TargetBoard } from './TargetBoard.js'

function CategoryBanner({topic}:{topic:string}){
  const emblems = new Map<string,readonly [string,React.ReactNode]>([
  ['Литература',['#803e9a',<><BookOpen/><Feather className="q-feather"/></>]],
  ['Математика',['#295ca9',<><DraftingCompass/><b>π</b></>]],
  ['История',['#912b39',<Swords/>]],['Кино',['#bf551f',<Film/>]],
  ['Музыка',['#28754a',<svg viewBox="0 0 32 40" fill="none" stroke="currentColor" strokeWidth="2.3" strokeLinecap="round"><path d="M12 27C4 16 26 15 24 26C22 35 3 30 7 20C10 13 27 9 18 2C10 11 22 29 18 36Q15 41 11 36"/><circle cx="12" cy="35" r="2" fill="currentColor"/></svg>]],
  ['География',['#116570',<Globe/>]],['Химия',['#75367c',<FlaskConical/>]],
  ['Спорт',['#9b551b',<Trophy/>]],['Астрономия',['#354293',<Telescope/>]],['Россия',['#306642',<MapPin/>]],
  ['Игры',['#107f80',<Gamepad2/>]]
] as const)
  const [color,icon]=emblems.get(topic)??['#956034',<BookOpen/>]
  return <div className="q-ribbon" style={{backgroundColor:color}}><span>{icon}</span></div>
}

type Props={game:FrontierView;seat:number;send:(v:number)=>void;locked:boolean;audio:boolean;animated:boolean}
export function questionKey(entry:string,key:string){
  if(key==='Delete')return ''
  if(key==='Backspace')return entry.slice(0,-1)
  return /^[0-9]$/.test(key)&&entry.length<9 ? (entry+key).replace(/^0(?=\d)/,'') : entry
}
function Standard({g,seats}:{g:FrontierView;seats:number[]}){
  return <div className="q-standards">{seats.map(i=><div key={i} style={banner(i)}>
    <Avatar name={g.players[i].avatar}/><strong>{g.players[i].name}</strong>
    <b>{g.players[i].score} {g.answered.includes(i)&&<Check size={16}/>}</b>
  </div>)}</div>
}

function Hourglass({game:g}:{game:FrontierView}){
  const bar=useRef<HTMLElement>(null)
  const offset=useLive(s=>s.clockOffset)
  useEffect(()=>{
    const ms=Math.max(0,g.deadline-Date.now()-offset)
    const fraction=Math.min(1,ms/Math.max(1,g.deadline-g.start))
    const animation=bar.current?.animate?.([{height:fraction*100+'%'},{height:'0%'}],{duration:ms,fill:'both'})
    return ()=>animation?.cancel()
  },[offset,g.start,g.deadline])
  return <span className="q-hourglass" aria-hidden="true"><i ref={bar}/></span>
}

export function QuestionOverlay({game:g,seat,send,locked,audio,animated}:Props){
  const present=useIsPresent()
  const reduced=useReducedMotion()
  const [entry,setEntry]=useState('')
  const offset=useLive(s=>s.clockOffset)
  const [exploded,explode]=useState(false)
  const fort=g.players.find(p=>p.fort===g.target && g.target>=0)
  const impact=!!fort && (g.effect?.kind==='hit'||g.effect?.kind==='capture')
  const impactTime=g.start+(g.choices.length?1450:1950)
  useEffect(()=>{
    if(!impact||!present||exploded||!animated||reduced)return
    const ms=impactTime-Date.now()-offset
    if(ms < -350)return
    const timer=setTimeout(()=>{
      sound('tower',audio)
      explode(true)
    },Math.max(0,ms))
    return ()=>clearTimeout(timer)
  },[impact,present,exploded,impactTime,offset,audio,animated,reduced])
  const watching=!g.involved.includes(seat)
  const disabled=!present||locked||watching||g.mine!==null||!!g.reveal
  const multiple=g.choices.length>0
  function press(key:string){
    if(disabled)return
    if(multiple){
      if(/^[1-4]$/.test(key))send(Number(key)-1)
    }else if(key==='Enter'){
      if(entry)send(Number(entry))
    }else{
      setEntry(old=>questionKey(old,key))
      sound('keypad',audio)
    }
  }
  useEffect(()=>{
    function handle(e:KeyboardEvent){
      if(!present||e.defaultPrevented||e.metaKey||e.ctrlKey||e.altKey||e.isComposing||document.querySelector('dialog[open]'))return
      if(e.target instanceof Element && e.target.closest('input,textarea,select,[contenteditable=true],.chat'))return
      if(e.key==='Enter'&&e.target instanceof Element&&e.target.closest('button:not(.q-keypad button)'))return
      if(!(multiple?/^[1-4]$/:/^(?:[0-9]|Delete|Backspace|Enter)$/).test(e.key))return
      e.preventDefault()
      if(!e.repeat)press(e.key)
    }
    window.addEventListener('keydown',handle)
    return ()=>window.removeEventListener('keydown',handle)
  })
  const title=g.final?'Финал · за 1 очко':g.flags?.length?'Разведка':g.involved.length===1?'Восстановление башни':g.choices.length?'Дуэль':g.involved.length===2?'Решающий вопрос':'Кто ближе?'
  const note=g.reveal?g.summary:watching?'Отвечают '+g.involved.map(s=>g.players[s].name).join(' и '):
    g.mine!==null?'Ваш ответ принят · Ждём остальных':multiple?'Выберите вариант · 1–4':'При равной точности побеждает самый быстрый'
  const [first,...rest]=g.involved
  const status=multiple||g.reveal?null:<output aria-label="Числовой ответ">{g.mine??(entry||(watching?'Идёт ответ':'Введите число'))}</output>
  return <motion.div className="q-shade q-question" data-multiple={multiple} style={{pointerEvents:present?'auto':'none'}}
    initial={{opacity:0}} animate={{opacity:1}} exit={{opacity:0}} transition={{duration:animated && !reduced ? .16 : 0}}>
    <section className="q-sheet" aria-label={title}>
      <header className="q-scroll">
        <CategoryBanner topic={g.topic??''}/>
        <small>{g.topic} · {title}</small>
        <h2>{g.prompt}</h2>
      </header>
      <div className="q-desk">
        <Standard g={g} seats={[first]}/>
        <div className="q-wood" data-watching={watching}>
          {multiple?<div className="ru-options">{g.choices.map((choice,i)=>{
            const marks=g.reveal?.answers.filter(a=>a.label===choice)??[]
            const state=g.reveal?(choice===g.reveal.correct?'correct':marks.length?'wrong':'idle'):g.mine===i?'picked':''
            const seats=g.reveal?g.involved.filter(s=>marks.some(a=>a.seat===s)):g.mine===i?[seat]:[]
            const face=seats.length===3
              ? 'linear-gradient(104deg,'+colors[seats[0]]+' 33.33%,'+colors[seats[1]]+' 33.33% 66.67%,'+colors[seats[2]]+' 66.67%)'
              : seats.length===2
              ? 'linear-gradient(104deg,'+colors[seats[0]]+' 50%,'+colors[seats[1]]+' 50%)'
              : colors[seats[0]]
            return <button key={i} data-painted={!!face} style={{'--face':face} as React.CSSProperties} data-state={state} aria-pressed={g.mine===i} disabled={disabled} onClick={()=>press(String(i+1))}>
              <small>{i+1}</small><span>{choice}</span><b>{marks.map(a=><i style={banner(a.seat)} key={a.seat} title={g.players[a.seat].name} aria-label={g.players[a.seat].name}/>)}</b>
            </button>
          })}</div>:g.reveal?<TargetBoard game={g}/>:<div className="q-input">
            {status}
            <div className="q-keypad">
              {['7','8','9','0','Backspace','4','5','6','1','2','3','Enter'].map(k=>
                <button key={k} type="button" className={k==='Enter'?'q-send':''}
                  aria-label={k==='Backspace'?'Стереть цифру':k==='Enter'?'Ответить':k}
                  disabled={disabled||((k==='Enter'||k==='Backspace')&&!entry)}
                  onClick={()=>press(k)}>{k==='Backspace'?<Delete/>:k==='Enter'?g.mine!==null?<Check/>:<Play fill="currentColor"/>:k}</button>)}
            </div>
          </div>}
          {impact&&exploded&&animated&&!reduced&&<Siege seat={g.effect!.from} left={g.effect!.kind==='capture'?0:fort!.shields}/>}
          <Hourglass game={g}/>
        </div>
        <Standard g={g} seats={rest}/>
      </div>
      {multiple && <div className="q-mobile-ranks"><Standard g={g} seats={g.players.map((_,i)=>i)}/></div>}
      <footer role="status">{note}</footer>
      {g.phase==='DUEL'&&<div className="q-cross" aria-hidden="true">{[1,-1].map(side=>
        <svg key={side} viewBox="-20 -65 40 95"><path d="M0-62L7-45 5 1H-5L-7-45Z" fill="url(#steel)" stroke="#472815" strokeWidth="2"/>
          <path d="M-17-2H17V4H3V22H-3V4H-17Z" fill="url(#brass)" stroke="#492508" strokeWidth="2"/></svg>)}</div>}
    </section>
  </motion.div>
}
