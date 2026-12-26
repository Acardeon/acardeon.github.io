import { useAudit, Fairness, AuditIcon, UnsignedNotice } from './components/Fairness.js'
import { useEffect, useState } from 'react'
import { AnimatePresence, motion, MotionConfig, useReducedMotion } from 'framer-motion'
import { BookOpen, Settings, Wifi, WifiOff } from 'lucide-react'
import { ClubBoard } from './game/ClubBoard.js'
import type { GameMode } from '../../shared/game.js'
import { Frontier } from './game/Frontier.js'
import { PokerBoard } from './game/PokerBoard.js'
import { ROOM_CODE_PATTERN } from '../../shared/game.js'
import { DurakBar, usePhoneLayout } from './components/DurakBar.js'
import { Brand } from './components/Brand.js'
import { Avatar } from './components/Avatar.js'
import { Modal } from './components/Modal.js'
import { JoinForm, RoomForm } from './components/RoomForms.js'
import { Rules } from './components/Rules.js'
import { SettingsPanel, SettingsRoomCode } from './components/SettingsPanel.js'
import { finaleTime } from './game/yard/seats.js'
import { Board } from './game/Board.js'
import { SuitMark } from './game/CardFace.js'
import { Home } from './pages/Home.js'
import { Lobby } from './pages/Lobby.js'
import { Results } from './pages/Results.js'
import { unlockAudio } from './services/audio.js'
import { actionMeta, request, retryConnection } from './services/realtime.js'
import { backend } from './services/backend.js'
import { useLive } from './stores/live.js'
import { useSettings } from './stores/settings.js'

type Screen = 'exit' | 'fairness' | 'create' | 'join' | 'rules' | 'settings' | 'roomSettings' | null
const query = new URLSearchParams(window.location.search)
const inviteCode = query.get('room')?.toUpperCase() ?? ''
const validInvite = ROOM_CODE_PATTERN.test(inviteCode)
const inviteQuery = validInvite ? '?room=' + inviteCode : ''
const loginNote = query.get('login') === 'cancelled' ? 'Вход через Telegram отменён.'
  : query.get('login') === 'failed' ? 'Не удалось войти через Telegram. Попробуйте ещё раз.' : undefined
const title: Record<Exclude<Screen, null>, string> = {
  exit: 'Вы хотите выйти?', fairness: 'Честность партии', create: 'Создать комнату', join: 'Присоединиться к комнате', rules: 'Правила игры',
  settings: 'Настройки игрока', roomSettings: 'Настройки комнаты',
}

export function App() {
  const [mode, setMode] = useState<GameMode>('durak')
  const [modal, setModal] = useState<Screen>(validInvite || query.get('join') === '1' ? 'join' : null)
  const [lobbyFor, setLobbyFor] = useState<string | null>(null)
  const preferences = useSettings()
  const { connected, unavailable, everConnected, playerId, room, message, messageId, latency, session, batch } = useLive()
  const local = room?.members.find(player => player.id === playerId)
  const profile = local ?? preferences.profile

  useEffect(() => {
    if (room && modal === 'join') setModal(null)
  }, [room, modal])

  useEffect(() => {
    if (!message) return
    const timer = window.setTimeout(() => useLive.setState({ message: null }), 4800)
    return () => window.clearTimeout(timer)
  }, [message, messageId])

  const auditStatus = useAudit(room,playerId)
  const game = room?.game ?? room?.poker ?? room?.frontier ?? room?.club
  // Keep the board mounted for the last pickup. A reconnect has no cue
  // batch and goes straight to the results, as do an abort and reduced motion.
  const [shownResult, setShownResult] = useState<string>()
  const yardView = preferences.yard && !preferences.oled && (room?.settings.mode ?? mode) === 'durak'
  const reduced = useReducedMotion() && !yardView
  const result = room?.game?.result
  const inYard = preferences.yard && !preferences.oled &&
    (result?.reason === 'draw' || (result?.reason === 'fool' && !!result.foolId))
  const yardFinale = inYard && batch?.cues.some(c => c.kind === 'finish')
  const finishing = room?.game?.phase === 'FINISHED' && room.game.id !== shownResult &&
    preferences.animated && !reduced && (yardFinale || batch?.cues.some(c => c.kind === 'take' || c.kind === 'discard'))
  useEffect(() => {
    if (!finishing || !game) return
    let current = true
    if(preferences.yard && !preferences.oled) {
      const timer=window.setTimeout(()=>setShownResult(game.id),yardFinale ? finaleTime(preferences.animationSpeed, !!result?.epaulettes) : 420/preferences.animationSpeed)
      return ()=>window.clearTimeout(timer)
    }
    const animations = document.querySelector('.card-motion-layer')?.getAnimations({ subtree: true }) ?? []
    void Promise.allSettled(animations.map(a => a.finished)).then(() => {
      if (current) setShownResult(game.id)
    })
    return () => { current = false }
  }, [finishing, game?.id, yardFinale])
  const finished = game?.phase === 'FINISHED' && !finishing
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'instant' })
  }, [game?.id, room?.code])
  useEffect(() => {
    if (room?.settings.mode) setMode(room.settings.mode)
  }, [room?.settings.mode])
  const dismiss = () => setModal(null)
  const [leaving,setLeaving] = useState(false)
  const playing = game && game.phase !== 'FINISHED' && local?.seat === 'player'
  async function goHome() {
    if (leaving) return
    if (!room) { dismiss(); setMode('durak'); return }
    if (playing && modal !== 'exit') { setModal('exit'); return }
    setLeaving(true)
    try {
      const reply = playing && game ? await request('game:leave', actionMeta(game)) : await request('room:leave', {})
      if (reply.ok) dismiss()
    } finally { setLeaving(false) }
  }
  useEffect(()=>{ if (!room && modal==='exit') setModal(null) },[room,modal])
  const joined = () => {
    dismiss()
    const url = new URL(window.location.href)
    url.searchParams.delete('room')
    url.searchParams.delete('join')
    url.searchParams.delete('login')
    window.history.replaceState(null, '', url)
  }
  const login = !playerId && session?.mode === 'telegram'
    ? { href: backend + '/api/auth/telegram/start' + inviteQuery, note: loginNote, redirect: false }
    : session?.mode === 'redirect' && session.publicOrigin
      ? { href: session.publicOrigin + '/' + inviteQuery, redirect: true } : undefined
  const oled = preferences.oled && !room?.club && !!game && !finished && !('pause' in game && game.pause) && connected
  useEffect(() => {
    if (!oled) return
    const escape = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !modal && !document.querySelector('.reaction-panel')) preferences.patch({ oled: false })
    }
    window.addEventListener('keydown', escape)
    return () => window.removeEventListener('keydown', escape)
  }, [oled, modal, preferences.patch])
  const phoneLayout = usePhoneLayout()
  const phone = phoneLayout && !!room?.game && !!playerId && !finished && !oled
  const visibleModal = (modal === 'join' || modal === 'create') && !playerId ? null : modal

  return <MotionConfig reducedMotion={!preferences.animated ? 'always' : yardView ? 'never' : 'user'}
    transition={{ duration: preferences.animated ? .22 / preferences.animationSpeed : 0, ease: 'easeOut' }}>
    <div style={{ '--speed': preferences.animationSpeed } as React.CSSProperties} className={preferences.animated ? 'app-shell' : 'app-shell app-shell--still'}
      data-yard-motion={yardView && preferences.animated || undefined}
      data-durak-phone={phone || undefined}
      data-oled={oled && !room?.frontier || undefined} data-night-map={oled && !!room?.frontier || undefined}
      onClick={event => {
        if (!oled || modal || !(event.target instanceof Element)) return
        const hit = event.target
        if (hit.closest('.game-main') && !hit.closest('button,input,.table-card,.table-pile,.table-seat,.hand-tray,.betting,.community-slot,.pocket')) {
          setModal('settings')
        }
      }}
      onPointerDownCapture={unlockAudio} onKeyDownCapture={unlockAudio}>
      {game && <button className="fairness-info" type="button" aria-label="Честность партии" title="Честность партии"
        onClick={() => setModal('fairness')}><AuditIcon warning={auditStatus==='mismatch'}/></button>}
      {room?.audit && !room.audit.signed && <UnsignedNotice key={room.audit.root}/>}
      <header className="site-header">
        <div className="header-inner">
          <Brand home={goHome} />
          {phone && room?.game && playerId
            ? <DurakBar key={room.game.id} room={room} game={room.game} self={playerId} home={goHome} show={setModal} />
            : <>
          <nav className="header-nav" aria-label="Меню">
            <button type="button" className="button ghost nav-button" onClick={() => setModal('rules')} aria-label="Правила игры"><BookOpen size={17} /><span>Правила игры</span></button>
            <button type="button" className="button ghost nav-button" onClick={() => setModal('settings')} aria-label="Настройки"><Settings size={17} /><span>Настройки</span></button>
          </nav>
          <div className="header-account">
            <span className={`connection ${connected ? 'connection--online' : ''}`} aria-live="polite">
              <i />{connected ? 'В сети' : login ? 'Ожидание входа' : everConnected ? 'Переподключение' : 'Подключение'}
              {connected && preferences.showPing && latency !== null && <small>{latency} мс</small>}
            </span>
            <button type="button" className="profile-button" aria-label={`Изменить профиль: ${profile.name}`} onClick={() => setModal('settings')}>
              <Avatar name={profile.avatar} /><span>{profile.name}</span>
            </button>
          </div>
          <button type="button" className="oled-switch" role="switch" aria-label="Защита OLED дисплеев"
            title="Защита OLED дисплеев" aria-checked={preferences.oled}
            onClick={() => preferences.patch({ oled: !preferences.oled })}>
            <span className="switch" aria-hidden="true" />
          </button>
          </>}
        </div>
      </header>

      {room && playerId ? (
        room.club ? <ClubBoard key={room.club.id} game={room.club} self={playerId} room={room}/> :
        room.frontier ? <Frontier home={goHome} key={room.frontier.id} settings={() => setModal('settings')} rules={() => setModal('rules')} game={room.frontier} room={room} self={playerId} /> :
        room.poker && (!finished || lobbyFor !== room.poker.id) ? <PokerBoard key={room.poker.id} self={playerId} room={room} game={room.poker} showLobby={() => {
          setLobbyFor(room.poker!.id)
          if (room.hostId === playerId) void request('room:lobby', {})
        }} /> : room.game && (!finished || lobbyFor !== room.game.id) ? <>
          {(!finished || inYard) && <Board phone={phone} key={room.game.id} room={room} game={room.game} self={playerId} results={finished} />}
          {finished && <Results room={room} self={playerId} inYard={inYard} showLobby={() => {
            setLobbyFor(room.game!.id)
            if (room.hostId === playerId) void request('room:lobby', {})
          }} />}
        </>
          : <Lobby key={room.code} room={room} self={playerId} settings={() => setModal('roomSettings')} summary={() => setLobbyFor(null)} />
      ) : <>
        <Home mode={mode} setMode={setMode} create={() => setModal('create')} join={() => setModal('join')} ready={connected} login={login} />
        <footer className="home-footer">
          <span><SuitMark /> Игра на условные очки</span>
        </footer>
      </>}

      {visibleModal && <Modal key={visibleModal} title={title[visibleModal]} onClose={dismiss}>
        {unavailable && <Offline />}
        {room && (modal === 'settings' || modal === 'roomSettings') && <SettingsRoomCode key={room.code} code={room.code} />}
        {modal === 'fairness' && room && <Fairness key={(game?.id??'')+'-'+room.poker?.round} room={room} status={auditStatus}/>}
        {modal === 'exit' && <div className="dialog-form leave-confirmation">
          <p>{room?.members.filter(m=>m.seat==='player'&&!m.bot).length===1?'Партия с ботами завершится.':room?.frontier?'Ваше место займёт бот.':'Вы покинете текущую партию и комнату.'}</p>
          <button type="button" className="button secondary" onClick={dismiss} disabled={leaving}>Нет</button>
          <button type="button" className="button danger" onClick={goHome} disabled={leaving||!connected}>Да</button>
        </div>}
        {modal === 'create' && <RoomForm mode={mode} done={dismiss} />}
        {modal === 'join' && <JoinForm invite={validInvite ? inviteCode : ''} done={joined} />}
        {modal === 'rules' && <Rules initial={room?.settings.mode ?? mode} />}
        {modal === 'settings' && <SettingsPanel done={dismiss} phoneLayout={phoneLayout} />}
        {modal === 'roomSettings' && room && <RoomForm done={dismiss} room={room} />}
      </Modal>}

      <div className="toast-stack">
        <AnimatePresence>
          {unavailable && !visibleModal && <motion.div className="toast toast--offline" role="status"
            initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}>
            <Offline />
          </motion.div>}
          {message && <motion.div className="toast" role="status" key={messageId}
            initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}>
            <Wifi size={17} /> {message}
          </motion.div>}
        </AnimatePresence>
      </div>
    </div>
  </MotionConfig>
}

function Offline() {
  return <div className="offline-info">
    <WifiOff size={20} aria-hidden="true" />
    <div><strong>Игровой сервер недоступен</strong><span>Пробуем подключиться автоматически.</span></div>
    <button className="button secondary" type="button" onClick={retryConnection}>Повторить</button>
  </div>
}
