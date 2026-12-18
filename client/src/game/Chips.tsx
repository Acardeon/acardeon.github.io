import { useId } from 'react'

const colors = {
  1: ['#87c6e7', '#246396', '#112945'],
  5: ['#fc8675', '#b93342', '#50131f'],
  25: ['#71dbc1', '#188275', '#073f3c'],
  100: ['#798699', '#30364b', '#111523'],
  500: ['#fadd95', '#c08838', '#603b19'],
}
type Value = keyof typeof colors

export function Chip({ value, height = 1 }: { value: Value; height?: number }) {
  const id = 'chip' + useId().replace(/[^a-z0-9]/gi, '')
  const [light, mid, dark] = colors[value]
  const depth = 7 * height
  const side = 'M3 36v7a47 32 0 0 0 94 0v-7Z'
  return <svg className="chip-art" viewBox={`0 0 100 ${72 + depth}`} aria-hidden="true">
    <defs>
      <linearGradient id={id + 'side'}>
        <stop stopColor={dark} /><stop offset=".24" stopColor={mid} /><stop offset=".45" stopColor={light} />
        <stop offset=".64" stopColor={mid} /><stop offset="1" stopColor={dark} />
      </linearGradient>
      <linearGradient id={id} x2=".7" y2="1">
        <stop stopColor={light} /><stop offset=".64" stopColor={mid} /><stop offset="1" stopColor={dark} />
      </linearGradient>
    </defs>
    {Array.from({ length: height }, (_, i) => <g key={i} transform={`translate(0 ${depth - (i + 1) * 7})`}>
      <path d={side} fill={`url(#${id}side)`} stroke={dark} strokeWidth="1.1" />
      <path d={i % 2 ? 'M9 51v7l7 6v-8ZM37 66v7l12 1v-7ZM75 62v7l9-5v-8Z'
        : 'M16 57v7l9 5v-7ZM51 67v7l12-1v-7ZM84 56v8l7-6v-7Z'} fill="#f2e1bb" opacity=".8" />
    </g>)}
    <g transform="translate(50 36) scale(1 .69)">
      <circle r="47" fill={`url(#${id})`} stroke={light} strokeWidth="1.7" />
      {Array.from({ length: 10 }, (_, i) => <path key={i} transform={`rotate(${i * 36 + 9})`} fill="#fff3d4"
        d="M-6-46.5Q0-47.6 6-46.5L4-35H-4Z" />)}
      <circle r="34" fill={dark} stroke="#fff4d2" strokeWidth="1.6" />
      <circle r="30" fill={mid} stroke="#f3d996" strokeWidth="1.5" strokeDasharray="2.7 3.6" />
      <circle r="25" fill={`url(#${id})`} stroke={light} />
      <path d="M0-21l3 4-3 4-3-4ZM0 21l3-4-3-4-3 4Z" fill="#ffe4a3" />
      <text y="8" textAnchor="middle" fill="#fff6d8" fontFamily="Georgia,serif" fontSize="23" fontWeight="bold">{value}</text>
    </g>
  </svg>
}

export function Chips({ amount }: { amount: number }) {
  let left = amount
  const stacks: { value: Value; count: number }[] = []
  for (const value of [500, 100, 25, 5, 1] as const) {
    const count = Math.floor(left / value)
    if (count) stacks.push({ value, count })
    left %= value
  }
  return <span className="chip-stacks" aria-hidden="true">
    {stacks.map(({ value, count }) => <Chip key={value} value={value} height={Math.min(count, 7)} />)}
  </span>
}
