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
        <path stroke="#643e17" opacity=".14" strokeWidth=".65" d="M8 20l5 1m35 101l8 -2M24 64l9 1M71 32l6 -1M128 91l8 3M103 54h4M122 146l4 -1M19 141h7M95 115h6M61 79l4 -2M141 23h7"/>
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
    <Borderlands/>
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
    <rect x="-1200" y="-1200" width="3400" height="2900" fill="url(#vellum)"/>
    <g fontFamily="Georgia,serif" fontStyle="italic" textAnchor="middle" fill="#215f67" letterSpacing="2" fontSize="11">
      <text x="298" y="26">Баренцево море</text><text x="684" y="28">Море Лаптевых</text>
      <text x="922" y="237" transform="rotate(-32 922 237)">Берингово море</text>
      <text x="919" y="413" fontSize="14">Тихий океан</text>
      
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

// The same edge generator as the provinces, but this layer never accepts a move.
function coast(shape:string,closed=true){
  const a=shape.split(' ')
  return 'M'+a[0]+a.slice(1).map((v,i)=>edge(a[i],v)).join('')+(closed?edge(a.at(-1)!,a[0])+'Z':'')
}
const countries=[
  '-520,-120 -210,-12 -93,17 -58,68 -18,100 5,70 33,61 40,47 78,54 92,68 125,76 108,82 102,109 114,131 102,155 80,162 74,177 40,183 20,167 33,139 11,154 7,177 23,203 39,196 62,199 50,217 61,239 42,250 34,276 65,289 82,311 64,337 39,348 63,359 52,381 30,375 16,350 -19,342 -41,366 -20,388 14,393 52,381 98,411 121,414 153,440 164,415 150,388 176,361 205,348 238,359 266,344 301,339 327,354 349,337 379,341 401,329 430,346 461,357 489,366 513,390 532,371 572,381 599,367 634,385 651,360 681,355 703,377 736,371 733,407 756,423 750,466 736,474 724,496 701,515 709,541 684,564 677,594 661,585 633,536 657,500 643,479 608,504 602,556 577,609 578,680 516,722 501,794 -540,895',
  '818,406 832,396 843,411 858,416 838,426 834,441 828,424 812,426',
  '830,444 837,461 822,475 820,494 795,520 755,542 731,543 741,527 774,520 798,496 818,467',
  '1006,68 1049,50 1101,37 1168,76 1245,197 1122,163 1071,226 1022,212 1047,164 1000,143 1028,118 997,108',
].map(s=>coast(s)).join('')
const borders=[
 '5,70 18,93 45,90 60,102 66,85 91,79 108,82','45,90 59,108 39,140 33,139',
 '23,203 34,195 50,217','1,207 36,223 61,239','-22,231 6,242 42,250','6,242 12,267 34,276',
 '-93,257 -19,259 12,267 0,291 36,303 65,289','0,291 -13,310 4,320 -19,342',
 '52,381 44,409 89,436 111,431 121,414','89,436 99,459 128,466 153,440','111,431 136,479 180,481 190,425',
 '214,422 248,411 267,428 298,421 315,442 350,434 389,418 400,391 424,376 430,346',
 '315,442 312,463 271,481 264,514','400,391 413,422 380,454 345,468 349,510',
 '489,366 471,386 490,412 518,419 555,447 602,438 623,415 660,407 671,386 703,377',
 '750,466 705,455 677,478 657,500','633,536 679,535 698,526','349,510 389,483 454,501 470,489 530,504 566,516 582,542',
].map(s=>coast(s,false)).join('')
const woods=[[25,98],[73,109],[86,133],[59,153],[3,210],[23,257],[15,285],[40,320],[84,420],[237,376],[377,365],[443,372],[526,396],[611,395],[697,399],[705,434],[732,445],[636,452],[572,462],[492,453],[800,506],[833,416],[1091,128]]
const countryLabels:[string,number,number][]=[
 ['Норвегия',53,74],['Финляндия',70,145],['Беларусь',23,281],['Украина',21,330],
 ['Эстония',39,207],['Латвия',28,220],['Литва',15,236],['Польша',-10,252],
 ['Азербайджан',140,451],['Грузия',74,411],['Казахстан',316,399],['Монголия',563,410],['Китай',520,478],['КНДР',687,492],['Япония',865,467]]
const Borderlands=memo(function Borderlands(){
  return <g aria-hidden="true">
    <defs>
      <clipPath id="q-borderlands"><path d={countries}/></clipPath>
      <linearGradient id="q-amber" x2=".15" y2="1"><stop stopColor="#ae804e"/><stop offset=".54" stopColor="#c3955b"/><stop offset="1" stopColor="#835739"/></linearGradient>
    </defs>
    <path d={countries} fill="url(#q-amber)" stroke="#764927" strokeWidth="2"/>
    <g clipPath="url(#q-borderlands)">
      <path d={countries} fill="none" stroke="#613718" strokeWidth="10" opacity=".23"/>
      <path d={borders} fill="none" stroke="#68401f" strokeWidth="1.4" opacity=".88"/>
      <path d="M194 354Q171 383 189 402L187 431Q177 457 203 467T214 434L202 404 216 384 211 373ZM262 391l-11 17 10 8 11-14ZM353 407q22-13 32-10l-18 7Z" fill="#52959a" stroke="#86653c"/>
      <path d="M32 273Q18 292 38 304T26 361 M120 430Q141 471 204 449 M375 336Q412 372 384 392T342 413 M595 367Q617 390 658 383T707 426Q687 443 670 480 M405 464Q468 479 538 463T605 513 M59 112Q42 122 52 149T20 168" stroke="#50878b" strokeWidth="1.8" fill="none"/>
      <path d="M-32 251L20 280 18 326 143 459 240 390 379 355 527 405 622 382 716 421 681 503" fill="none" stroke="#614331" strokeDasharray="2 4"/>
      {woods.map(([x,y],i)=><g key={i} transform={'translate('+x+' '+y+')'} opacity=".85">
        {[-10,-5,0,6,11,3].map((a,j)=><use key={j} href="#pine" transform={'translate('+a+' '+[2,-2,-6,-2,2,4][j]+') scale(.69)'}/>)}
      </g>)}
      {[[20,76],[57,88],[91,428],[129,447],[335,466],[372,449],[460,390],[412,477],[521,502],[573,501],[655,423],[682,446],[814,480],[1056,87]].map(([x,y],i)=><g key={i} transform={'translate('+x+' '+y+') scale(.83)'}>
        <use href="#summit" x="-10" y="4"/><use href="#summit"/><use href="#summit" x="11" y="3"/>
      </g>)}
      <path d={countries} fill="#371e0e" opacity=".16"/>
    </g>
    <g textAnchor="middle" fontFamily="Georgia,serif" fontStyle="italic" fill="#442912" letterSpacing=".45" stroke="#edc485" strokeOpacity=".5" strokeWidth="1.7" paintOrder="stroke">
      {countryLabels.map(([name,x,y])=><text key={name} x={x} y={y} fontSize={y>=200&&y<270||x===140?6:x<120?8:11}>{name}</text>)}
    </g>
  </g>
})
