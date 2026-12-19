import type { RoomView, Card, SignedOrder } from '../../../shared/game.js'

async function hash(input:string){
  const bytes=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(input))
  return Array.from(new Uint8Array(bytes),n=>n.toString(16).padStart(2,'0')).join('')
}
export async function fingerprint(audit:NonNullable<RoomView['audit']>){
  return hash(JSON.stringify([audit.root,audit.signed?.signature??null,audit.signed?.random.data??null]))
}
export async function inspectDeal(room:RoomView,self:string){
  const a=room.audit, poker=room.poker, game=room.game
  if(!a||(!game&&!poker))return false
  const n=poker?52:room.settings.deckSize
  const id=poker?.id??game?.id
  const root=await hash(JSON.stringify(['CardsOnline/v1',id,poker?.round??0,a.order,a.slots]))
  if(root!==a.root||a.slots.length!==n||new Set(a.slots).size!==n||
    new Set(a.order).size!==a.order.length||a.order.length<2)return false
  const r=a.signed?.random
  if(a.signed&&(!r||r.userData.commitment!==root||r.method!=='generateSignedIntegers'||
      r.n!==n||r.min!==0||r.max!==n-1||r.replacement!==false||r.pregeneratedRandomization!=null||
      r.data.length!==n||new Set(r.data).size!==n||r.data.some(i=>!Number.isInteger(i)||i<0||i>=n)))return false
  if(game&&JSON.stringify(game.players.map(p=>p.id))!==JSON.stringify(a.order))return false
  if(poker){
    const dealer=poker.players.findIndex(p=>p.id===poker.dealerId)
    const seated=[...poker.players.slice(dealer+1),...poker.players.slice(0,dealer+1)].filter(p=>p.cards>0)
    if(dealer<0||JSON.stringify(seated.map(p=>p.id))!==JSON.stringify(a.order))return false
  }
  const openings=new Map(a.openings.map(o=>[o.card,o]))
  if(openings.size!==a.openings.length||new Set(a.openings.map(o=>o.index)).size!==openings.size)return false
  const checks=await Promise.all(a.openings.map(async o=>Number.isInteger(o.index)&&o.index>=0&&o.index<n&&
    await hash(o.card+'|'+o.salt)===a.slots[r?.data[o.index]??o.index]))
  if(checks.includes(false))return false
  function match(c:Card,index?:number){
    const proof=openings.get(c.id)
    return c.id===c.suit+'-'+c.rank&&!!proof&&(index===undefined||proof.index===index)
  }
  function own(hand:Card[],player:string){
    const pos=a!.order.indexOf(player)
    return !hand.length || (pos>=0&&hand.length===(poker?2:6)&&hand.every((c,i)=>match(c,pos+i*a!.order.length)))
  }
  if(poker)return own(poker.hand,self)&&poker.players.every(p=>own(p.revealed,p.id))&&
    poker.board.every((c,i)=>match(c,a.order.length*2+[1,2,3,5,7][i]))
  return !!game&&(!game.trumpCard||match(game.trumpCard,n-1))&&
    (game.phase==='DEALING'?own(game.hand,self):game.hand.every(c=>match(c)))
}

// Send only the provider's signed response, never cards, openings or session tokens.
export async function verifyOrigin(signed:SignedOrder){
  const res=await fetch('https://api.random.org/json-rpc/4/invoke',{
    method:'POST',credentials:'omit',referrerPolicy:'no-referrer',redirect:'error',
    headers:{'Content-Type':'application/json'},signal:AbortSignal.timeout(8000),
    body:JSON.stringify({jsonrpc:'2.0',method:'verifySignature',id:1,
      params:{random:signed.random,signature:signed.signature}})
  })
  const data=await res.json()
  if(!res.ok||typeof data.result?.authenticity!=='boolean')throw Error('verification unavailable')
  return data.result.authenticity as boolean
}
