export function JesterHat() {
  return <svg className="jester-hat" viewBox="0 0 152 94" role="img" aria-label="Шутовской колпак">
    <defs>
      <linearGradient id="velvet" x2=".35" y2="1">
        <stop stopColor="#ff9375" /><stop offset=".45" stopColor="#da394b" /><stop offset="1" stopColor="#701331" />
      </linearGradient>
      <linearGradient id="sapphire" x2=".9" y2=".6">
        <stop stopColor="#a4acff" /><stop offset=".46" stopColor="#5656ab" /><stop offset="1" stopColor="#292257" />
      </linearGradient>
      <linearGradient id="brass" x2="0" y2="1">
        <stop stopColor="#ffffcc"/><stop offset=".45" stopColor="#ffcc5e"/><stop offset="1" stopColor="#b36b25"/>
      </linearGradient>
    </defs>
    <g stroke="#501d35" strokeWidth="1.5" strokeLinejoin="round">
      <path d="M37 78Q32 37 10 54Q31 1 77 63L69 81Z" fill="url(#velvet)"/>
      <path d="M77 67Q124 4 142 52Q121 36 113 78Z" fill="url(#sapphire)"/>
      <path d="M53 72Q55 8 103 11Q82 22 98 72Z" fill="url(#sapphire)"/>
      <path d="M74 71Q70 27 103 11Q86 26 98 72Z" fill="url(#velvet)"/>
      <path d="M33 72Q75 51 119 72L114 87Q75 71 38 87Z" fill="url(#brass)"/>
    </g>
    <path d="M39 75Q74 59 113 75" stroke="#fff4ba" strokeWidth="2" fill="none"/>
    <path d="M75 64L81 71L75 78L69 71Z" fill="#952841"/>
    {[[10,54],[103,11],[142,52]].map(([x,y]) => <g key={x} transform={'translate('+x+','+y+')'}>
      <circle r="8" fill="url(#brass)" stroke="#885229"/>
      <circle cx="-2" cy="-3" r="2" fill="#fffde1"/>
      <path d="M-1 8L1 3" stroke="#764221" strokeWidth="2"/>
    </g>)}
  </svg>
}
