import { useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { BookOpen, Check, Copy, Flag, LogOut, Menu, Music2, Settings } from 'lucide-react'
import { SUIT_NAME, type GameView, type RoomView } from '../../../shared/game.js'
import { SuitMark } from '../game/CardFace.js'
import { actionMeta, copyText, request } from '../services/realtime.js'
import { startTableMusic } from '../services/audio.js'
import { useSettings } from '../stores/settings.js'
import { useLive } from '../stores/live.js'
import { Avatar } from './Avatar.js'
import { Chat } from './Chat.js'
import { Modal } from './Modal.js'

const query = '(max-width: 760px) and (pointer: coarse), (max-width: 1000px) and (max-height: 550px) and (pointer: coarse)'
const listen = (change: () => void) => {
  const media = window.matchMedia(query)
  media.addEventListener('change', change)
  return () => media.removeEventListener('change', change)
}
export function usePhoneLayout() {
  return useSyncExternalStore(listen, () => window.matchMedia(query).matches, () => false)
}

function MusicButton({ enabled }: { enabled: boolean }) {
  const [playing, setPlaying] = useState(false)
  const stop = useRef<(() => void) | undefined>(undefined)
  const report = useLive(s => s.report)
  useEffect(() => {
    const silence = () => {
      stop.current?.()
      stop.current = undefined
      setPlaying(false)
    }
    const hide = () => { if (document.hidden) silence() }
    if (!enabled) silence()
    document.addEventListener('visibilitychange', hide)
    return () => {
      document.removeEventListener('visibilitychange', hide)
      stop.current?.()
      stop.current = undefined
    }
  }, [enabled])
  const label = !enabled ? 'Музыка недоступна, звук выключен' : playing ? 'Выключить музыку' : 'Включить музыку'
  return <button type="button" className="phone-tool" aria-label={label} title={label} aria-pressed={playing}
    disabled={!enabled} onClick={() => {
      if (stop.current) {
        stop.current()
        stop.current = undefined
      } else {
        stop.current = startTableMusic()
        if (!stop.current) report('Этот браузер не смог включить музыку')
      }
      setPlaying(!!stop.current)
    }}><Music2 size={19} /></button>
}

export function canEndSolo(room: RoomView, self: string) {
  return room.hostId === self && !room.members.some(m => !m.bot && m.seat === 'player' && m.id !== self)
}

export function endSolo(game: GameView) {
  if (window.confirm('Завершить партию с ботами и перейти к итогам?')) void request('game:endSolo', actionMeta(game))
}

type Props = {
  game: GameView
  room: RoomView
  self: string
  home: () => void
  show: (modal: 'settings' | 'rules') => void
}
export function DurakBar({ room, game, self, home, show }: Props) {
  const [menu, setMenu] = useState(false)
  const [copied, setCopied] = useState(false)
  const sound = useSettings(s => s.sound)
  const profile = room.members.find(m => m.id === self)
  const report = useLive(s => s.report)
  const ping = useLive(s => s.latency)
  const showPing = useSettings(s => s.showPing)
  function select(action: () => void) {
    setMenu(false)
    action()
  }
  return <>
    <div className="phone-stats">
      <span>Раунд <b>{game.round}</b><small aria-label="На столе">{game.table.length} / {game.attackLimit}</small></span>
      <span className={'trump--' + game.trump}>Козырь<b aria-label={SUIT_NAME[game.trump]}><SuitMark suit={game.trump} /></b></span>
    </div>
    <div className="phone-tools">
      {room.settings.chat && <div className="phone-chat"><Chat messages={room.chat} closedInitially floating /></div>}
      <MusicButton enabled={room.settings.sound && sound} />
      <button type="button" className="phone-tool" aria-label="Меню партии" aria-expanded={menu} aria-haspopup="dialog"
        onClick={() => { setCopied(false); setMenu(true) }}><Menu size={21}/></button>
    </div>
    {menu && <Modal title="Меню партии" onClose={() => setMenu(false)}>
      <div className="durak-menu">
        {profile && <button type="button" onClick={() => select(() => show('settings'))}>
          <Avatar name={profile.avatar}/><strong>{profile.name}</strong><small>Профиль</small>
        </button>}
        <button type="button" onClick={async () => {
          if (await copyText(room.code)) setCopied(true)
          else report('Не удалось скопировать код комнаты')
        }}>{copied ? <Check /> : <Copy />} {copied ? 'Код скопирован' : 'Код комнаты'} <b>{room.code}</b></button>
        <button type="button" onClick={() => select(() => show('rules'))}><BookOpen /> Правила игры</button>
        <button type="button" onClick={() => select(() => show('settings'))}><Settings /> Настройки
          {showPing && ping !== null && <small>{ping} мс</small>}
        </button>
        {!game.result && canEndSolo(room, self) && <button type="button" onClick={() => select(() => endSolo(game))}>
          <Flag /> Завершить партию
        </button>}
        <button type="button" onClick={() => select(home)}><LogOut /> Выйти из комнаты</button>
      </div>
    </Modal>}
  </>
}
