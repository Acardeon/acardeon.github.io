import type { FrontierView } from '../../../../shared/frontier.js'
import { banner, colors } from './Pieces.js'

export function shotRadius(delta:number,max:number){
  return max===0 ? 0 : 94*Math.abs(delta)/max
}

export function TargetBoard({game:g}:{game:FrontierView}){
  const {answers,correct,closest}=g.reveal!
  const max=Math.max(0,...answers.map(a=>Math.abs(Number(a.label)-Number(correct))))
  return <section className="q-results" aria-label="Результаты вопроса">
    <strong className="q-correct">Верно · {correct}</strong>
    <svg viewBox="-180 -115 360 236" aria-label="Мишень">
      <defs><radialGradient id="q-rim"><stop offset=".83" stopColor="#613118"/><stop offset=".92" stopColor="#d3853f"/><stop offset="1" stopColor="#6d381a"/></radialGradient></defs>
      <circle r="114" fill="url(#q-rim)" stroke="#452111" strokeWidth="2"/>
      <circle r="108" fill="none" stroke="#fdd374" strokeDasharray="1 9" strokeWidth="2"/>
      {[103,86,69,52,35,18,6].map((r,i)=><circle key={i} r={r} fill={i===6?'#ffcd57':i%2?'#d55830':'#fff1c1'} stroke="#803516" strokeOpacity=".3"/>)}
      <circle r="103" fill="url(#vellum)" opacity=".55"/>
      {g.involved.map((seat,index)=>{
        const answer=answers.find(a=>a.seat===seat)
        if(!answer)return null
        const r=shotRadius(Number(answer.label)-Number(correct),max)
        return <g key={seat} transform={'rotate('+[168,12,90][index]+') translate('+r+' 0)'} color={colors[seat]}>
          <g className="q-shot" style={{animationDelay:(.55+index*.47)+'s'}} stroke="#341f13" strokeLinejoin="round">
            <path d="M5-1.6H47V1.6H5Z" fill="#fdcc72"/>
            <path d="M0 0L13-5 10 0 13 5Z" fill="url(#steel)"/>
            <path d="M30 0L40-9H57L49 0 57 9H40Z" fill="currentColor"/>
            <path d="M30 0H50M37 0L44-7M43 0L50-7" stroke="#fff4c2" opacity=".8"/>
          </g>
        </g>
      })}
    </svg>
    <div className="q-hits">{g.involved.map((seat,index)=>{
      const answer=answers.find(a=>a.seat===seat)
      const delta=Number(answer?.label)-Number(correct)
      return <div key={seat} data-won={closest===seat} style={{...banner(seat),animationDelay:(.83+index*.47)+'s,2.4s'}}>
        <strong>{g.players[seat].name}</strong>
        {answer?<><b>{answer.label}</b><small>{delta>0?'+':delta<0?'−':''}{Math.abs(delta)} · {(answer.ms/1000).toFixed(2).replace('.',',')} с</small></>:<small>Нет ответа</small>}
      </div>
    })}</div>
  </section>
}
