import { memo } from 'react'
import { neighbours, regions } from '../../../../shared/frontier.js'

// Generate a shared edge once. Its reverse follows exactly the same control
// points, including around the tight coves of the coast.
const cache = new Map<string,string[]>()
function edge(a:string,b:string) {
  const key = [a,b].sort().join(' ')
  if (!cache.has(key)) {
    const [[x,y],[u,v]] = key.split(' ').map(pair=>pair.split(',').map(Number))
    const dx=u-x, dy=v-y, d=Math.hypot(dx,dy), n=Math.ceil(d/3.6)
    const points=[x+','+y]
    for(let i=1;i<n;i++){
      const t=i/n, phase=x*13+y+u
      const offset=(Math.sin(t*7+phase)*3.2+Math.cos(phase+i*1.72)*1.6+Math.sin(i*3.53)*1.3)*Math.sin(Math.PI*t)
      points.push((x+dx*t-dy/d*offset).toFixed(2)+','+(y+dy*t+dx/d*offset).toFixed(2))
    }
    cache.set(key,[...points,u+','+v])
  }
  const points=cache.get(key)!
  const path=points[0]===a ? points : points.slice().reverse()
  return path.slice(1).map((p,i)=>{
    const [x,y]=p.split(',').map(Number), [u,v]=path[i].split(',').map(Number)
    const mid=(x+u)/2+','+(y+v)/2
    return i===0 ? 'L'+mid : 'Q'+path[i]+' '+mid
  }).join('')+'L'+b
}
const islands: Record<number,string>={
  5:'M239 111Q243 94 260 91L270 75 279 81 265 100 252 100 248 112ZM273 72L284 57 306 46 326 46 318 54 306 53 291 65 288 74Z',
  11:'M484 37L472 30 479 21 492 20 496 29ZM499 24L492 14 504 9 513 16 509 26Z',
  12:'M660 75L673 57 686 58 696 74 680 81 671 73ZM698 69L706 50 715 53 720 64 709 71ZM723 85L734 77 741 79 735 87Z',
  13:'M843 48L852 39 868 42 875 50 855 52ZM879 340l5 8 -4 5 -4 -9ZM880 358l-2 10 -4 -6ZM873 372l-3 9 -3 -3Z',
  14:'M801 284Q811 296 811 311L817 331 815 350 822 368 818 380 811 366 805 367 808 349 803 331 804 315 797 299Z'
}
export const outlines = regions.map((r,i)=>{
  const p=r.shape.split(' ')
  return 'M'+p[0]+p.map((a,j)=>edge(a,p[(j+1)%p.length])).join('')+'Z'+(islands[i]??'')
})
const forests = [[80,218],[125,250],[115,332],[211,215],[190,260],[238,320],[327,170],[349,239],[423,311],[383,304],[445,240],[503,199],[497,271],[483,334],[557,317],[615,181],[634,241],[684,149],[695,248],[718,309],[760,368],[801,134],[871,143],[910,100]]
const ridges = [[135,393],[145,377],[280,189],[277,217],[278,242],[274,280],[289,302],[317,321],[384,327],[467,330],[501,348],[541,355],[580,295],[611,309],[632,342],[673,339],[753,337],[773,390],[598,208],[651,144],[702,169],[738,181],[787,183],[843,124],[878,114],[915,119],[849,274],[510,89],[536,139]]
const rivers=[
  'M93 212Q132 269 174 260T195 302Q221 307 216 329L200 351M142 244Q153 261 172 260',
  'M172 225Q206 218 198 193T212 157M240 198L213 196 199 184',
  'M378 138Q342 184 386 214T384 257Q331 270 380 287T417 339M314 268Q337 306 376 284M378 214Q406 186 398 174',
  'M464 113Q505 146 486 175T512 213Q542 230 512 254T516 341M574 320Q547 301 520 293M552 214Q528 183 496 192',
  'M582 347Q592 288 636 270T669 225Q643 199 680 168T675 115M718 206Q692 243 667 241M608 200Q638 191 654 208',
  'M675 343Q714 340 725 367T757 380Q778 358 754 319M775 114Q812 129 806 162T849 181',
]
const routes=neighbours.flatMap((list,i)=>list.filter(j=>j>i).map(j=>{
  const a=regions[i],b=regions[j]
  return 'M'+a.x+' '+a.y+'Q'+((a.x+b.x)/2+10)+' '+((a.y+b.y)/2-12)+' '+b.x+' '+b.y
})).join('')
export const Landscape=memo(function Landscape(){
  return <g pointerEvents="none">
    <defs>
      <linearGradient id="sand" x2=".28" y2="1">
        <stop stopColor="#f3c477"/><stop offset=".49" stopColor="#ffe7ad"/><stop offset="1" stopColor="#e9b360"/>
      </linearGradient>
      <pattern id="vellum" width="160" height="160" patternUnits="userSpaceOnUse">
        <filter id="fibres"><feTurbulence baseFrequency=".48" numOctaves="3" stitchTiles="stitch"/><feColorMatrix type="saturate" values="0"/></filter>
        <rect width="160" height="160" filter="url(#fibres)" opacity=".34"/>
      </pattern>
      <pattern id="waves" width="83" height="47" patternUnits="userSpaceOnUse">
        <path d="M22 14q4 4 8 0t8 0m-11 4q4 3 8 0M59 38q6 4 12 0t7 0" fill="none" stroke="#e6ffeb" opacity=".3"/>
      </pattern>
      <g id="summit" stroke="#956632" strokeWidth=".85" strokeLinejoin="round">
        <path fill="#dca15b" d="M-13 3L-9-2-6-4-1-15 2-13 6-5 12 3 2 1-3 3-6 1Z"/>
        <path fill="#ac7138" stroke="none" d="M-1-14L1-5 0-3 4 1 11 3 6-4Z"/>
        <path fill="#fff3c6" strokeWidth=".45" d="M-7-3L-1-15 2-13 6-5 2-8 0-6-2-8Z"/>
        <path fill="none" d="M-8 1l4-5m0 4 2-2m6-2 3 4"/>
      </g>
      <g id="pine" stroke="#5d592d" strokeWidth=".65">
        <path d="M0-12L-3-6H-2L-4-3H-2L-5 1Q0 3 5 1L2-3H4L2-6H3Z" fill="#869144"/>
        <path d="M0-10V1H4L1-3H3L1-6H2Z" fill="#555f2d" stroke="none"/><path d="M0 0V4"/>
      </g>
      <path id="continent" d={outlines.join('')} fillRule="nonzero"/>
      <clipPath id="mainland"><use href="#continent"/></clipPath>
    </defs>
    <rect x="-1200" y="-1200" width="3400" height="2900" fill="url(#waves)"/>
    <g fill="none" opacity=".23" stroke="#ebffef" strokeWidth=".8">
      {Array.from({length:41},(_,i)=><path key={i} d={'M'+(i*75-1000)+' -500L'+(i*120-1900)+' 1100M-1200 '+(i*65-1250)+'q1700 530 3400 0'}/>)}
    </g>
    <g fill="#ce9d59" stroke="#885d34" strokeWidth="1.7" strokeLinejoin="round">
      <path d="M-1200-380L-23-160 11 4 85 61 133 102 121 152 68 174 42 155 32 169 56 203 93 220 65 293 12 322 -41 314 -32 441 -1200 552Z"/>
      <path d="M-32 222L70 216 130 308 62 351 34 333 7 346 -25 325 -1200 369V1370H935L880 577 814 543 766 501 762 438 767 375 735 297 656 321 620 344 571 340 504 321 412 305 319 294 194 298 110 395 35 410 -16 386Z"/>
      <path d="M818 406L830 398 842 414 856 416 840 425 834 440 828 421 815 423ZM831 448Q835 488 807 512L778 520 788 501 810 491 820 470Z"/>
      <path fill="none" d="M-40 259L49 269 67 310 47 324 11 316M365 320L405 373 455 370 472 395 510 405 555 447 610 437 637 406 697 389 689 351M412 377L399 402 341 421 316 449 241 435 204 462 129 459 106 480"/>
      <path fill="#5cafb6" d="M212 385Q179 363 183 404L199 433Q226 448 211 422L202 401Z"/>
    </g>
    <use href="#continent" stroke="#fff1bc" strokeWidth="7" strokeOpacity=".35" strokeLinejoin="round"/>
    <use href="#continent" fill="url(#sand)" stroke="#885022" strokeWidth="3" strokeLinejoin="round"/>
    <g clipPath="url(#mainland)">
      <use href="#continent" fill="none" stroke="#a35e23" strokeWidth="12" opacity=".15"/>
      <path d={routes} fill="none" stroke="#9b5b2b" strokeWidth="1.2" strokeDasharray="3 4" opacity=".68"/>
      <path d={rivers.join('')} stroke="#50a4ab" strokeWidth="2" fill="none" opacity=".82"/>
      <path fill="#399199" d="M552 360Q574 356 583 322Q566 346 552 360M98 183q19-7 12 10l-8 5Z"/>
      {forests.map(([x,y],i)=><g key={i} transform={'translate('+x+' '+y+')'} opacity=".84">
        {[-14,-8,0,9,15,3].map((dx,j)=><use key={j} href="#pine" transform={'translate('+dx+' '+[1,-6,-2,-7,3,6][j]+') scale('+(.52+(i+j)%4*.1)+')'}/>)}
      </g>)}
    </g>
    {ridges.concat([[405,417],[433,426],[456,433],[257,468],[285,462],[666,439],[698,430],[729,414],[30,94],[7,111]]).map(([x,y],i)=><g key={i} transform={'translate('+x+' '+y+')'} opacity=".84">
      <use href="#summit" transform="translate(-10 2) scale(.71)"/><use href="#summit"/><use href="#summit" transform="translate(9 5) scale(.62)"/>
    </g>)}
    <rect x="-1200" y="-1200" width="3400" height="2900" fill="url(#vellum)" style={{mixBlendMode:'multiply'}}/>
    <g fontFamily="Georgia,serif" fontStyle="italic" textAnchor="middle" fill="#215f67" letterSpacing="2" fontSize="11">
      <text x="298" y="26">Баренцево море</text><text x="684" y="28">Море Лаптевых</text>
      <text x="922" y="237" transform="rotate(-32 922 237)">Берингово море</text>
      <text x="919" y="413" fontSize="14">Тихий океан</text>
      <text x="316" y="402" fill="#77582f">Казахстан</text><text x="551" y="419" fill="#77582f">Монголия</text>
    </g>
    <g transform="translate(922 323)" fill="#f3dfaa" stroke="#366363">
      <circle r="33" fill="none"/><circle r="29" fill="none" strokeDasharray="1 3" strokeWidth="4"/>
      {[0,45,90,135,180,225,270,315].map((v,i)=><g key={v} transform={'rotate('+v+') scale('+(i%2 ? .62 : 1)+')'}>
        <path d="M0-40L7 0H-7Z"/><path d="M0-40L7 0H0Z" fill="#366363"/>
      </g>)}
      <circle r="5"/><text y="-43" textAnchor="middle" fontSize="12">С</text>
    </g>
  </g>
})
