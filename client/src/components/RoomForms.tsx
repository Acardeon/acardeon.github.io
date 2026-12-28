import { useState } from 'react'
import { ArrowRight, Check, Eye, EyeOff, LockKeyhole, Save } from 'lucide-react'
import { YARD_LOCATIONS, YARD_NAMES, type YardLocation, QUIZ_TOPICS, BOT_DELAYS, DEFAULT_BOT_DELAY, DEFAULT_ROOM, turnOptions } from '../../../shared/game.js'
import type { QuizTopic, GameMode, DeckSize, Profile, RoomSettings, RoomView, TurnTime } from '../../../shared/game.js'
import { passwordSchema, profileSchema, settingsSchema } from '../../../shared/schemas.js'
import { useSettings } from '../stores/settings.js'
import { useLive } from '../stores/live.js'
import { request } from '../services/realtime.js'

export function Toggle({ label, checked, onChange }: { label: string; checked: boolean; onChange: (value: boolean) => void }) {
  return <label className="toggle-row">
    <span>{label}</span>
    <input type="checkbox" role="switch" checked={checked} onChange={event => onChange(event.target.checked)} />
    <span className="switch" aria-hidden="true" />
  </label>
}

function Password({ password, onChange, required, changing, autoComplete = 'off' }: {
  password: string; onChange: (value: string) => void; required: boolean; changing?: boolean; autoComplete?: 'new-password' | 'off'
}) {
  const [visible, setVisible] = useState(false)
  return <label className="field">
    <span>{changing ? 'Новый пароль' : 'Пароль комнаты'}</span>
    <span className="password-wrap">
      <input type={visible ? 'text' : 'password'} value={password} onChange={event => onChange(event.target.value)}
        placeholder={changing ? 'Оставьте пустым, чтобы сохранить' : 'Не менее 4 символов'}
        minLength={4} maxLength={96} required={required} autoComplete={autoComplete} />
      <button type="button" className="icon-button password-visibility" aria-label={visible ? 'Скрыть пароль' : 'Показать пароль'}
        onClick={() => setVisible(!visible)}>{visible ? <EyeOff size={18} /> : <Eye size={18} />}</button>
    </span>
  </label>
}

export function ModePicker({ mode, change }: { mode: GameMode; change: (mode: GameMode) => void }) {
  return <div className="mode-picker" role="group" aria-label="Выбор игры">
    <button type="button" aria-pressed={mode === 'durak'} onClick={() => change('durak')}>Подкидной Дурак</button>
    <button type="button" aria-pressed={mode === 'holdem'} onClick={() => change('holdem')}>Техасский холдем</button>
    <button type="button" aria-pressed={mode === 'checkers'} onClick={() => change('checkers')}>Шашки</button>
    <button type="button" aria-pressed={mode === 'blackjack'} onClick={() => change('blackjack')}>Блэкджек</button>
    <button type="button" aria-pressed={mode === 'frontier'} onClick={() => change('frontier')}>Квизарион</button>
  </div>
}

export function TopicPicker({ selected = QUIZ_TOPICS, change, disabled = false }: {
  selected?: readonly QuizTopic[]
  change?: (next: QuizTopic[]) => void
  disabled?: boolean
}) {
  const all = selected.length === QUIZ_TOPICS.length
  return <fieldset className="quiz-topics" disabled={disabled}>
    <legend>Темы вопросов · {selected.length} из {QUIZ_TOPICS.length}</legend>
    <div>{QUIZ_TOPICS.map(topic => {
      const active = selected.includes(topic)
      if (!change) return active ? <span key={topic}>{topic}</span> : null
      return <button type="button" key={topic} aria-pressed={active}
        disabled={active && selected.length === 1}
        onClick={() => change(QUIZ_TOPICS.filter(t => t === topic ? !active : selected.includes(t)))}>
        {active && <Check size={14} aria-hidden="true" />} {topic}
      </button>
    })}</div>
    {change && <div className="quiz-tools">
      <small>Выберите хотя бы одну тему</small>
      <button type="button" disabled={all} onClick={() => change([...QUIZ_TOPICS])}>Выбрать все</button>
    </div>}
  </fieldset>
}

export function RoomForm({ room, done, mode = 'durak' }: { room?: RoomView; done: () => void; mode?: GameMode }) {
  const profile = useSettings(state => state.profile)
  const patch = useSettings(state => state.patch)
  const publicOrigin = useLive(state => state.session?.publicOrigin)
  const titles={frontier:'Квизарион',checkers:'Русские шашки',blackjack:'Блэкджек',durak:DEFAULT_ROOM.name,holdem:DEFAULT_ROOM.name}
  const [settings, setSettings] = useState<RoomSettings>(room?.settings ?? { ...DEFAULT_ROOM, mode, name:titles[mode],
    deckSize: mode === 'durak' ? DEFAULT_ROOM.deckSize : 52,
    ...(mode==='checkers'&&{maxPlayers:2}), ...(mode === 'frontier' && {maxPlayers: 3, turnSeconds: 15 }) })
  const [location, setLocation] = useState<YardLocation>(() => useSettings.getState().location)
  const durak = (settings.mode ?? 'durak') === 'durak'
  const train = durak && (room ? room.location : location) === 'train'
  const quiz = settings.mode === 'frontier'
  const blackjack=settings.mode==='blackjack'
  const checkers=settings.mode==='checkers'
  const poker = settings.mode === 'holdem'
  const [name, setName] = useState(profile.name)
  const [password, setPassword] = useState('')
  const [passwordChoice, setRequirePassword] = useState(room?.passwordRequired)
  const requirePassword = passwordChoice ?? (!durak && !publicOrigin)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const change = <K extends keyof RoomSettings>(key: K, value: RoomSettings[K]) =>
    setSettings(current => ({ ...current, [key]: value }))
  const mustEnterPassword = requirePassword && !room?.passwordRequired

  return <form className="dialog-form" autoComplete="off" onSubmit={async event => {
    event.preventDefault()
    if (busy) return
    const validated = settingsSchema.safeParse(train ? { ...settings, maxPlayers: 4 } : settings)
    const identity = profileSchema.safeParse({ ...profile, name })
    if (!validated.success || !identity.success
      || (requirePassword && (mustEnterPassword || password) && !passwordSchema.safeParse(password).success)) {
      setError('Проверьте название, имя и пароль комнаты. Пароль должен содержать хотя бы 4 символа.')
      return
    }
    setBusy(true)
    setError('')
    const newPassword = requirePassword && password ? password : undefined
    const result = room
      ? await request('room:settings', { settings: validated.data, password: requirePassword ? newPassword : null }, false)
      : await request('room:create', { ...(durak && { location }), settings: validated.data, password: newPassword, profile: identity.data }, false)
    if (result.ok) {
      if (!room) patch({ profile: identity.data })
      done()
    } else {
      setError(result.message)
      setBusy(false)
    }
  }}>
    <ModePicker mode={settings.mode ?? 'durak'} change={mode => setSettings({
      ...settings, mode,
      name: Object.values(titles).includes(settings.name) ? titles[mode] : settings.name,
      ...(mode==='checkers'&&{maxPlayers:2}),
      ...(mode==='durak' && room?.location==='train' && {maxPlayers:4}),
      ...(mode === 'frontier' && { maxPlayers: 3 }),
      turnSeconds: turnOptions(mode).includes(settings.turnSeconds) ? settings.turnSeconds : mode === 'frontier' ? 15 : 0,
      deckSize: mode !== 'durak' ? 52 : durak ? settings.deckSize : DEFAULT_ROOM.deckSize,
    })} />
    {quiz && <TopicPicker selected={settings.topics} disabled={busy} change={topics => change('topics', topics)} />}
    <div className="form-grid">
      <label className="field"><span>Название комнаты</span><input value={settings.name} onChange={event => change('name', event.target.value)} required minLength={2} maxLength={40} /></label>
      {!room && <label className="field"><span>Имя создателя</span><input value={name} onChange={event => setName(event.target.value)} required minLength={2} maxLength={24} /></label>}
      {requirePassword && <Password autoComplete="new-password" password={password} onChange={setPassword} required={mustEnterPassword} changing={room?.passwordRequired} />}
      {!room && durak && <label className="field"><span>Локация</span>
        <select value={location} onChange={event => setLocation(event.target.value as YardLocation)}>
          {YARD_LOCATIONS.map(key => <option key={key} value={key}>{YARD_NAMES[key]}</option>)}
        </select>
      </label>}
      <label className="field"><span>{quiz ? 'Участники' : 'Мест за столом'}</span><select disabled={quiz||checkers||train} value={train ? 4 : settings.maxPlayers}
        onChange={event => change('maxPlayers', Number(event.target.value))}>
        {(train ? [4] : [2, 3, 4, 5, 6]).map(count => <option key={count} value={count}>{count}</option>)}
      </select></label>
      {quiz||checkers ? null : poker||blackjack ? <label className="field"><span>Стартовый стек</span><select value={settings.stack ?? 2000}
        onChange={event => change('stack', Number(event.target.value) as RoomSettings['stack'])}>
        {[1000, 2000, 5000].map(n => <option value={n} key={n}>{n} фишек</option>)}
      </select></label> : <label className="field"><span>Колода</span><select value={settings.deckSize}
        onChange={event => change('deckSize', Number(event.target.value) as DeckSize)}>
        <option value={36}>36 карт</option><option value={52}>52 карты</option>
      </select></label>}
      {!poker && !quiz && !checkers && !blackjack && <label className="field"><span>Правила дурака</span>
        <select value={settings.variant ?? 'throwIn'} onChange={event => change('variant', event.target.value as RoomSettings['variant'])}>
          <option value="throwIn">Подкидной</option><option value="transfer">Подкидной с переводным</option>
        </select>
      </label>}
      {!poker && !quiz && !checkers && !blackjack && <label className="field"><span>Кто подкидывает</span>
        <select value={settings.throwers ?? 'all'} onChange={event => change('throwers', event.target.value as RoomSettings['throwers'])}>
          <option value="all">Все</option><option value="neighbors">Только соседи</option>
        </select>
      </label>}
      <label className="field"><span>Скорость ходов ботов</span>
        <select value={settings.botDelay ?? DEFAULT_BOT_DELAY}
          onChange={event => change('botDelay', Number(event.target.value) as RoomSettings['botDelay'])}>
          {BOT_DELAYS.map((ms, i) => <option value={ms} key={ms}>
            {['Очень быстро', 'Быстро', 'Обычно', 'Медленно', 'Очень медленно'][i]} · {(ms / 1000).toLocaleString('ru-RU')} с
          </option>)}
        </select>
      </label>
      <label className="field"><span>{quiz ? 'Время на ответ' : 'Таймер хода'}</span><select value={settings.turnSeconds}
        onChange={event => change('turnSeconds', Number(event.target.value) as TurnTime)}>
        {turnOptions(settings.mode).map(seconds => <option key={seconds} value={seconds}>{seconds ? seconds + ' секунд' : 'Отключён'}</option>)}
      </select></label>
    </div>
    <p className="room-form-summary"><LockKeyhole size={15} /> {checkers?'Поле 8 × 8 · Обязательное взятие · Летающие дамки':blackjack?'Пять раздач · Блэкджек 3:2 · Дилер стоит на 17':quiz ? 'Россия · 15 областей · 3 участника' : poker ? 'Безлимитный турнир · 52 карты · Блайнды 10/20' : settings.variant === 'transfer' ? 'До первой защиты можно перевести атаку картой того же достоинства' : 'По 6 карт на руки · Первый отбой до 5 карт'}</p>
    <div className="toggles">
      {!poker && !quiz && !checkers && !blackjack && <Toggle label="Шулеры" checked={!!settings.cheats} onChange={value => change('cheats', value)} />}
      {!poker && !quiz && !checkers && !blackjack && settings.cheats && <div className="cheat-options">
        <p>Проверяйте карты соперников до отбоя. Для отбоя нужно согласие всех игроков.</p>
        <Toggle label="Наказание шулера" checked={!!settings.cheatPenalty} onChange={value => change('cheatPenalty', value)} />
        <p>Если обман раскрыли, шулер получает ещё одну карту из колоды, пока она не опустела.</p>
      </div>}
      <Toggle label="Требовать пароль при входе" checked={requirePassword} onChange={enabled => {
        setRequirePassword(enabled)
        if (!enabled) setPassword('')
      }} />
      <Toggle label="Разрешить зрителей" checked={settings.spectators} onChange={value => change('spectators', value)} />
      <Toggle label="Текстовый чат" checked={settings.chat} onChange={value => change('chat', value)} />
      <Toggle label="Звуки в комнате" checked={settings.sound} onChange={value => change('sound', value)} />
    </div>
    {error && <p className="form-error" role="alert">{error}</p>}
    <button type="submit" className="button primary full" disabled={busy}>
      {room ? <Save size={17} /> : <ArrowRight size={17} />}{room ? 'Сохранить настройки' : 'Создать комнату'}
    </button>
  </form>
}

export function JoinForm({ invite, done }: { invite: string; done: () => void }) {
  const saved = useSettings(state => state.profile)
  const patch = useSettings(state => state.patch)
  const publicOrigin = useLive(state => state.session?.publicOrigin)
  const [profile, setProfile] = useState<Profile>(saved)
  const [code, setCode] = useState(invite)
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(!publicOrigin)
  const [needPassword, setNeedPassword] = useState(false)
  const [spectate, setSpectate] = useState(false)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  return <form className="dialog-form" onSubmit={async event => {
    event.preventDefault()
    if (busy) return
    const identity = profileSchema.safeParse(profile)
    if (!identity.success) {
      setError('Введите имя из 2–24 символов.')
      return
    }
    setBusy(true)
    setError('')
    const result = await request('room:join', { code, password: password || undefined, profile: identity.data, spectate }, false)
    if (result.ok) {
      patch({ profile: identity.data })
      done()
    } else {
      if (result.code === 'PASSWORD_REQUIRED') {
        setShowPassword(true)
        setNeedPassword(true)
      }
      setError(result.message)
      setBusy(false)
    }
  }}>
    <label className="field"><span>Код комнаты</span><input value={code} placeholder="K7F92A"
      className="code-input" onChange={event => {
        setCode(event.target.value.toUpperCase().replace(/[^A-Z2-9]/g, ''))
        setNeedPassword(false)
        setPassword('')
        setError('')
      }}
      autoCapitalize="characters" minLength={6} maxLength={6} required /></label>
    {showPassword ? <Password password={password} onChange={setPassword} required={needPassword} />
      : <button type="button" className="button ghost password-option" onClick={() => setShowPassword(true)}><LockKeyhole size={16} /> Ввести пароль комнаты</button>}
    <label className="field"><span>Ваше имя</span><input value={profile.name} onChange={event => setProfile({ ...profile, name: event.target.value })}
      required minLength={2} maxLength={24} autoComplete="nickname" /></label>
    <Toggle label="Войти зрителем" checked={spectate} onChange={setSpectate} />
    {error && <p className="form-error" role="alert">{error}</p>}
    <button type="submit" className="button primary full" disabled={busy}><Check size={18} /> Присоединиться</button>
  </form>
}
