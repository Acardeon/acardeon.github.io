import type {CSSProperties} from 'react'

export const colors=['#bb3827','#277846','#2162a6']
export const banner=(seat:number)=>({'--flag':colors[seat]} as CSSProperties)

export function Paint(){
  return <defs>
    {[
      ['stone','#fff2c3','#d6ae81','#8b5e41'],['steel','#fbfcf4','#93adb7','#394759'],
      ['enamel','#fff6cf','currentColor','#210f0e'],['brass','#fff5a2','#f4bd55','#865327']
    ].map(([id,left,mid,right])=><linearGradient key={id} id={id} x2="1" y2=".17">
      <stop stopColor={left}/><stop offset=".48" stopColor={mid}/><stop offset="1" stopColor={right}/>
    </linearGradient>)}
    <pattern id="brick" width="7" height="6" patternUnits="userSpaceOnUse">
      <path d="M0 0H7M0 3H7M1 0V3M5 3V6" fill="none" stroke="#432618" strokeWidth=".6" opacity=".55"/>
    </pattern>
    <g id="tower">
      <path d="M-5 5V-12H5V5L7 9H-7Z" fill="url(#stone)"/>
      <path d="M-5 5V-12H5V5L7 9H-7Z" fill="url(#brick)" stroke="none"/>
      <path d="M-7-15H7V-11L5-9H-5L-7-11Z" fill="url(#stone)"/>
      <path d="M-7-15L0-27 7-15Q0-13-7-15" fill="currentColor"/>
      <path d="M0-26L6-15H1Z" fill="#36151b" opacity=".5" stroke="none"/>
      <path d="M-5-16L-1-23" stroke="#ffedac" strokeWidth=".9"/>
      <path d="M-1-3V-6Q0-8 1-6V-3Z" fill="#3c2b21"/>
      <circle cy="-27" r="1.5" fill="#ffd972"/>
    </g>
  </defs>
}

export function Castle({hp}:{hp:number}){
  return <g stroke="#452b1f" strokeWidth="1.1" strokeLinejoin="round">
    <path d="M-20 8V-6L-13-14H12L20-6V8Z" fill="url(#stone)"/>
    <path d="M-11-13H10L14-6H-15Z" fill="currentColor"/>
    <g transform={hp===3?"translate(1 -12)":"translate(0 0)"}>
    <path d="M-1-13V-32" strokeWidth="1.6"/>
    <path className="q-flag" d="M-1-31C5-36 11-27 17-31L13-26 16-23C8-20 6-27-1-23Z" fill="currentColor"/>
    <circle cx="-1" cy="-32" r="1.4" fill="gold"/>
    </g>
    {hp===3&&<use href="#tower" y="-6"/>}
    <use href="#tower" x="-14"/>
    {hp>1 ? <use href="#tower" x="14"/> : <path fill="url(#stone)" d="M9 10V1L12 3 14-1 16 4 20 2 22 10Z"/>}
    <path fill="url(#stone)" d="M-11 10V-6H-7V-3H-4V-6H4V-3H7V-6H11V10Z"/>
    <path fill="url(#brick)" d="M-11-2H11V10H-11Z"/>
    <path d="M-6 10V4Q0-6 6 4V10Z" fill="#67391e" stroke="#ffd889"/>
    <path d="M0 2V10M-4 5H4M-4 8H4" stroke="#261713"/>
  </g>
}

export function Garrison(){
  return <g stroke="#2b2223" strokeWidth="1.15" strokeLinejoin="round" strokeLinecap="round">
    <path fill="currentColor" d="M5-15Q17-17 19-9L14-11Q19-1 16 7L4 5Z"/>
    <path fill="url(#steel)" d="M-9-5L-7 6-11 8V10H-2L0 0 3 10H12L8 6 10-6Z"/>
    <path fill="currentColor" d="M-6-14Q-14-13-12-5L-8-4-10 2Q-1 6 10 2L8-10 5-14Z"/>
    <path fill="url(#brass)" d="M-8-4H7V-1H-8Z"/>
    <path fill="url(#steel)" d="M-12-6L-18-22-17-28-13-24-9-7Z"/>
    <path stroke="#b4761e" strokeWidth="2" d="M-15-8L-6-11M-11-9L-9-3"/>
    <circle cx="-10" cy="-6" r="2.8" fill="url(#steel)"/>
    <path fill="currentColor" d="M-3-24Q0-36 14-28L17-21Q7-27 4-23Z"/>
    <path d="M-10-17Q-10-27 0-27Q8-27 8-18L5-11-3-9-9-12Z" fill="url(#steel)"/>
    <path fill="#202830" d="M-10-19L4-20 0-17-9-16Z"/>
    <path d="M-5-26Q-1-23-3-17M-9-21L6-22" fill="none" stroke="#fff9cf"/>
    <path d="M-7-15V-13M-4-15V-12M-1-15V-13"/>
    <path d="M2-10L10-14 18-11Q19 3 10 7Q1 3 2-10Z" fill="url(#brass)"/>
    <path d="M4-9L10-12 16-10Q16 0 10 4Q4 1 4-9Z" fill="currentColor"/>
    <path d="M10-10L11-6 15-5 11-4 10 1 9-4 5-5 9-6Z" fill="#fff0b0" stroke="none"/>
  </g>
}

export function Piece({seat,hp}:{seat:number;hp:number}){
  return <g className="q-piece" color={colors[seat]}>
    <ellipse rx={hp?24:17} ry="4" cy="10" fill="#422911" opacity=".42"/>
    {hp?<Castle hp={hp}/>:<Garrison/>}
    <path d="M-14 10H14L12 16 14 22H-14L-12 16Z" fill="currentColor" stroke="#4b291a" strokeWidth="1.3"/>
    <path d="M-12 11H12M-12 21H12" stroke="#ffdd88" strokeWidth=".75"/>
    <text textAnchor="middle" y="20" fontSize="11" fontWeight="bold" fill="#fffceb">{hp?8:3}</text>
  </g>
}

export function Rubble(){
  return <g className="q-debris">
    <polygon className="q-flash" points="-22,0 -8,-5 -14,-20 0,-10 12,-22 9,-6 23,2 7,5 12,20 0,10 -14,19 -8,5" fill="#fff5a2" stroke="#ef6815" strokeWidth="4"/>
    {[0,1,2,3,4,5].map(i=><g key={i} transform={'rotate('+(i*60)+')'}>
      <path d="M0 0l6 1 -2 5 -5-2Z" fill={i%2?'#76472c':'#d99e61'} stroke="#53311a"/>
      <circle r="8" fill="#fff1d2" opacity=".6"/>
    </g>)}
  </g>
}
