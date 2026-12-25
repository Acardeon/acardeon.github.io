import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { Box, Grid2X2, LocateFixed, RotateCcw, RotateCw, HelpCircle } from 'lucide-react'
import { useReducedMotion } from 'framer-motion'
import { MODELS, type ModelId, type RoomView } from '../../../../shared/game.js'
import { useLive } from '../../stores/live.js'
import { useSettings } from '../../stores/settings.js'
import { request } from '../../services/realtime.js'
import type { stage, StageState } from './stage.js'
import { CardFace } from '../CardFace.js'
import { cast } from './seats.js'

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
const names = ['Вова Адидас', 'Вован', 'Кащей', 'Комментатор', 'Свидетель', 'Скуфьин']
export function Portraits({
  id,
  select,
  disabled,
}: {
  id?: ModelId
  select: (id: ModelId) => void
  disabled?: boolean
}) {
  return (
    <div className="yard-portraits" role="group" aria-label="Внешность за столом">
      {MODELS.map((k, i) => (
        <button
          type="button"
          key={k}
          aria-label={names[i]}
          title={names[i]}
          aria-pressed={id === k}
          disabled={disabled}
          onClick={() => select(k)}
        >
          <img width="74" height="74" src={import.meta.env.BASE_URL + 'yard/' + k + '.webp'} alt="" />
          <span>{names[i]}</span>
        </button>
      ))}
    </div>
  )
}

function Ambience({ enabled }: { enabled: boolean }) {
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
    document.addEventListener('pointerdown', sync)
    document.addEventListener('visibilitychange', sync)
    return () => {
      document.removeEventListener('pointerdown', sync)
      document.removeEventListener('visibilitychange', sync)
      audio.pause()
    }
  }, [enabled, prefs.ambience, prefs.sound, prefs.volume])
  return <audio loop preload="none" ref={ref} src={import.meta.env.BASE_URL + 'yard/linden.mp3'} />
}

export function YardCanvas({ room, self = '' }: { room?: RoomView; self?: string }) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const runtime = useRef<ReturnType<typeof stage> | null>(null)
  const prefs = useSettings()
  const reduced = useReducedMotion()
  const game = room?.game ?? undefined
  const members = room?.members.filter((m) => m.seat === 'player') ?? []
  const models = game
    ? cast(game.players.map((p) => members.find((m) => m.id === p.id) ?? p))
    : members.length
      ? cast(members)
      : ([prefs.profile.model ?? 'M03', prefs.profile.model === 'M01' ? 'M05' : 'M01'] as ModelId[])
  const data: StageState = {
    models,
    self,
    game,
    batch: useLive((s) => s.batch),
    connected: useLive((s) => s.connected),
    animate: prefs.animated && !reduced,
  }
  const latest = useRef(data)
  useLayoutEffect(() => {
    latest.current = data
    runtime.current?.update(data)
  })
  const appearance = (game ? models : models.slice(0, 2)).join() + prefs.russianRanks + prefs.back + prefs.scale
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
      <canvas key={appearance} className="yard-canvas" ref={canvas} aria-label="Двор под липой" />
      {game && (
        <>
          {pair && (
            <div className="yard-lens" aria-label="Увеличенные карты">
              <CardFace card={pair.attack} />
              {pair.defense && <CardFace card={pair.defense} />}
            </div>
          )}
          <Ambience enabled={!!room?.settings.sound} />
          <div className="yard-view-tools">
            <button type="button" aria-label="Управление обзором" aria-expanded={help} onClick={() => setHelp(!help)}>
              <HelpCircle />
            </button>
            <button type="button" aria-label="Наклон влево" data-lean="1">
              <RotateCcw />
            </button>
            <button
              type="button"
              aria-label="Вернуть взгляд на стол"
              data-center
              onClick={() => runtime.current?.center()}
            >
              <LocateFixed />
            </button>
            <button type="button" aria-label="Наклон вправо" data-lean="-1">
              <RotateCw />
            </button>
          </div>
          {help && (
            <aside className="yard-help">
              <b>Как осмотреться</b>
              <span>Ведите пальцем по двору или мышью с зажатой правой кнопкой.</span>
              <span>Наведите мышь на пару или удерживайте её пальцем, чтобы рассмотреть карты.</span>
              <span>V — свободный взгляд. Esc или клик освобождает курсор.</span>
              <span>Q и E — наклон головы. Пробел возвращает взгляд на стол.</span>
            </aside>
          )}
          <span className="yard-free-hint">Свободный взгляд · Esc</span>
          <button className="yard-return" type="button" data-center onClick={() => runtime.current?.center()}>
            К картам · {game.hand.length}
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
          {prefs.yard && <strong>Двор под липой</strong>}
        </div>
        {prefs.yard && me >= 0 && <Portraits id={cast(players)[me]} select={pick} disabled={busy} />}
      </div>
    </section>
  )
}
