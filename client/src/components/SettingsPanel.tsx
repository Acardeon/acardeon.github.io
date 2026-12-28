import { Portraits } from '../game/yard/Yard.js'
import { makePortrait, uploadPortrait } from '../services/photo.js'
import type { Preview } from '../services/photo.js'
import { useEffect, useRef, useState } from 'react'
import { Check, Copy, LogOut, Maximize, Save, Send, Upload, Volume2 } from 'lucide-react'
import { AVATARS, MIN_ANIMATION_SPEED } from '../../../shared/game.js'
import type { RoomView } from '../../../shared/game.js'
import { profileSchema } from '../../../shared/schemas.js'
import { Avatar, AVATAR_LABEL } from './Avatar.js'
import { Modal } from './Modal.js'
import { Toggle } from './RoomForms.js'
import { useSettings } from '../stores/settings.js'
import type { BackDesign, Preferences, SortMode, TableDesign } from '../stores/settings.js'
import { useLive } from '../stores/live.js'
import { actionMeta, copyText, logoutTelegram, request } from '../services/realtime.js'
import { unlockAudio } from '../services/audio.js'
import { CardBack } from '../game/CardFace.js'

export function LeaveGame({ room, self, disabled, done }: {
  room: RoomView; self: string; disabled: boolean; done: () => void
}) {
  const [confirming, setConfirming] = useState(false)
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')
  const game = room.game ?? room.poker ?? room.frontier ?? room.club
  const humans = room.members.filter(member => member.seat === 'player' && !member.bot)
  const playing = game && game.phase !== 'FINISHED' && humans.some(member => member.id === self)
  const out = room.game?.players.find(player => player.id === self)?.out
    || room.poker?.players.some(player => player.id === self && player.place !== null)
  const explanation = !playing ? 'Вы покинете комнату и вернётесь в главное меню.'
    : humans.length === 1 ? 'Партия с ботами завершится для всех. Комната закроется.'
    : room.frontier ? 'До конца этой партии ваше место займёт бот.'
    : out ? 'Вы покинете комнату. Ваш результат сохранится.'
    : room.poker ? 'Вы выйдете из турнира. Ваши ставки останутся в банке.'
    : 'Вам будет засчитано техническое поражение. Вы покинете комнату.'

  async function leave() {
    if (pending) return
    setPending(true)
    const reply = playing ? await request('game:leave', actionMeta(game), false)
      : await request('room:leave', {}, false)
    if (reply.ok) done()
    else {
      setError(reply.message)
      setPending(false)
    }
  }

  return <>
    <button type="button" aria-label="Выйти из игры" className="button danger full leave-game" disabled={disabled || pending}
      onClick={() => { setError(''); setConfirming(true) }}><LogOut size={18} /> Выйти из игры</button>
    {confirming && <Modal title="Вы уверены?" onClose={() => { if (!pending) setConfirming(false) }}>
      <div className="dialog-form leave-confirmation">
        <p>{explanation}</p>
        {error && <p className="form-error" role="alert">{error}</p>}
        <div>
          <button type="button" className="button secondary" disabled={pending} onClick={() => setConfirming(false)}>Отмена</button>
          <button type="button" className="button leave-confirm" disabled={pending}
            onClick={() => void leave()}>{pending ? 'Выходим…' : 'Выйти'}</button>
        </div>
      </div>
    </Modal>}
  </>
}

export function SettingsRoomCode({ code }: { code: string }) {
  const [message, setMessage] = useState('')
  useEffect(() => {
    if (!message) return
    const timer = window.setTimeout(() => setMessage(''), 2500)
    return () => window.clearTimeout(timer)
  }, [message])
  return <div className="settings-room-code">
    <span role="status">{message || 'Код комнаты'}</span>
    <code>{code}</code>
    <button type="button" className="icon-button" aria-label="Скопировать код комнаты" title="Скопировать код комнаты"
      onClick={async () => setMessage(await copyText(code) ? 'Код скопирован' : 'Выделите код вручную')}>
      {message === 'Код скопирован' ? <Check size={18} /> : <Copy size={18} />}
    </button>
  </div>
}

export function SettingsPanel({ done, phoneLayout }: { done: () => void; phoneLayout: boolean }) {
  const saved = useSettings()
  const room = useLive(state => state.room)
  const self = useLive(state => state.playerId)
  const game = room?.game ?? room?.poker ?? room?.frontier ?? room?.club
  const roomModel = room?.members.find(m => m.id === self)?.model
  const signedIn = useLive(state => state.session?.mode === 'telegram' && Boolean(state.playerId))
  const [draft, setDraft] = useState<Preferences>(() => ({
    yard:saved.yard, yardControls:saved.yardControls, location:saved.location, ambience:saved.ambience, yardHints:saved.yardHints,
    cameraSensitivity: saved.cameraSensitivity,
    // Display a room-assigned portrait without making it a preference
    // for future rooms when saving unrelated settings.
    profile: roomModel && saved.profile.model ? { ...saved.profile, model: roomModel } : saved.profile,
    sound: saved.sound, volume: saved.volume, effects: saved.effects,
    oled: saved.oled, russianRanks: saved.russianRanks, animated: saved.animated, animationSpeed: saved.animationSpeed, hints: saved.hints,
    mobileTextHints: saved.mobileTextHints,
    sort: saved.sort, back: saved.back, table: saved.table, scale: saved.scale, showPing: saved.showPing,
  }))
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [preview, setPreview] = useState<Preview | null>(null)
  const [photoError, setPhotoError] = useState('')
  const picker = useRef<HTMLInputElement>(null)
  async function loadPhoto(file?: File) {
    setBusy(true)
    setPhotoError('')
    try { setPreview(await makePortrait(file)) }
    catch (e) { setPhotoError(e instanceof Error ? e.message : 'Не удалось загрузить фото.') }
    finally { setBusy(false) }
  }
  const [fullscreen, setFullscreen] = useState(() => Boolean(document.fullscreenElement))
  const put = <K extends keyof Preferences>(key: K, value: Preferences[K]) =>
    setDraft(current => ({ ...current, [key]: value }))
  useEffect(() => {
    const refresh = () => setFullscreen(Boolean(document.fullscreenElement))
    document.addEventListener('fullscreenchange', refresh)
    return () => document.removeEventListener('fullscreenchange', refresh)
  }, [])

  return <form className="dialog-form" onSubmit={async event => {
    event.preventDefault()
    if (busy) return
    const identity = profileSchema.safeParse(draft.profile)
    if (!identity.success) {
      setError('Введите имя из 2–24 символов.')
      return
    }
    setBusy(true)
    if (preview) {
      try { identity.data.avatar = await uploadPortrait(preview) }
      catch (e) {
        setError(e instanceof Error ? e.message : 'Не удалось сохранить фото.')
        setBusy(false)
        return
      }
    }
    const live = useLive.getState()
    if (live.connected && live.room) {
      const result = await request('player:profile', identity.data, false)
      if (!result.ok) {
        setError(result.message)
        setBusy(false)
        return
      }
    }
    saved.patch({ ...draft, profile: identity.data })
    unlockAudio()
    done()
  }}>
    <label className="field"><span>Имя игрока</span><input value={draft.profile.name}
      onChange={event => put('profile', { ...draft.profile, name: event.target.value })}
      minLength={2} maxLength={24} required autoComplete="nickname" /></label>
    <fieldset className="avatar-selector">
      <legend>Аватар</legend>
      <div className="photo-options">
        {preview ? <img alt="Предпросмотр фото" src={preview.image} /> : <Avatar name={draft.profile.avatar} />}
        <input hidden ref={picker} type="file" accept="image/jpeg,image/png,image/webp,image/avif,image/heic,image/heif"
          aria-label="Файл аватара" onChange={event => {
            const file = event.target.files?.[0]
            event.target.value = ''
            if (file) void loadPhoto(file)
          }} />
        <button type="button" className="button secondary" disabled={busy} onClick={() => picker.current?.click()}>
          <Upload size={15} />Загрузить фото</button>
        {signedIn && <button type="button" className="button secondary" disabled={busy} onClick={() => void loadPhoto()}>
          <Send size={15} />Из Telegram</button>}
      </div>
      <small className="photo-note muted">{signedIn ? 'Фото увидят участники комнаты после сохранения.'
        : 'Фото из Telegram доступно после входа через Telegram.'}</small>
      {photoError && <p className="form-error" role="alert">{photoError}</p>}
      {AVATARS.map(avatar => <button key={avatar} type="button" disabled={busy} aria-pressed={!preview && avatar === draft.profile.avatar}
        aria-label={AVATAR_LABEL[avatar]} title={AVATAR_LABEL[avatar]}
        onClick={() => { setPreview(null); setPhotoError(''); put('profile', { ...draft.profile, avatar }) }}><Avatar name={avatar} /></button>)}
    </fieldset>
    <div className="settings-group">
      <h3><Volume2 size={18} /> Звук</h3>
      <Toggle label="Звуковые эффекты" checked={draft.sound} onChange={value => put('sound', value)} />
      <label className="range"><span>Общая громкость</span><input type="range" min="0" max="100" value={draft.volume}
        onChange={event => put('volume', Number(event.target.value))} /><output>{draft.volume}%</output></label>
      <label className="range"><span>Громкость эффектов</span><input type="range" min="0" max="100" value={draft.effects}
        onChange={event => put('effects', Number(event.target.value))} /><output>{draft.effects}%</output></label>
    </div>
    <div className="settings-group">
      {(room?.settings.mode ?? 'durak') === 'durak' && <>
        <h3>Дурак</h3>
        <Toggle label="3D-двор" checked={draft.yard} onChange={yard=>setDraft(d=>({...d,yard,oled:yard?false:d.oled}))}/>
        <div className="field">
          <span>Ваш персонаж в 3D</span>
          <Portraits id={draft.profile.model ?? roomModel} select={model=>put('profile',{...draft.profile,model})}/>
        </div>
        {draft.yard && <>
          <div className="yard-input-choice">
            <strong>Управление в 3D</strong>
            <div className="yard-choice" role="group" aria-label="Схема управления">
              <button type="button" onClick={()=>put('yardControls','classic')} aria-pressed={draft.yardControls==='classic'}>Классическая</button>
              <button type="button" onClick={()=>put('yardControls','free')} aria-pressed={draft.yardControls==='free'}>Свободный обзор</button>
            </div>
            <small className="muted">{draft.yardControls==='free'
              ? 'Двигайте мышью для обзора. A/D листают карты, пробел выбирает, Z/C меняют цель, E бросает карты. S выполняет доступное действие «Взять», «Пас», «Бито» или «Отбой». X открывает меню анимаций, клавиши 1–4 выбирают жест, в купе также доступны 5 и 6. F возвращает взгляд к столу.'
              : 'Зажмите правую кнопку мыши для обзора. Левой кнопкой выбирайте карты и открывайте анимации.'}</small>
          </div>
          <label className="range"><span>Чувствительность камеры</span>
            <input type="range" min="25" max="200" step="5" aria-label="Чувствительность камеры"
              value={draft.cameraSensitivity} onChange={e=>put('cameraSensitivity',Number(e.target.value))}/>
            <output>{draft.cameraSensitivity}%</output>
          </label>
          {!phoneLayout&&<Toggle label="Текстовые подсказки во дворе" checked={draft.yardHints} onChange={value=>put('yardHints',value)}/>}
          <label className="range"><span>Звуки локации</span><input type="range" min="0" max="100" value={draft.ambience}
            onChange={e=>put('ambience',Number(e.target.value))}/><output>{draft.ambience}%</output></label>
        </>}
      </>}
      <h3>Игровой стол</h3>
      <div className="oled-mobile-setting">
        <Toggle label="Защита OLED дисплеев" checked={draft.oled} onChange={value => put('oled', value)} />
        <small className="muted">Чёрный фон во время игры. Чтобы снова открыть настройки, коснитесь пустого места на столе.</small>
      </div>
      <Toggle label="Анимации" checked={draft.animated} onChange={value => put('animated', value)} />
      <label className="range"><span>Скорость анимаций</span><input type="range" min={MIN_ANIMATION_SPEED} max="1.75" step=".05" value={draft.animationSpeed}
        onChange={event => put('animationSpeed', Number(event.target.value))} /><output>{draft.animationSpeed.toFixed(2)}×</output></label>
      <Toggle label="Русские обозначения карт · Т К Д В" checked={draft.russianRanks} onChange={value => put('russianRanks', value)} />
      {phoneLayout && (!room || room.settings.mode === 'durak') &&
        <Toggle label="Текстовые подсказки в Дураке" checked={draft.mobileTextHints} onChange={value => put('mobileTextHints', value)} />}
      <Toggle label="Подсветка допустимых карт" checked={draft.hints} onChange={value => put('hints', value)} />
      <label className="range"><span>Масштаб карт</span><input type="range" min="75" max="145" step="5" value={draft.scale}
        onChange={event => put('scale', Number(event.target.value))} /><output>{draft.scale}%</output></label>
      <div className="form-grid">
        <label className="field"><span>Автосортировка</span><select value={draft.sort} onChange={event => put('sort', event.target.value as SortMode)}>
          <option value="free">Вручную</option><option value="suit">По масти</option><option value="rank">По достоинству</option>
        </select></label>
        <label className="field"><span>Цвет стола</span><select value={draft.table} onChange={event => put('table', event.target.value as TableDesign)}>
          <option value="pine">Хвойный</option><option value="slate">Сланцевый</option><option value="wine">Винный</option>
        </select></label>
      </div>
      <fieldset className="back-selector"><legend>Дизайн рубашки</legend>
        {([['classic', 'Классическая'], ['burgundy', 'Бордовая'], ['midnight', 'Синяя']] as [BackDesign, string][]).map(([design, label]) =>
          <button key={design} type="button" aria-pressed={draft.back === design} aria-label={label}
            title={label} onClick={() => put('back', design)}><CardBack theme={design} /></button>)}
      </fieldset>
      <Toggle label="Показывать задержку" checked={draft.showPing} onChange={value => put('showPing', value)} />
      {document.fullscreenEnabled ? <button className="button secondary full" type="button" onClick={async () => {
        try {
          if (document.fullscreenElement) await document.exitFullscreen()
          else await document.documentElement.requestFullscreen()
        } catch { setError('Не удалось переключить полноэкранный режим.') }
      }}><Maximize size={17} /> {fullscreen ? 'Выйти из полноэкранного режима' : 'Полноэкранный режим'}</button>
        : <p className="muted">Полноэкранный режим зависит от браузера.</p>}
    </div>
    {error && <p className="form-error" role="alert">{error}</p>}
    <button type="submit" className="button primary full" disabled={busy}><Save size={17} /> Сохранить</button>
    {signedIn && <button type="button" className="button ghost full" disabled={busy} onClick={async () => {
      const { room, playerId } = useLive.getState()
      const current = room?.game?.players.find(player => player.id === playerId)
      const poker = room?.poker?.players.find(player => player.id === playerId)
      if (((current && !current.out && room?.game?.phase !== 'FINISHED') || (poker && poker.place === null && !room?.poker?.result)) && !window.confirm('Выйти из аккаунта во время партии?')) return
      setBusy(true)
      if (!await logoutTelegram()) {
        setError('Не удалось выйти из Telegram. Попробуйте ещё раз.')
        setBusy(false)
      }
    }}><LogOut size={17} /> Выйти из Telegram</button>}
    {room && self && <LeaveGame key={room.code + (game?.id ?? '') + (game?.phase === 'FINISHED')}
      room={room} self={self} disabled={busy} done={done} />}
  </form>
}
