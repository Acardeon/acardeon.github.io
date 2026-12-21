import type {Card, Profile} from './game.js'

export type ClubMove =
  | {kind:'step'; from:number; to:number}
  | {kind:'bet'; amount:number}
  | {kind:'hit'|'stand'|'double'|'split'|'resign'}

export interface ClubSeat extends Profile {
  id:string
  bot:boolean
  technical:boolean
}
interface Match {
  id:string
  version:number
  actor:number
  pause:null
  deadline:number|null
  result:{winners:string[]; message:string}|null
}
export interface Piece {id:number; side:number; king:boolean}
export interface Step {from:number; to:number; take?:number}
export interface Checkers extends Match {
  mode:'checkers'
  phase:'PLAY'|'FINISHED'
  players:ClubSeat[]
  board:(Piece|null)[]
  captured:number[]
  chain:number|null
  last:Step|null
  legal:Step[]
  turns:number
}
export interface Box {
  cards:Card[]
  bet:number
  split:boolean
  done:boolean
  net?:number
  label?:string
}
export interface Blackjack extends Match {
  mode:'blackjack'
  phase:'BET'|'PLAY'|'DEALER'|'PAYOUT'|'FINISHED'
  players:(ClubSeat & {stack:number; boxes:Box[]})[]
  dealer:Card[]
  round:number
  box:number
  hidden:boolean
}
export type ClubView = Checkers | Blackjack
export const ROUNDS=5
export const MIN_BET=20
export function total(cards:Card[]) {
  let sum=0, aces=0
  for(const c of cards) {
    if(c.rank===14){sum++; aces++}
    else sum+=Math.min(c.rank,10)
  }
  return sum+(aces && sum<=11?10:0)
}
export const natural=(b:Box)=> !b.split && b.cards.length===2 && total(b.cards)===21
export function options(g:Blackjack){
  const p=g.players[g.actor], b=p?.boxes[g.box]
  const double=!!b && g.phase==='PLAY' && b.cards.length===2 && p.stack>=b.bet
  return {double,split:double && !b.split && b.cards[0].rank===b.cards[1].rank}
}
