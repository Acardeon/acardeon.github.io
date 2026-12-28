import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react'
import {
  X,
  Clapperboard,
  Cigarette,
  ThumbsUp,
  Beer,
  Coffee, Wine, Martini, Fish, Beef,
  TrainFront,
  Box,
  Grid2X2,
  LocateFixed,
  HelpCircle,
  Snowflake,
  Sun,
} from 'lucide-react'
import { YARD_LOCATIONS, YARD_NAMES as yards, TEA_SIPS, VODKA_SHOTS, MODEL_NAMES, MODELS, RANK_TEXT, RU_RANK_TEXT, type ModelId, type RoomView, type YardAction } from '../../../../shared/game.js'
import { FOOD_PORTIONS } from '../../../../shared/food.js'
import { useLive } from '../../stores/live.js'
import { useSettings, type YardLocation } from '../../stores/settings.js'
import { readGesture, readTrain, request, subscribeGestures } from '../../services/realtime.js'
import type { stage, StageState } from './stage.js'
import { CardBack, CardFace, SuitMark } from '../CardFace.js'
import { yardInputBlocked } from './keys.js'
import { cast } from './seats.js'

const icons = { summer: Sun, winter: Snowflake, train: TrainFront }

function LocationChoice({ value, onChange, count, busy }: {
  value: YardLocation
  onChange: (value: YardLocation) => void
  count?: number
  busy?: boolean
}) {
  return (
    <div className="yard-choice yard-location" role="group" aria-label={count === undefined ? "Предпросмотр локации" : "Локация комнаты"}>
      {YARD_LOCATIONS.map(key => {
        const Icon = icons[key]
        return <button type="button" key={key} data-location={key}
          disabled={busy || (key === 'train' && (count ?? 0) > 4)}
          title={key === 'train' ? 'В купе четыре места, включая ботов' : yards[key]}
          aria-pressed={key === value} onClick={() => onChange(key)}>
          <Icon size={16} />{yards[key]}{key === 'train' && <small>×4</small>}
        </button>
      })}
    </div>
  )
}
export function CurrentLocation() {
  const { location, patch } = useSettings()
  return <LocationChoice value={location} onChange={(value) => patch({ location: value })} />
}
export function LocationTitle() {
  return <strong><small>Для новой комнаты</small>{useSettings((s) => yards[s.location])}</strong>
}
export function SwitchView({ compact = false }: { compact?: boolean }) {
  const { yard, patch } = useSettings()
  if (compact)
    return (
      <button
        className="button secondary switch-view"
        type="button"
        onClick={() => patch({ yard: !yard, oled: false })}
      >
        {yard ? (
          <>
            <Grid2X2 size={16} />
            2D-стол
          </>
        ) : (
          <>
            <Box size={16} />
            3D-двор
          </>
        )}
      </button>
    )
  return (
    <div className="yard-choice" role="group" aria-label="Вид стола">
      <button type="button" aria-pressed={!yard} onClick={() => patch({ yard: false })}>
        <Grid2X2 size={16} />
        2D-стол
      </button>
      <button type="button" aria-pressed={yard} onClick={() => patch({ yard: true, oled: false })}>
        <Box size={17} />
        3D-двор
      </button>
    </div>
  )
}
export function Portraits({
  id,
  select,
  disabled,
  occupied = [],
}: {
  id?: ModelId
  select: (id: ModelId) => void
  disabled?: boolean
  occupied?: ModelId[]
}) {
  return (
    <div className="yard-portraits" role="group" aria-label="Внешность за столом">
      {MODELS.map((k) => (
        <button
          type="button"
          key={k}
          aria-label={MODEL_NAMES[k]}
          title={MODEL_NAMES[k] + (occupied.includes(k) ? ' уже за столом' : '')}
          aria-pressed={id === k}
          disabled={disabled || occupied.includes(k)}
          onClick={() => select(k)}
        >
          <img width="74" height="74" src={import.meta.env.BASE_URL + 'yard/' + k + '.webp'} alt="" />
          <span>{MODEL_NAMES[k]}</span>
        </button>
      ))}
      {id === 'M07' && <small className="yard-credit muted">
        Лицо по <a target="_blank" rel="noreferrer" href="https://sketchfab.com/3d-models/ppp-8050c0c2c1d94e6ea4a1a293534e47d8">Ppp от Duc</a>
        {' · '}<a target="_blank" rel="noreferrer" href="https://creativecommons.org/licenses/by-nc/4.0/">CC BY-NC 4.0</a>
      </small>}
    </div>
  )
}

function Ambience({ enabled, train }: { enabled: boolean; train: boolean }) {
  const prefs = useSettings()
  const ref = useRef<HTMLAudioElement>(null)
  useEffect(() => {
    const audio = ref.current!
    const sync = () => {
      if (!enabled || !prefs.sound || !prefs.ambience || document.hidden) {
        audio.pause()
        return
      }
      audio.volume = (prefs.volume * prefs.ambience) / 10000
      void audio.play().catch(() => {})
    }
    sync()
    document.addEventListener('keydown', sync)
    document.addEventListener('pointerdown', sync)
    document.addEventListener('visibilitychange', sync)
    return () => {
      document.removeEventListener('keydown', sync)
      document.removeEventListener('pointerdown', sync)
      document.removeEventListener('visibilitychange', sync)
      audio.pause()
    }
  }, [enabled, prefs.ambience, prefs.sound, prefs.volume])
  return <audio loop preload="none" ref={ref} src={import.meta.env.BASE_URL + (train ? 'yard/rails.mp3' : 'yard/linden.mp3')} />
}

function MiddleFinger() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"
      strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M5 14V9.5a2 2 0 0 1 4 0v2-8a2 2 0 0 1 4 0v8-2a2 2 0 0 1 4 0v3-1a2 2 0 0 1 4 0v4a7 7 0 0 1-7 7h-3a7 7 0 0 1-6-3.4l-2.7-4.5a2 2 0 0 1 3.2-2.3l2.5 2.8" />
    </svg>
  )
}

const yardGestures = [
  { kind: 'like', label: 'Лайк', icon: ThumbsUp },
  { kind: 'smoke', label: 'Затяжка', icon: Cigarette },
  { kind: 'beer', label: 'Выпить пиво', icon: Beer },
  { kind: 'middle', label: 'Средний палец', icon: MiddleFinger },
] as const

const trainGestures = [
  ...yardGestures,
  { kind: 'vodka', label: 'Выпить водку', icon: Wine },
  { kind: 'toast', label: 'Чокнуться', icon: Martini },
  { kind: 'herring', label: 'Съесть селёдку', icon: Fish },
  { kind: 'sausage', label: 'Съесть колбаску', icon: Beef },
] as const

// The server opens the invitation only after the host has finished pouring
// and raised the glass. Reconnecting guests see the same remaining seconds.
function useToastSeconds(from?: number, until?: number) {
  const offset = useLive(s => s.clockOffset)
  const [seconds, setSeconds] = useState(0)
  useEffect(() => {
    let timer: number | undefined
    const tick = () => {
      const now = Date.now() + offset
      if (from === undefined || until === undefined || now >= until) return setSeconds(0)
      const remaining = now < from ? 0 : Math.ceil((until - now) / 1000)
      setSeconds(remaining)
      const next = remaining ? until - (remaining - 1) * 1000 : from
      timer = window.setTimeout(tick, next - now)
    }
    tick()
    return () => window.clearTimeout(timer)
  }, [from, until, offset])
  return seconds
}

function GestureMenu({ self, train, perform, onOpen }: { self: string; train: boolean; perform: (kind: YardAction) => void; onOpen: () => void }) {
  const [open, setOpen] = useState(false)
  const keyboard = useSettings((s) => s.yardControls === 'free')
  const menu = useRef<HTMLDivElement>(null)
  const gestures = train ? trainGestures : yardGestures
  const mine = useSyncExternalStore(subscribeGestures, () => readGesture(self))
  const state = useSyncExternalStore(subscribeGestures, readTrain)
  const animated = useSettings(s => s.animated)
  const sips = mine?.teaSips ?? 0
  const left = state?.bottle ?? VODKA_SHOTS
  const dry = !left && mine?.shotFull === false
  const empty = train && sips >= TEA_SIPS
  const seconds = useToastSeconds(state?.toastFrom, state?.toastUntil)
  const joined = state?.toastHost === self || (mine?.kind === 'toast' && !mine.cancelled &&
    state?.toastFrom !== undefined && mine.started >= state.toastFrom)
  function disabled(kind: YardAction) {
    if (kind === 'beer') return empty
    if (kind === 'vodka') return dry
    if (kind === 'herring' || kind === 'sausage') return state?.food?.[kind] === 0
    if (kind === 'toast') return dry || (!!state?.toastHost && (joined || !seconds))
    return false
  }
  function toggle() {
    if (!open) onOpen()
    setOpen(!open)
  }
  function choose(kind: YardAction) {
    if (disabled(kind)) return
    setOpen(false)
    perform(kind)
  }
  useEffect(() => {
    const close = () => setOpen(false)
    const click = (e: PointerEvent) => {
      if (!menu.current?.contains(e.target as Node)) close()
    }
    const key = (e: KeyboardEvent) => {
      if (
        e.defaultPrevented ||
        e.ctrlKey ||
        e.altKey ||
        e.metaKey ||
        e.repeat ||
        e.isComposing ||
        yardInputBlocked(open)
      )
        return
      if (keyboard && e.code === 'KeyX') {
        toggle()
      } else if (open && e.code === 'Escape') {
        close()
        menu.current?.querySelector('button')?.focus({ preventScroll: true })
      } else if (open && /^(Digit|Numpad)\d$/.test(e.code)) {
        const gesture = gestures[Number(e.code.slice(-1)) - 1]
        if (!gesture) return
        choose(gesture.kind)
      } else return
      e.preventDefault()
      e.stopPropagation()
    }
    document.addEventListener('keydown', key)
    if (open) {
      window.addEventListener('blur', close)
      document.addEventListener('pointerdown', click, true)
    }
    return () => {
      document.removeEventListener('keydown', key)
      document.removeEventListener('pointerdown', click, true)
      window.removeEventListener('blur', close)
    }
  })
  return (
    <>
      {train && !open && animated && state?.toastHost && seconds > 0 && (
        joined ? <div className="toast-waiting" role="status">Ждём остальных · {seconds} с</div> :
        !dry && <button className="toast-invite" type="button" aria-label="Чокнуться" onClick={() => choose('toast')}>
          <Martini aria-hidden="true" /> Чокнуться <b>{seconds} с</b>
        </button>
      )}
      <div ref={menu} className="yard-gestures">
        <button
          className="yard-gesture-toggle"
          type="button"
          aria-expanded={open}
          aria-label="Анимации"
          title={keyboard ? 'Анимации · X' : 'Анимации'}
          aria-keyshortcuts={keyboard ? 'X' : undefined}
          onClick={toggle}
        >
          {open ? <X /> : <Clapperboard />}
          {keyboard && <kbd>X</kbd>}
        </button>
        {open && (
          <div role="group" aria-label="Выбрать анимацию" className={'yard-gesture-list' + (train ? ' train-menu' : '')}>
            {gestures.map(({ kind, label, icon }, i) => {
              const tea = train && kind === 'beer'
              const Icon = tea ? Coffee : icon
              const text = tea ? (empty ? 'Чай закончился' : 'Выпить чай') : label
              return (
                <button
                  type="button"
                  key={kind}
                  aria-label={text}
                  disabled={disabled(kind)}
                  aria-keyshortcuts={String(i + 1)}
                  onClick={() => choose(kind)}
                >
                  <Icon />
                  <kbd>{i + 1}</kbd>
                  <span>
                    {text}
                    {(kind === 'herring' || kind === 'sausage') && ` · ${state?.food?.[kind] ?? FOOD_PORTIONS[kind]}`}
                    {tea && !empty && ` · ${TEA_SIPS - sips}/${TEA_SIPS}`}
                    {kind === 'toast' && seconds > 0 && ` · ${seconds} с`}
                  </span>
                </button>
              )
            })}
            {train && <small>В бутылке · {left}/{VODKA_SHOTS} <b>{mine?.shotFull === false ? 'Рюмка пуста' : 'Рюмка полна'}</b></small>}
          </div>
        )}
      </div>
    </>
  )
}

export function YardCanvas({
  room,
  self = '',
  results = false,
  landings,
}: {
  room?: RoomView
  self?: string
  results?: boolean
  landings?: StageState['landings']
}) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const runtime = useRef<ReturnType<typeof stage> | null>(null)
  const prefs = useSettings()
  const game = room?.game ?? undefined
  const members = room?.members.filter((m) => m.seat === 'player') ?? []
  const lobby = room && !game ? members : undefined
  const skins = cast(members)
  const models = game
    ? cast(game.players.map((p) => ({ model: skins[members.findIndex((m) => m.id === p.id)] ?? p.model })))
    : members.length
      ? skins
      : ([prefs.profile.model ?? 'M03', prefs.profile.model === 'M01' ? 'M05' : 'M01'] as ModelId[])
  const location = room ? room.location ?? 'summer' : prefs.location
  const train = location === 'train'
  const data: StageState = {
    results,
    landings,
    models,
    lobby,
    location,
    self,
    game,
    batch: useLive((s) => s.batch),
    connected: useLive((s) => s.connected),
    animate: prefs.animated,
  }
  const latest = useRef(data)
  useLayoutEffect(() => {
    latest.current = data
    runtime.current?.update(data)
  })
  const appearance = (lobby ? 'lobby' : models.join()) + prefs.russianRanks + prefs.back + prefs.scale + location
  useLayoutEffect(() => {
    let canceled = false
    const failed = () => {
      if (canceled) return
      useSettings.getState().patch({ yard: false })
      useLive.getState().report('Не удалось запустить 3D-двор. Открыли 2D-стол, партия продолжается.')
    }
    void import('./stage.js')
      .then(({ stage }) => {
        if (!canceled && canvas.current) runtime.current = stage(canvas.current, latest.current, failed)
      })
      .catch(failed)
    return () => {
      canceled = true
      runtime.current?.dispose()
      runtime.current = null
    }
  }, [appearance, self, game?.id])
  const [help, setHelp] = useState(false)
  const [inspect, setInspect] = useState<string>()
  const pair = game?.table.find((pair) => pair.attack.id === inspect)
  useEffect(() => {
    if (!game) return
    const surface = canvas.current!.parentElement!
    let timer: number | undefined
    let consume = false
    const clear = () => {
      window.clearTimeout(timer)
      setInspect(undefined)
    }
    const preview = (e: PointerEvent) => {
      const touch = e.pointerType === 'touch'
      if (touch !== (e.type === 'pointerdown')) return
      if (touch) consume = false
      const id = (e.target as HTMLElement).closest<HTMLElement>('[data-target]')?.dataset.target
      if (!id || (!touch && e.buttons)) return
      clear()
      timer = window.setTimeout(
        () => {
          setInspect(id)
          consume = touch
        },
        touch ? 340 : 235
      )
    }
    const hide = (e: PointerEvent) => {
      if (e.type === 'pointerout' && !(e.target as Element).closest('[data-target]')) return
      clear()
    }
    const clicked = (e: MouseEvent) => {
      if (consume && (e.target as Element).closest('[data-target]')) {
        e.preventDefault()
        e.stopPropagation()
      }
      consume = false
    }
    const events = new AbortController()
    const opts = { capture: true, signal: events.signal }
    surface.addEventListener('pointerover', preview, opts)
    surface.addEventListener('pointerdown', preview, opts)
    surface.addEventListener('pointerout', hide, opts)
    surface.addEventListener('pointerup', hide, opts)
    surface.addEventListener('pointercancel', hide, opts)
    surface.addEventListener('click', clicked, opts)
    window.addEventListener('blur', clear, opts)
    return () => {
      events.abort()
      clear()
    }
  }, [game?.id, appearance])
  return (
    <>
      <canvas
        key={appearance}
        className="yard-canvas"
        ref={canvas}
        aria-label={yards[location]}
        data-location={location}
      />
      {game && (
        <>
          <div hidden aria-hidden="true">
            <div data-yard-back>
              <CardBack theme={prefs.back} />
            </div>
            <div data-yard-unknown>
              <svg viewBox="0 0 100 142">
                <rect x=".5" y=".5" width="99" height="141" rx="7" fill="#faf4e6" stroke="#d8cdb5" />
                <rect x="3" y="3" width="94" height="136" rx="5" fill="none" stroke="#e8deca" />
                <g style={{ color: '#243631' }} fill="currentColor" textAnchor="middle" fontWeight="700">
                  <text x="13" y="24" fontSize="21">
                    ?
                  </text>
                  <text x="13" y="24" fontSize="21" transform="rotate(180 50 71)">
                    ?
                  </text>
                  <circle cx="50" cy="71" r="31" fill="none" stroke="#967847" strokeDasharray="1.5 4" />
                  <text x="50" y="91" fontSize="56">
                    ?
                  </text>
                </g>
              </svg>
            </div>
            {game.proof && <div data-yard-proof={game.proof.card.id}><CardFace card={game.proof.card} /></div>}
            {game.result?.epaulettes?.cards.map((card) => (
              <div key={card.id} data-yard-six={card.id}>
                <CardFace card={card} />
              </div>
            ))}
            {game.trumpCard && (
              <div data-yard-trump>
                <CardFace card={game.trumpCard} />
              </div>
            )}
          </div>
          {game.proof && (
            <div className="yard-opener" role="status">
              <span>Первый ход · {game.players.find(p => p.id === game.attackerId)?.name}</span>
              <b className={`trump--${game.proof.card.suit}`}>
                {(prefs.russianRanks ? RU_RANK_TEXT : RANK_TEXT)[game.proof.card.rank]}
                <SuitMark suit={game.proof.card.suit} />
              </b>
            </div>
          )}
          {pair && (
            <div className="yard-lens" aria-label="Увеличенные карты">
              <CardFace card={pair.attack} />
              {pair.defense && <CardFace card={pair.defense} />}
            </div>
          )}
          <Ambience key={location} train={train} enabled={!!room?.settings.sound && location !== 'winter'} />
          {game.players.some((p) => p.id === self && !p.technical) &&
            data.connected &&
            !['FINISHED', 'PAUSED', 'DEALING'].includes(game.phase) && (
              <GestureMenu self={self} train={train}
                onOpen={() => {
                  setHelp(false)
                  runtime.current?.release()
                }}
                perform={(kind) => runtime.current?.perform(kind)}
              />
            )}
          {train && <button className="yard-visit" type="button" hidden onClick={() => runtime.current?.watchTea()}>
            <Coffee size={16}/> <span>Проводница</span><span>К столу</span>
          </button>}
          <div className="yard-view-tools">
            <button type="button" aria-label="Управление обзором" aria-expanded={help} onClick={() => setHelp(!help)}>
              <HelpCircle />
            </button>
            <button
              type="button"
              aria-label="Вернуть взгляд на стол"
              data-center
              onClick={() => runtime.current?.center()}
            >
              <LocateFixed />
            </button>
          </div>
          {help && (
            <aside className="yard-help">
              <b>Как осмотреться</b>
              {prefs.yardControls === 'free' ? (
                <>
                  <span>
                    Двигайте мышью для обзора. Esc останавливает или возобновляет обзор, F возвращает взгляд к столу.
                  </span>
                  <span>A и D листают карты. Пробел выбирает или снимает выбор. E бросает выбранные карты.</span>
                  <span>Z и C меняют цель защиты. X открывает анимации.</span>
                </>
              ) : (
                <>
                  <span>Ведите пальцем по экрану или мышью с зажатой правой кнопкой.</span>
                  <span>Карты выбираются левой кнопкой. Пробел возвращает взгляд на стол.</span>
                  <span>V включает свободный взгляд. Esc или клик освобождает курсор.</span>
                </>
              )}
              <span>Выбирайте анимацию мышью или клавишами 1–{train ? 6 : 4}.</span>
              {train && <span>5 — выпить, 6 — чокнуться. На ответ есть 10 секунд с подъёма рюмки. Во время хода персонаж ставит её на стол, затем поднимает снова.</span>}
            </aside>
          )}
          <span className="yard-cursor-hint">Двигать камерой · Esc</span>
          <span className="yard-free-hint">Свободный взгляд · Esc</span>
          <button className="yard-return" type="button" data-center onClick={() => runtime.current?.center()}>
            <span>К картам · {game.hand.length}</span>
          </button>
        </>
      )}
    </>
  )
}
export function YardLobby({ room, self }: { room: RoomView; self: string }) {
  const prefs = useSettings()
  const [busy, setBusy] = useState(false)
  const players = room.members.filter((m) => m.seat === 'player')
  const me = players.findIndex((p) => p.id === self)
  const location = room.location ?? 'summer'
  const Icon = icons[location]
  const canChoose = room.hostId === self && !room.game
  async function changeLocation(next: YardLocation) {
    if (busy || next === location || !canChoose) return
    setBusy(true)
    try {
      await request('room:location', { location: next })
    } finally {
      setBusy(false)
    }
  }
  async function pick(model: ModelId) {
    if (busy || me < 0) return
    const { name, avatar } = players[me]
    const profile = { name, avatar, model }
    setBusy(true)
    try {
      const answer = await request('player:profile', profile)
      if (answer.ok) prefs.patch({ profile })
    } finally {
      setBusy(false)
    }
  }
  return (
    <section className={'yard-lobby' + (prefs.yard ? ' yard-lobby-on' : '')}>
      {prefs.yard && (
        <div className="yard-preview">
          <YardCanvas room={{ ...room, game: null }} self={self} />
        </div>
      )}
      <div>
        <div className="yard-head">
          <SwitchView />
          {canChoose ? (
            <LocationChoice value={location} onChange={changeLocation} count={players.length} busy={busy} />
          ) : (
            <span className="yard-room-location" aria-live="polite">
              <Icon size={17} /> {yards[location]}{location === 'train' && ' ×4'}
            </span>
          )}
        </div>
        {canChoose && players.length > 4 && (
          <small className="muted">Чтобы выбрать купе, оставьте за столом не больше четырёх игроков.</small>
        )}
        {prefs.yard && me >= 0 && <Portraits id={cast(players)[me]} select={pick} disabled={busy} />}
      </div>
    </section>
  )
}
