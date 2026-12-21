import { memo, useId } from 'react'
import type { Card, Rank, Suit } from '../../../shared/game.js'
import { useSettings } from '../stores/settings.js'
import { RU_RANK_TEXT, RANK_TEXT, SUIT_NAME } from '../../../shared/game.js'
import type { BackDesign } from '../stores/settings.js'

const pip: Record<Suit, string> = {
  spades: 'M0-10C-2-7-10-3-10 3c0 5 6 7 9 3 0 3-1 5-4 6H5C2 11 1 9 1 6c3 4 9 2 9-3 0-6-8-10-10-13Z',
  clubs: 'M0-11a5 5 0 0 0-4 8 5 5 0 1 0 2 8c0 3-1 5-4 7H6C3 10 2 8 2 5a5 5 0 1 0 2-8 5 5 0 0 0-4-8Z',
  diamonds: 'M0-12 9 0 0 12-9 0Z',
  hearts: 'M0-5c-5-9-15-3-10 5C-8 4-3 7 0 11 3 7 8 4 10 0c5-8-5-14-10-5Z',
}

function Pip({ suit, x = 0, y = 0, size = 1, reverse = false }: {
  suit: Suit; x?: number; y?: number; size?: number; reverse?: boolean
}) {
  return <path d={pip[suit]} fill="currentColor"
    transform={`translate(${x} ${y}) scale(${size}) ${reverse ? 'rotate(180)' : ''}`} />
}

export function SuitMark({ suit = 'spades', className = '' }: { suit?: Suit; className?: string }) {
  return <svg className={`suit-mark ${className}`} viewBox="-13 -13 26 27" aria-hidden="true"><Pip suit={suit} /></svg>
}

const leftRight = (y: number): [number, number][] => [[34, y], [66, y]]
const layout: Partial<Record<Rank, [number, number][]>> = {
  2: [[50, 34], [50, 108]],
  3: [[50, 34], [50, 71], [50, 108]],
  4: [...leftRight(34), ...leftRight(108)],
  5: [...leftRight(34), [50, 71], ...leftRight(108)],
  6: [...leftRight(34), ...leftRight(71), ...leftRight(108)],
  7: [...leftRight(34), [50, 52], ...leftRight(71), ...leftRight(108)],
  8: [...leftRight(34), [50, 52], ...leftRight(71), [50, 90], ...leftRight(108)],
  9: [...leftRight(32), ...leftRight(57), [50, 71], ...leftRight(85), ...leftRight(110)],
  10: [...leftRight(32), [50, 44], ...leftRight(57), ...leftRight(85), [50, 98], ...leftRight(110)],
}

function RoyalHalf({ rank, suit }: { rank: Rank; suit: Suit }) {
  const queen = rank === 12
  const king = rank === 13
  const red = suit === 'hearts' || suit === 'diamonds'
  const ink = '#30342d'
  const gold = '#c89d57'
  const cloth = red ? '#a64b47' : '#45574a'
  return <g stroke={ink} strokeWidth="1.05" strokeLinejoin="round">
    <path d="M22 71 23 63c5-9 14-12 22-15h11l16 7 4 16Z" fill={cloth} />
    <path d="M33 61 44 51l6 11 7-12 11 10-8 11H40Z" fill={gold} />
    <path d="m28 64 14 7m19 0 11-8M33 56l7 5m22-5-4 6" fill="none" stroke="#f0dcad" strokeWidth="1.5" />
    <path d="M36 36q0-11 14-12 16 0 16 14l-3 11-8 4-11-2-8-8Z" fill={gold} />
    {queen && <path d="M41 33q-7 10-2 17-6-1-8-6 0-12 8-17m22 6q7 10 2 17 6-1 8-6 0-12-8-17" fill={ink} />}
    <path d="M44 31q6-2 12 0l5 5-2 13-8 6-7-5-3-10Z" fill="#f4dfb9" />
    {king && <path d="M44 46q4 0 6-2 2 2 8 1l-1 9-6 5-6-6Z" fill={cloth} />}
    <path d="M45 38h3m5 0h3m-4 1 2 5h-4m-3 4q3 1 6 0" fill="none" />
    {king ? <path d="m36 33-3-12 9 5 8-8 8 8 9-5-3 12q-14-5-28 0Z" fill={gold} />
      : queen ? <path d="m38 32 2-11 6 5 5-10 5 10 6-5 2 11q-13-3-26 0Z" fill={gold} />
        : <path d="M36 33q1-13 13-13l9 3 6 8Z" fill={cloth} />}
    <path d="M40 29h22" stroke="#f3e4ac" fill="none" />
    <path d="M28 69V48m-3 15h6" stroke={gold} strokeWidth="2.2" />
    {queen ? <path d="M28 50c-9-3-4-11 0-7 4-4 9 4 0 7Z" fill={cloth} />
      : <path d="m28 43 3 9-3 5-3-5Z" fill="#fbefcd" />}
    <circle cx="67" cy="42" r="2" fill={gold} />
  </g>
}

function Face({ card, className = '', trumpIndicator = false }: { card: Card; className?: string; trumpIndicator?: boolean }) {
  const ink = card.suit === 'diamonds' || card.suit === 'hearts' ? '#a3343d' : '#202a22'
  const rank = useSettings(state => (state.russianRanks ? RU_RANK_TEXT : RANK_TEXT)[card.rank])
  return <svg className={`card-art ${className}`} viewBox="0 0 100 142" role="img" aria-label={rank + ', ' + SUIT_NAME[card.suit]}>
    <rect x=".5" y=".5" width="99" height="141" rx="7" fill="#faf4e6" stroke="#d8cdb5" />
    <rect x="3" y="3" width="94" height="136" rx="5" fill="none" stroke="#e8deca" />
    <g style={{ color: ink }} fill="currentColor">
      {trumpIndicator ? [0, 180].map(angle => (
        <g key={angle} transform={`rotate(${angle} 50 71)`}>
          <text x="22" y="43" fontSize={rank === '10' ? 29 : 37} textAnchor="middle" fontWeight="700">{rank}</text>
          <Pip suit={card.suit} x={67} y={31} size={2.08} />
        </g>
      )) : <>
      <g className="card-index">
        <text x="12" y="21" fontSize={rank === '10' ? 17 : 20} textAnchor="middle" fontWeight="700">{rank}</text>
        <Pip suit={card.suit} x={12} y={31} size={0.53} />
      </g>
      <g transform="rotate(180 50 71)"><g className="card-index">
        <text x="12" y="21" fontSize={rank === '10' ? 17 : 20} textAnchor="middle" fontWeight="700">{rank}</text>
        <Pip suit={card.suit} x={12} y={31} size={0.53} />
      </g></g>
      <g className="card-design">
      {card.rank === 14 ? <g>
        <circle cx="50" cy="71" r="26" fill="none" stroke="currentColor" strokeDasharray="1 4" opacity=".5" />
        <path d="M50 36 46 41l4 5 4-5ZM50 96l-4 5 4 5 4-5Z" opacity=".62" />
        <Pip suit={card.suit} x={50} y={69} size={2.05} />
      </g> : card.rank >= 11 ? <g>
        <rect x="22" y="15" width="56" height="112" rx="4" fill="#ede5ca" stroke="currentColor" strokeOpacity=".55" />
        <path d="M24 20 75 122M25 122 74 20" stroke="#d3c19a" strokeWidth=".7" />
        <RoyalHalf rank={card.rank} suit={card.suit} />
        <g transform="rotate(180 50 71)"><RoyalHalf rank={card.rank} suit={card.suit} /></g>
        <path d="M23 71h54" stroke="#a99469" strokeWidth=".7" />
      </g> : layout[card.rank]?.map(([x, y]) =>
        <Pip key={`${x}-${y}`} suit={card.suit} x={x} y={y} size={card.rank >= 7 ? 0.69 : 0.88} reverse={y > 74} />)}
      </g>
      </>}
    </g>
  </svg>
}

export const CardFace = memo(Face,(a,b)=>a.card.id===b.card.id && a.className===b.className && a.trumpIndicator===b.trumpIndicator)
export const CardBack = memo(Back)

function Back({ theme = 'classic' }: { theme?: BackDesign }) {
  const pattern = useId().replaceAll(':', '')
  const fill = { classic: '#263c32', burgundy: '#563034', midnight: '#2d3850' }[theme]
  return <svg className="card-art" viewBox="0 0 100 142" aria-hidden="true">
    <defs>
      <pattern id={pattern} width="12" height="12" patternUnits="userSpaceOnUse">
        <path d="M6 0 12 6 6 12 0 6Z" stroke="#e4c78a" opacity=".28" strokeWidth=".65" fill="none" />
        <circle cx="6" cy="6" r=".7" fill="#e4c78a" opacity=".5" />
      </pattern>
    </defs>
    <rect x=".5" y=".5" width="99" height="141" rx="7" fill="#f9efda" stroke="#c6b58d" />
    <rect x="5" y="5" width="90" height="132" rx="5" fill={fill} />
    <rect x="9" y="9" width="82" height="124" rx="4" fill={`url(#${pattern})`} stroke="#dbbd7e" strokeWidth=".8" />
    <circle cx="50" cy="71" r="23" fill={fill} stroke="#dbbd7e" strokeWidth=".85" />
    <path d="M50 52 68 71 50 90 32 71Z" fill="none" stroke="#dbbd7e" strokeWidth=".7" />
    <g style={{ color: '#e4c58d' }}><Pip suit="spades" x={50} y={71} size={.75} /></g>
  </svg>
}
