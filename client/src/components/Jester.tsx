// Original three-point fool's cap, in the same palette as the court cards.
export function Jester() {
  return <svg className="jester" viewBox="0 0 360 202" aria-hidden="true">
    <defs>
      <linearGradient id="velvet" x1="0" x2=".95" y1="0" y2=".6">
        <stop stopColor="#671d32"/><stop offset=".26" stopColor="#d35652"/><stop offset=".56" stopColor="#af303b"/><stop offset="1" stopColor="#531929"/>
      </linearGradient>
      <linearGradient id="silk" x1="0" x2="1" y1=".1" y2=".7">
        <stop stopColor="#102d2c"/><stop offset=".42" stopColor="#428c77"/><stop offset=".71" stopColor="#1f6055"/><stop offset="1" stopColor="#0d312f"/>
      </linearGradient>
      <linearGradient id="brocade">
        <stop stopColor="#995825"/><stop offset=".22" stopColor="#efb95d"/><stop offset=".48" stopColor="#fff0b3"/>
        <stop offset=".65" stopColor="#deb15a"/><stop offset=".85" stopColor="#b97b35"/><stop offset="1" stopColor="#714223"/>
      </linearGradient>
      <radialGradient id="bell" cx=".35" cy=".21" r=".75">
        <stop stopColor="#fff7c0"/><stop offset=".32" stopColor="#ffdc82"/><stop offset=".74" stopColor="#ce8b39"/><stop offset="1" stopColor="#744422"/>
      </radialGradient>
      <g id="chime">
        <circle cy="-12" r="4" fill="none" stroke="#ecbf67" strokeWidth="2.8"/>
        <circle r="13" fill="url(#bell)" stroke="#75411b"/>
        <path d="M-13 0Q0 5 13 0" fill="none" stroke="#ffda86" strokeWidth="2"/>
        <path d="M0 13V8" stroke="#683817" strokeWidth="2"/>
        <circle cy="7" r="2.4" fill="#593019"/>
      </g>
    </defs>
    <g strokeLinejoin="round" strokeWidth="2" stroke="url(#brocade)">
      <path d="M101 172C88 114 66 66 22 112C32 48 99 32 148 79L182 147Z" fill="url(#velvet)"/>
      <path d="M184 151C230 47 319 20 340 117C303 67 262 139 258 174Z" fill="url(#velvet)"/>
      <path d="M117 153C135 67 154 1 232 24C252 30 262 50 259 65C227 32 207 65 230 154Z" fill="url(#silk)"/>
      <path d="M25 105Q85 16 127 157M338 110Q309 23 231 157M168 151Q172 -7 251 47" fill="none" opacity=".8"/>
      <path d="M98 146Q175 110 262 146L255 181Q178 155 105 181Z" fill="url(#brocade)" stroke="#79441e"/>
      <path d="M102 150Q175 118 258 150L253 175Q180 149 107 175Z" fill="#542537" stroke="#ffdb88"/>
      <path d="M106 181Q179 155 254 181" stroke="#f4d189" strokeWidth="5" fill="none"/>
      {[-2,-1,0,1,2].map(n => <g key={n} transform={`translate(${180 + n * 30} ${143 + n * n * 3.6}) rotate(${n * 10})`}>
        <path d="M0-12 12 0 0 12-12 0Z" fill={n % 2 ? 'url(#velvet)' : 'url(#silk)'}/>
        <circle r="3" fill="url(#bell)" stroke="none"/>
      </g>)}
    </g>
    <use href="#chime" transform="translate(22 125) rotate(16)"/>
    <use href="#chime" transform="translate(262 78) rotate(-16)"/>
    <use href="#chime" transform="translate(340 130) rotate(-5)"/>
  </svg>
}
