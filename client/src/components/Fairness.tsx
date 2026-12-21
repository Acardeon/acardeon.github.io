import { useEffect, useRef, useState } from 'react'
import { ShieldAlert, ShieldQuestion } from 'lucide-react'
import type { RoomView } from '../../../shared/game.js'
import { fingerprint, inspectDeal, verifyOrigin } from '../services/audit.js'

type Status='pending'|'match'|'mismatch'|'unknown'
export function useAudit(room:RoomView|null,self:string|null){
  const audit=room?.audit
  const id=room?.game?.id??room?.poker?.id
  const key=id? id+'-'+(room?.poker?.round??0):''
  const [status,set]=useState<Status>('pending')
  const pin=useRef({key:'',value:'',failed:false})
  useEffect(()=>{
    if(!key||!room||!self){set('unknown');return}
    const value=JSON.stringify([audit?.root,audit?.signed?.signature])
    if(pin.current.key!==key){
      pin.current={key,value,failed:false}
      set('pending')
    }
    const current=pin.current
    if(value!==current.value)current.failed=true
    if(current.failed){set('mismatch');return}
    if(!audit||!window.crypto?.subtle){set('unknown');return}
    let fresh=true
    void inspectDeal(room,self).then(ok=>{
      if(!ok)current.failed=true
      if(current===pin.current&&(fresh||current.failed))set(current.failed?'mismatch':'match')
    }).catch(()=>{if(fresh)set('unknown')})
    return ()=>{fresh=false}
  },[room,self,key,audit])
  return status
}
export function AuditIcon({warning}:{warning:boolean}){
  return warning?<ShieldAlert size={18} color="#ff8774"/>:<ShieldQuestion size={18}/>
}
export function Fairness({room,status}:{room:RoomView;status:Status}){
  const a=room.audit
  const [origin,set]=useState('Подпись ещё не проверена')
  const [stamp,setStamp]=useState('')
  useEffect(()=>{
    if(!a)return
    let current=true
    void fingerprint(a).then(s=>{if(current)setStamp(s)}).catch(()=>{if(current)setStamp('')})
    return ()=>{current=false}
  },[a])
  const poker=room.poker
  if(room.club)return <div className="rules-content">{room.club.mode==='checkers'?'Позиция открыта обоим игрокам. Сервер проверяет обязательные взятия и продолжение серии.':'Четыре колоды перемешиваются на сервере перед каждой раздачей. Закрытая карта дилера и остаток колод не передаются игрокам. Независимой проверки нет.'}</div>
  if(room.frontier)return <div className="rules-content"><strong>Квизарион · нет независимой проверки</strong>
    <p>Сервер выбирает вопросы, знает ответы и измеряет время. Участники не видят чужие ответы до подведения итогов. Владелец сервера может их подсмотреть.</p></div>
  if(!a)return <p>Для этой раздачи нет данных проверки.</p>
  const signed=a.signed
  return <div className="rules-content">
    <strong>{status==='mismatch'?'Обнаружено расхождение. Остановите игру.':status==='match'?
      'Видимые карты совпадают с зафиксированной колодой':status==='pending'?'Проверяем карты…':'Проверка недоступна. Откройте игру по HTTPS.'}</strong>
    <p>{poker?'Холдем · раздача № '+poker.round:'Дурак'} · Открыто для проверки карт — {a.openings.length}.</p>
    <p>Сравните этот отпечаток с другими игроками. Он должен быть одинаковым у всех.</p>
    <code style={{overflowWrap:'anywhere'}}>{stamp||'Недоступно'}</code>
    {signed?<><p>RANDOM.ORG · № {signed.random.serialNumber}. Сервис получил отпечаток закрытой колоды и задал порядок перемешивания. {origin}.</p>
      <button className="button secondary" onClick={async()=>{
        set('Проверяем подпись')
        try {set(await verifyOrigin(signed)?'RANDOM.ORG подтвердил подпись':'Подпись недействительна')}
        catch{set('Связь с RANDOM.ORG недоступна. Подпись не проверена')}
      }}>Проверить подпись на RANDOM.ORG</button>
      <p>Для проверки отправляется только подписанный ответ сервиса. Карты и данные игроков остаются в игре.</p>
      <button className="button secondary" onClick={()=>{
        const url=URL.createObjectURL(new Blob([JSON.stringify({jsonrpc:'2.0',id:1,method:'verifySignature',params:signed})],{type:'application/json'}))
        const link=document.createElement('a')
        link.href=url;link.download='random-'+signed.random.serialNumber+'.json';link.click()
        setTimeout(()=>URL.revokeObjectURL(url),2000)
      }}>Скачать запрос для проверки</button></>:<p>Эта раздача не подтверждена RANDOM.ORG. Использована локальная тасовка.</p>}
    <p>{poker?'Проверяем позиции ваших карт, общих карт и показанных рук. Сброшенные руки соперников закрыты.':
      'При сдаче проверяем позиции своих карт и козыря. Позже проверяем, что карты в руке входят в колоду. История добора не проверяется.'}</p>
    {room.game && room.members.some(m => m.bot && m.config?.style === 'cheater') &&
      <p><strong>В партии есть Читер.</strong> Этот бот видит руки игроков и порядок колоды. Он не меняет раздачу.</p>}
    {room.game&&room.settings.cheats&&<p>В режиме «Шулеры» разрешён игровой блеф.</p>}
    <p>Проверка действует с момента подключения к раздаче. Она не доказывает состав скрытой части колоды, отсутствие повторных запросов, подсматривания или изменений программы владельцем сервера.</p>
  </div>
}

// Mount once per deal. Chat updates and opening the audit must not restart the notice.
export function UnsignedNotice(){
  const [shown,setShown]=useState(false)
  useEffect(()=>{
    if(!window.matchMedia('(min-width: 1024px) and (hover: hover) and (pointer: fine)').matches)return
    setShown(true)
    const timeout=window.setTimeout(()=>setShown(false),4500)
    return ()=>window.clearTimeout(timeout)
  },[])
  return shown?<aside className="unsigned-notice" role="status">Эта раздача не подтверждена RANDOM.ORG</aside>:null
}
