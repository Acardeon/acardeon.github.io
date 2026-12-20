import { memo, useRef, useState } from 'react'
import type {PointerEvent} from 'react'
import { Minus, Plus, Scan } from 'lucide-react'
import { neighbours, regions } from '../../../../shared/frontier.js'
import type { FrontierView } from '../../../../shared/frontier.js'
import { Landscape, outlines } from './Landscape.js'
import { colors, Paint, Piece, ScoutFlag } from './Pieces.js'

type Point={x:number;y:number}
const initial={x:0,y:0,k:1}
function measure(points: Map<number,Point>) {
  const [a,b=a]=Array.from(points.values())
  return {x:(a.x+b.x)/2,y:(a.y+b.y)/2,d:Math.hypot(a.x-b.x,a.y-b.y)}
}
function useCamera(){
  const [camera,set]=useState(initial)
  const frame=useRef<HTMLDivElement>(null)
  const pointers=useRef(new Map<number,Point>()).current
  const moved=useRef(false)
  const start=useRef(initial)
  function change(factor:number,from:Point={x:0,y:0},to=from){
    const bounds=frame.current!.getBoundingClientRect()
    set(old=>{
      const k=Math.max(1,Math.min(4,old.k*factor))
      const limit=(v:number,size:number)=>Math.sign(v)*Math.min(Math.abs(v),size*(k-1)/2)
      return {k,x:limit(to.x+(old.x-from.x)*k/old.k,bounds.width),y:limit(to.y+(old.y-from.y)*k/old.k,bounds.height)}
    })
  }
  function point(e:PointerEvent<HTMLDivElement>){
    const box=e.currentTarget.getBoundingClientRect()
    return {x:e.clientX-box.x-box.width/2,y:e.clientY-box.y-box.height/2}
  }
  function down(e:PointerEvent<HTMLDivElement>){
    if(e.button!==0) return
    const p=point(e)
    if(!pointers.size){moved.current=false;start.current={...p,k:camera.k}}
    else moved.current=true
    pointers.set(e.pointerId,p)
    ;(e.target as Element).setPointerCapture(e.pointerId)
  }
  function move(e:PointerEvent<HTMLDivElement>){
    if(!pointers.has(e.pointerId))return
    const before=measure(pointers),p=point(e)
    if(!moved.current && Math.hypot(start.current.x-p.x,start.current.y-p.y)<6)return
    moved.current=true
    pointers.set(e.pointerId,p)
    const after=measure(pointers)
    change(before.d && after.d ? after.d/before.d : 1,before,after)
  }
  const up=(e:PointerEvent)=>{pointers.delete(e.pointerId)}
  return {camera,change,reset:()=>set(initial),moved,pointers,handlers:{ref:frame,onPointerDown:down,onPointerMove:move,onPointerUp:up,onLostPointerCapture:up,onPointerCancel:up}}
}

function Battle({g}:{g:FrontierView}){
  if(g.target<0||g.involved.length===1||g.effect)return null
  const r=regions[g.target]
  const origin=regions[neighbours[g.target].find(i=>g.owners[i]===g.actor)??-1]
  return <g pointerEvents="none">
    {origin&&<path d={'M'+origin.x+' '+origin.y+' Q'+(origin.x+r.x)/2+' '+(Math.min(origin.y,r.y)-40)+' '+r.x+' '+r.y} className="q-march" stroke={colors[g.actor]} strokeWidth="5" strokeDasharray="9 6" fill="none"/>}
    <path d={outlines[g.target]} stroke="#ffed90" strokeWidth="3" fill="none"/>
  </g>
}

export const Atlas=memo(function Atlas({game:g,choose}:{game?:FrontierView;choose?:(i:number)=>void}){
  const [hover,setHover]=useState(-1)
  const owners=g?.owners??[0,0,0,0,0,0,1,1,1,1,2,1,2,2,2]
  const hp=regions.map((_,i)=>g?g.players.find(p=>p.fort===i)?.shields??0:[1,7,12].includes(i)?3:0)
  const focus=choose&&g?.legal.includes(hover)?hover:-1
  const cost=(i:number)=>g?.phase==='BASE'||hp[i]?8:3
  return <svg className="q-world" viewBox={g ? '0 0 1000 500' : '155 44 322 282'}
    preserveAspectRatio={g ? 'xMidYMid meet' : 'xMidYMid slice'} aria-label="Игровая карта России" onPointerLeave={()=>setHover(-1)}>
    <Paint/><Landscape/>
    <defs>{outlines.map((d,i)=><clipPath id={'q-area-'+i} key={i}><path d={d}/></clipPath>)}</defs>
    {regions.map((r,i)=>{
      const owner=owners[i], color=colors[owner]??'#9a652e'
      const active=!!choose&&!!g?.legal.includes(i)
      const flag=g?.flags?.find(f=>f.land===i)
      const claimed=g?.effect?.kind==='scout'&&g.effect.lands.includes(i)
      const transfer=g?.effect?.kind==='capture'?g.effect.lands.indexOf(i):-1
      const name=(active&&owner===g?.actor?'Восстановить башню · ':'')+r.name+' · '+cost(i)+' очк. · '+(g?.players[owner]?.name??(flag?'Флаг · '+g!.players[flag.seat].name:g?'Свободно':'Россия'))
      return <g key={r.name}>
        <path d={outlines[i]} className={active?'q-land open':claimed?'q-land q-settled':'q-land'} stroke={color} strokeLinejoin="round" strokeWidth="1.2"
          fill={color} fillOpacity={owner<0?0:.13} tabIndex={active?0:undefined} role={active?'button':undefined} aria-label={name}
          onPointerEnter={active?()=>setHover(i):undefined} onPointerLeave={active?()=>setHover(-1):undefined} onFocus={()=>setHover(i)} onBlur={()=>setHover(-1)}
          onClick={active?()=>choose(i):undefined} onKeyDown={e=>{if(active&&!e.repeat&&(e.key==='Enter'||e.key===' ')){e.preventDefault();choose(i)}}}>
          <title>{name}</title>
        </path>
        <g pointerEvents="none" clipPath={'url(#q-area-'+i+')'}>
          {owner>=0&&<g key={owner} className={claimed?"q-annex":undefined}>
            <circle className="q-spread" cx={r.x} cy={r.y} r="230" fill={color} opacity=".06"/>
            <path d={outlines[i]} stroke={color} strokeWidth="13" opacity=".27" fill="none"/>
            <path d={outlines[i]} stroke={color} strokeWidth="6" fill="none"/>
          </g>}
          {transfer>=0&&g?.effect&&<path key={g.version} className="q-transfer" d={outlines[i]}
            style={{animationDelay:(transfer*40)+'ms'}} fill={colors[g.effect.from]} fillOpacity=".42"
            stroke={colors[g.effect.from]} strokeWidth="12"/>}
          {active&&<path className="q-available" d={outlines[i]} fill="#fff6ad" fillOpacity=".14" stroke="#fff299" strokeWidth="4"/>}
        </g>
      </g>
    })}
    {g&&<Battle g={g}/>}
    {focus>=0&&<path d={outlines[focus]} pointerEvents="none" className="q-glow" fill="#fff8b6" fillOpacity=".25" stroke="#ffd241" strokeLinejoin="round" strokeWidth="4"/>}
    <g pointerEvents="none" textAnchor="middle">
      {regions.map((r,i)=>{
        const flag=g?.flags?.find(f=>f.land===i)
        const removing=g?.effect?.kind==='scout'
        const occupied=owners[i]>=0
        return <g key={i} transform={'translate('+r.x+' '+r.y+')'}>
          <text className="q-label" y={occupied?33:flag&&!removing?19:3}>{r.name}</text>
          {occupied&&<g className={flag?'q-new-guard':undefined} transform={focus===i?'scale(1.13)':'scale(1)'}>
            <Piece key={owners[i]+'-'+hp[i]} seat={owners[i]} hp={hp[i]}/>
          </g>}
          {flag&&<ScoutFlag seat={flag.seat} removing={removing}/>}
        </g>
      })}
      {focus>=0&&<g transform={'translate('+regions[focus].x+' '+(regions[focus].y-(owners[focus]<0?24:46))+')'}>
        <rect x="-45" y="-10" width="90" height="18" rx="4" fill="#432718" stroke="#ffdd82"/>
        <text fill="#fff6cc" fontSize="11" y="3">{owners[focus]===g?.actor?'Ремонт +1':regions[focus].name+' · '+cost(focus)}</text>
      </g>}
    </g>
  </svg>
},(a,b)=>a.game?.id===b.game?.id && a.game?.version===b.game?.version &&
  a.game?.effect?.kind===b.game?.effect?.kind && !!a.choose===!!b.choose)

export function RussiaMap({game,choose}:{game:FrontierView;choose?:(i:number)=>void}){
  const {handlers,camera,change,reset,moved,pointers}=useCamera()
  return <>
    <div className="q-sea" {...handlers} onClickCapture={e=>{if(e.detail && (moved.current||pointers.size>0))e.stopPropagation()}}>
      <div className="q-camera" style={{transform:'translate('+camera.x+'px,'+camera.y+'px) scale('+camera.k+')'}}>
        <Atlas game={game} choose={choose}/>
      </div>
    </div>
    <div className="q-zoom">
      <button aria-label="Приблизить" onClick={()=>change(1.4)}><Plus/></button>
      {camera.k>1&&<><button aria-label="Вся карта" onClick={reset}><Scan/></button><button aria-label="Отдалить" onClick={()=>change(1/1.4)}><Minus/></button></>}
    </div>
  </>
}
