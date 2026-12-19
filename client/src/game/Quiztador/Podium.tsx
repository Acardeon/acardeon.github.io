import type { ReactNode } from 'react'
import { Crown, Trophy } from 'lucide-react'
import type { FrontierView } from '../../../../shared/frontier.js'
import { Avatar } from '../../components/Avatar.js'
import { banner } from './Pieces.js'

function Herald(){
  return <svg className="q-host-art" viewBox="0 0 145 225" aria-hidden="true">
    <g stroke="#402435" strokeWidth="2.3" strokeLinejoin="round" strokeLinecap="round">
      <path d="M37 145L48 206H61L73 145M70 154L79 203H93L100 146" fill="#58446c"/>
      <path d="M43 190H63L62 201Q84 207 72 215H42ZM77 190H96L95 201Q121 210 105 215H78Z" fill="#53303a"/>
      <path d="M41 193H65M75 193H97" stroke="#dc973a" strokeWidth="4"/>
      <path d="M48 82Q21 84 19 124L28 151 44 146 40 122 58 99Z" fill="#9264a8"/>
      <path d="M24 144L40 139 47 152 39 163 29 159Z" fill="#f3d9ac"/>
      <path d="M80 82Q96 84 104 111L118 100 129 113Q103 151 81 125Z" fill="#7b4e92"/>
      <path d="M109 105L116 99Q116 85 121 88L124 94 139 89Q146 93 132 102L125 109Z" fill="#f4b77a"/>
      <path d="M43 88Q67 70 90 91L87 130 106 174Q64 193 30 170L46 129Z" fill="#694188"/>
      <path d="M49 89L71 113 84 90 77 129 90 176 64 179 56 136Z" stroke="none" fill="#a772b5"/>
      <path d="M31 169Q66 188 104 172M46 128L88 129" stroke="#edb851" strokeWidth="5"/>
      <circle cx="69" cy="129" r="6" fill="#ffe59a"/>
      <path d="M39 82Q28 65 39 39L86 29 91 56 80 82Z" fill="#733d2f"/>
      <path d="M49 78L68 82 90 76 101 94 88 91 77 102 66 93 50 99 46 90 33 90Z" fill="#fff5ce"/>
      <path d="M54 46Q71 29 91 44L93 55 103 62 94 66Q92 86 76 86 58 85 54 68 39 69 44 58 46 53 53 58Z" fill="#f6bc83"/>
      <path d="M57 53Q67 52 76 41L93 48 97 38 55 31 44 50Z" fill="#823f26"/>
      <path d="M68 57Q72 52 76 56M85 55Q88 52 90 55M71 69Q79 72 87 68 85 83 71 69" fill="#642e28"/>
      <path d="M54 68Q60 89 78 87L71 95 59 87Z" fill="#7f3928"/>
      <path d="M34 44Q14 20 57 17L85 23 98 37 59 42Z" fill="#9562a5"/>
      <path d="M25 47L99 31Q110 36 96 40L30 55Z" fill="#604080"/>
      <path d="M47 40Q30 9 2 16L13 22 7 24Q22 35 33 31Z" fill="#fff1d2"/>
      <circle cx="47" cy="42" r="6" fill="#ffcc57"/>
    </g>
  </svg>
}

function Knight(){
  return <svg className="q-host-art" viewBox="0 0 145 225" aria-hidden="true">
    <g stroke="#392937" strokeWidth="2.3" strokeLinejoin="round" strokeLinecap="round">
      <path d="M53 74L105 78Q114 159 137 204L48 193Z" fill="#a12f35"/>
      <path d="M102 91Q106 149 131 201" fill="none" stroke="#ebaa3a" strokeWidth="4"/>
      <path d="M49 143L45 198H64L75 153 85 198H105L99 142Z" fill="#647182"/>
      <path d="M43 172L66 175 62 219H28Q18 206 42 201ZM81 173H107L109 219H77Q67 210 85 203Z" fill="url(#steel)"/>
      <path d="M45 191L63 193M86 191H105M31 211H60M78 211H106" fill="none"/>
      <path d="M54 74Q30 71 30 111L12 122 23 137Q51 132 60 100Z" fill="url(#steel)"/>
      <path d="M11 131L7 202 14 216 20 201 17 130Z" fill="url(#steel)"/>
      <path d="M3 141H29M15 137V109" stroke="#d8a43f" strokeWidth="6"/>
      <path d="M9 115Q21 109 26 118L24 128 9 130Z" fill="#515967"/>
      <path d="M48 113L33 168 106 171 95 116Z" fill="#b4353a"/>
      <path d="M33 166L105 170M59 128L54 168" stroke="#e9b34c" strokeWidth="4"/>
      <path d="M45 74Q66 65 92 74L107 99 92 134 49 128 38 105Z" fill="url(#steel)"/>
      <path d="M34 98Q28 68 58 73L49 95ZM79 93Q81 61 113 84L118 98Z" fill="url(#brass)"/>
      <path d="M44 76L57 91 88 76 80 67 52 61Z" fill="#a42c38"/>
      <path d="M63 38Q60-1 116 11L109 16 127 27 93 28Q74 20 70 45Z" fill="#bc4046"/>
      <path d="M40 43Q47 15 73 26 94 32 91 64L84 77 58 78 37 58Z" fill="url(#steel)"/>
      <path d="M37 45L85 42 78 63 42 61Z" fill="#292638"/>
      <path d="M48 52H51M65 51H68" stroke="#fff5b0" strokeWidth="4"/>
      <path d="M34 57L52 54 82 57 75 78 54 84 36 75Z" fill="url(#steel)"/>
      <path d="M44 63V71M51 62V74M59 62V74M67 63V71"/>
      <circle cx="84" cy="57" r="4" fill="#f7bb47"/>
      <path d="M104 94L137 104Q137 157 104 174 72 154 72 104Z" fill="url(#brass)"/>
      <path d="M104 102L130 109Q130 150 104 165 80 148 79 109Z" fill="#ab3132"/>
      <path d="M104 112L109 128 120 132 109 137 104 151 99 137 88 132 99 128Z" fill="#ffdc7f"/>
    </g>
  </svg>
}

function Town(){
  return <svg className="q-skyline" viewBox="0 0 900 190" preserveAspectRatio="none" aria-hidden="true">
    <path d="M0 85Q140 140 289 80T580 87T900 54V190H0Z" fill="#b89961" opacity=".3"/>
    {[0,1,2,3,4,5,6,7,8,9,10,11,12].map(i=><g key={i} transform={'translate('+i*72+' '+[58,8,75,43,20][i%5]+')'}>
      <path d="M0 190V60H65V190Z" fill="#a07c4a"/>
      <path d="M-9 62L32 4 73 62Z" fill="#b36b41"/>
      <path d="M15 95V76H24V95ZM40 95V76H49V95Z" fill="#614129"/>
      <path d="M32 5V-20L56-14 32-6" stroke="#71472d" strokeWidth="3" fill="#a5523b"/>
    </g>)}
  </svg>
}

function Medal({rank}:{rank:number}){
  return <svg viewBox="0 0 100 112" className="q-medal" aria-hidden="true">
    <path d="M4 5H96V61Q96 92 50 108 4 92 4 61Z" fill="url(#steel)" stroke="#473a34" strokeWidth="4"/>
    <path d="M11 12H89V61Q89 85 50 100 11 85 11 61Z" fill={rank===1?'#ffdf82':rank===2?'#e7ebf3':'#e9ad82'} stroke="#645147" strokeWidth="2.5"/>
    <path d="M16 17H84L16 63Z" fill="#fff" opacity=".31"/>
    <text x="50" y="77" textAnchor="middle" fill="#462e25" fontWeight="bold" fontSize="76">{rank}</text>
  </svg>
}

export function Podium({game:g,seat,children}:{game:FrontierView;seat:number;children:ReactNode}){
  const [winner]=g.result!.winners
  if(winner===undefined)return <div className="q-shade"><section className="q-end">
    <h2>{g.summary}</h2>{children}
  </section></div>
  const places=g.result!.places??g.players.map((_,i)=>i).sort((a,b)=>g.players[b].score-g.players[a].score)
  const lands=g.owners.filter(s=>s===winner).length
  const difference=g.players[winner].score-g.players[places[1]].score
  return <div className="q-shade q-ceremony">
    <section className="q-end q-podium" aria-label="Итоги партии">
      <header><Trophy/><h2>{winner===seat?'Вы победили!':g.summary}</h2><Trophy/></header>
      <div className="q-remarks">
        <p>{lands===g.owners.length?'Вся карта завоёвана!':g.result!.decided?'Исход битвы решил последний вопрос!':'Под знаменем победителя '+lands+' из '+g.owners.length+' областей!'}</p>
        <p>{g.result!.decided?'Решающее очко достаётся победителю.':difference===1?'Всё решило одно очко!':'Кто возьмёт верх в следующей битве?'}</p>
      </div>
      <div className="q-yard">
        <Town/><Herald/>
        <div className="q-steps">
          {[2,1,3].map(rank=>{
            const i=places[rank-1], p=g.players[i]
            return <div className="q-step" data-place={rank} key={rank} style={banner(i)}
              aria-label={rank+' место · '+p.name+' · '+p.score+' очк.'}>
              {rank===1&&<Crown className="q-laurel"/>}
              <Avatar name={p.avatar}/>
              <div className="q-rank-name"><strong title={p.name}>{p.name}</strong><span>{p.score} очк.</span></div>
              <div className="q-plinth"><Medal rank={rank}/></div>
            </div>
          })}
        </div>
        <Knight/>
      </div>
      <footer>{children}</footer>
    </section>
  </div>
}
