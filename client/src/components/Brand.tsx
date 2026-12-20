import { SuitMark } from '../game/CardFace.js'

export function Brand({ home, compact = false }: { home?: () => void; compact?: boolean }) {
  return <button type="button" className={compact ? 'q-home' : 'brand'} onClick={home}
    title="На главный экран" aria-label="Acardeon">
    {!compact && <span className="brand-icon"><SuitMark /></span>}
    <span className="brand-name">A<b>card</b>eon</span>
  </button>
}
