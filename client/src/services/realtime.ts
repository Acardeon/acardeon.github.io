import { io } from 'socket.io-client'
import type { Socket } from 'socket.io-client'
import type { GestureInput, SeatGesture, TrainState } from '../../../shared/game.js'
import type { HeadPose, SeatPose, ActionMeta, ClientCommands, ClientEvents, Command, Reply, ServerEvents, SessionBootstrap } from '../../../shared/protocol.js'
import type { GameView } from '../../../shared/game.js'
import { useLive } from '../stores/live.js'
import { useSettings } from '../stores/settings.js'
import { sound, tableImpact } from './audio.js'
import { isPlacement } from '../game/landings.js'

import { api, backend, loginProof, remember, site, socketAuth, split, tunnelHeaders } from './backend.js'
import { mergeRoom } from '../../../shared/updates.js'
import type { ChatMessage } from '../../../shared/game.js'

const socket: Socket<ServerEvents, ClientEvents> = io(backend, {
  autoConnect: false, reconnection: true, reconnectionDelay: 1000, reconnectionDelayMax: 12_000,
  timeout: 9000, transports: ['websocket', 'polling'], tryAllTransports: true,
  transportOptions: { polling: { extraHeaders: tunnelHeaders } },
  auth: done => done(socketAuth()),
})
let bootstrap: ReturnType<typeof setTimeout> | undefined
let booting = false
let attempts = 0
let proof = loginProof()

async function loadSession(): Promise<SessionBootstrap> {
  const response = await api('/api/session', {
    method: 'POST', ...(proof && { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(proof) }),
  })
  if (!response.ok || !response.headers.get('content-type')?.includes('application/json')) {
    throw Error('Сервер пока недоступен.')
  }
  const { token, ...session } = await response.json() as SessionBootstrap
  if (!['guest', 'telegram', 'redirect'].includes(session.mode) || (session.mode === 'guest' && !session.playerId)
    || (split && session.playerId && !token)) throw Error('Неверный ответ сервера.')
  if (proof && !session.playerId) useLive.getState().report('Повторите вход через Telegram.')
  proof = undefined
  remember(token)
  return session
}

function applySession(session: SessionBootstrap): void {
  const previous = useLive.getState()
  useLive.setState({ playerId: session.playerId, session })
  if (previous.playerId && previous.playerId !== session.playerId) {
    previous.apply(null)
    socket.disconnect()
  }
  if (!session.playerId) return
  try {
    const current = useSettings.getState()
    if (localStorage.getItem('durak.playerId') !== session.playerId && current.profile.avatar.startsWith('photo-')) {
      current.patch({ profile: { ...current.profile, avatar: 'crown' } })
    }
    localStorage.setItem('durak.playerId', session.playerId)
    const nameKey = 'durak.telegramProfileId'
    if (session.displayName && localStorage.getItem(nameKey) !== session.playerId) {
      const { profile, patch } = useSettings.getState()
      patch({ profile: { ...profile, name: session.displayName } })
      localStorage.setItem(nameKey, session.playerId)
    }
  } catch { /* Настройки профиля необязательны для подключения. */ }
}

function scheduleConnect() {
  clearTimeout(bootstrap)
  const delay = Math.min(30_000, 1500 * 2 ** Math.min(attempts++, 5))
  bootstrap = setTimeout(() => void connect(), delay)
}

async function connect(): Promise<void> {
  if (socket.connected || booting) return
  booting = true
  clearTimeout(bootstrap)
  try {
    const session = await loadSession()
    applySession(session)
    if (session.playerId) socket.connect()
    else useLive.setState({ unavailable: false })
  } catch {
    useLive.setState({ unavailable: true })
    scheduleConnect()
  } finally {
    booting = false
  }
}

export function retryConnection() {
  if (socket.connected || booting) return
  socket.disconnect()
  attempts = 0
  void connect()
}

socket.on('connect', () => {
  attempts = 0
  clearTimeout(bootstrap)
  useLive.setState({ connected: true, everConnected: true, unavailable: false, latency: null })
})
socket.on('disconnect', reason => {
  poses.clear()
  gestures.clear()
  trainState = undefined
  useLive.setState({ connected: false, unavailable: true, latency: null, batch: null })
  if (reason === 'io server disconnect') scheduleConnect()
})
socket.on('connect_error', () => {
  useLive.setState({ connected: false, unavailable: true, latency: null })
  // Engine.IO retries network failures. Namespace refusal needs fresh credentials.
  if (!socket.active) scheduleConnect()
})
socket.on('session:ready', ({ playerId }) => useLive.setState({ playerId }))
socket.on('room:update', state => useLive.getState().apply(state, undefined, true))
socket.on('room:closed', ({ reason }) => {
  useLive.getState().apply(null)
  useLive.getState().report(reason)
})
let syncing = false
socket.on('room:patch', patch => {
  const live = useLive.getState()
  const state = mergeRoom(live.room, patch)
  if (!state) {
    if (!syncing) {
      syncing = true
      void request('room:sync', {}).then(reply => {
        syncing = false
        if (!reply.ok && socket.connected) socket.disconnect().connect()
      })
    }
    return
  }
  const message = state.chat.at(-1)
  if (message && message.id !== live.room?.chat.at(-1)?.id) chatSound(message)
  updateGame({ state, cues: patch.cues })
})
socket.on('game:state', data => updateGame(data, true))
function updateGame({ state, cues }: Parameters<ServerEvents['game:state']>[0], full = false) {
  const previous = useLive.getState().room?.frontier
  useLive.getState().apply(state, cues, full)
  const g = state.frontier
  if (g && !full && (previous?.id !== g.id || previous.version !== g.version)) {
    const seat = g.players.findIndex(p=>p.id === useLive.getState().playerId)
    const enabled = state.settings.sound
    if (g.result) sound(g.result.winners.includes(seat) ? 'fanfare' : seat>=0 ? 'lose' : 'finish',enabled)
    else if (previous?.id===g.id) {
      if(previous.phase==='BASE') sound('build',enabled)
      if(previous.phase==='CLAIM') sound('occupy',enabled)
      if(g.phase==='DUEL'){sound('battle',enabled);sound('clash',enabled)}
      if(g.reveal){
        if(g.effect?.kind==='capture'&&!g.players.some(p=>p.fort===g.target)) sound('occupy',enabled)
        const success=g.choices.length?g.reveal.answers.some(a=>a.seat===seat&&a.label===g.reveal!.correct):g.reveal.closest===seat
        if(g.involved.includes(seat)) sound(success?'correct':'miss',enabled)
      }
    }
    if (!g.result && seat>=0 && !g.reveal && (g.involved.includes(seat)||g.actor===seat)) sound('role',enabled)
  }
  const key = cues.at(-1)?.kind
  if (!key) return
  if (cues.some(cue => cue.kind === 'chips' || cue.kind === 'collect')) sound('chips', state.settings.sound)
  if (cues.some(cue => cue.kind === 'award')) sound('award', state.settings.sound)
  if (cues.some(cue => cue.kind === 'street')) sound('deal', state.settings.sound)
  if (state.poker?.result && key === 'finish') {
    const winner = state.poker.result.players.find(p => p.place === 1)
    sound(!winner ? 'finish' : winner.id === useLive.getState().playerId ? 'win' : 'lose', state.settings.sound)
    return
  }
  if (cues.some(cue => cue.kind === 'deal')) {
    sound('shuffle', state.settings.sound)
    window.setTimeout(() => sound('deal', state.settings.sound), 120)
    return
  }
  const result = state.game?.result
  if (result && key === 'finish') {
    const self = result.players.find(player => player.id === useLive.getState().playerId)
    const cue = self?.status === 'fool' || self?.status === 'technical' ? 'lose' : self?.status === 'out' ? 'win' : 'finish'
    sound(cue, state.settings.sound)
    return
  }
  const audible = cues.find(cue => cue.kind === 'take' || cue.kind === 'discard')
    ?? cues.find(cue => ['attack', 'throw', 'transfer', 'challenge', 'defend', 'taking'].includes(cue.kind))
  if (audible && state.game && isPlacement(audible)) {
    // Animated plays are sounded by the renderer at contact, not on receipt.
    const prefs = useSettings.getState()
    if (!prefs.animated || ((!prefs.yard || prefs.oled) && matchMedia('(prefers-reduced-motion: reduce)').matches)) tableImpact(audible)
  } else if (audible && state.game && (audible.kind === 'take' || audible.kind === 'discard')) tableImpact(audible)
  else if (audible) sound(audible.kind, state.settings.sound)
  if (key === 'role') sound('role', state.settings.sound)
}
socket.on('player:reconnect', () => sound('join', useLive.getState().room?.settings.sound))
socket.on('chat:message', chatSound)
function chatSound(message: ChatMessage) {
  const live = useLive.getState()
  if (message.senderId && message.senderId !== live.playerId) sound('message', live.room?.settings.sound)
  else if (!message.senderId && message.text.includes('присоединился')) sound('join', live.room?.settings.sound)
}
socket.on('error', ({ message }) => useLive.getState().report(message))

let trainState: TrainState | undefined
socket.on('yard:train', event => {
  if (event.gameId === useLive.getState().room?.game?.id) trainState = event
})
export function readTrain() { return trainState }
const gestures = new Map<string, SeatGesture>()
socket.on('yard:gesture', event => {
  if (event.gameId === useLive.getState().room?.game?.id) gestures.set(event.sender, event)
})
export function subscribeGestures(changed: () => void) {
  socket.on('yard:gesture', changed)
  socket.on('yard:train', changed)
  return () => {
    socket.off('yard:gesture', changed)
    socket.off('yard:train', changed)
  }
}
export function readGesture(id: string) { return gestures.get(id) }
export function sendGesture(event: GestureInput) {
  if (socket.connected) socket.emit('yard:gesture', event)
}

const poses = new Map<string, SeatPose>()
let sequence = 0
socket.on('yard:pose', pose => {
  if (pose.gameId !== useLive.getState().room?.game?.id || pose.seq <= (poses.get(pose.sender)?.seq ?? -1)) return
  poses.set(pose.sender, pose)
})
useLive.subscribe((state, last) => {
  if (state.room?.game?.id !== last.room?.game?.id) {
    poses.clear()
    gestures.clear()
    trainState = undefined
  }
  else if (state.room !== last.room) {
    for (const id of poses.keys()) if (!state.room?.members.some(m => m.id === id && m.online)) poses.delete(id)
  }
})
export function readPose(id: string) { return poses.get(id) }
export function sendPose(angles: Omit<HeadPose,'seq'>) {
  if (socket.connected) socket.emit('yard:pose', { ...angles, seq: ++sequence })
}

export function onReaction(handler: ServerEvents['game:reaction']) {
  socket.on('game:reaction', handler)
  return () => { socket.off('game:reaction', handler) }
}

export function startConnection(): void {
  try {
    if (!localStorage.getItem('durak.preferences.v1')) {
      const preferences = useSettings.getState()
      preferences.patch({ profile: preferences.profile })
    }
  } catch { /* Настройки доступны в памяти. */ }
  window.addEventListener('online', retryConnection)
  void connect()
  window.setInterval(() => {
    if (!useSettings.getState().showPing || !socket.connected) return
    const sent = performance.now()
    void request('connection:ping', {}, false).then(reply => {
      if (reply.ok) useLive.setState({ latency: Math.round(performance.now() - sent) })
    })
  }, 5000)
}

export async function logoutTelegram(): Promise<boolean> {
  try {
    const response = await api('/api/auth/telegram/logout', { method: 'POST' })
    if (response.ok) {
      const current = useSettings.getState()
      if (current.profile.avatar.startsWith('photo-')) current.patch({ profile: { ...current.profile, avatar: 'crown' } })
      remember()
      window.location.replace(site)
      return true
    }
  } catch { /* Следующая попытка может пройти после переподключения. */ }
  return false
}

type Placement = 'game:attack' | 'game:throw' | 'game:defend' | 'game:transfer'

// A card stays in flight until the server answers. The normal request timeout
// is not evidence that the server rejected the move. Socket.IO rejects this
// promise on loss of transport, at which point we need the reconnected hand.
async function placeCard(event: Placement, data: ClientCommands[Placement]): Promise<Reply> {
  const { room, playerId } = useLive.getState()
  const initial = room?.game
  const ids = 'cards' in data ? data.cards : [data.card]
  const stale: Reply = { ok: false, code: 'STALE', message: 'Стол изменился. Проверьте карты перед следующим ходом.' }
  if (!initial || initial.id !== data.gameId || !playerId) return stale
  const send = socket.emitWithAck.bind(socket) as (name: Placement, body: ClientCommands[Placement]) => Promise<Reply>
  while (socket.connected) {
    try {
      const reply = await send(event, data)
      // The gateway sends the patch before its acknowledgement. A missing
      // patch (e.g. a revision gap) requires a fresh view, never another play.
      if (reply.ok && reply.version !== undefined) {
        const game = useLive.getState().room?.game
        if (game?.id === data.gameId && game.version < reply.version && !syncing) {
          await request('room:sync', {}, false)
        }
      }
      return reply
    } catch {
      if (socket.connected) break
      const last = useLive.getState().room
      // 'connect' precedes the fresh room snapshot. Never resend from the
      // cached hand, or after a switch of account, round, roles or targets.
      await new Promise<void>(resolve => {
        const stop = useLive.subscribe(state => {
          if (state.playerId === playerId && state.room && (!state.connected || state.room === last)) return
          stop()
          resolve()
        })
      })
      const live = useLive.getState()
      const game = live.room?.game
      if (live.playerId !== playerId || !game || game.id !== data.gameId ||
          !game.players.some(p => p.id === playerId && !p.technical)) return stale
      const owns = (id: string) => game.hand.some(c => c.id === id)
      if (game.version > data.version && ids.every(id => !owns(id))) return { ok: true, version: game.version }
      if (!ids.every(owns) || initial.round !== game.round || initial.phase !== game.phase ||
          initial.attackerId !== game.attackerId || initial.defenderId !== game.defenderId ||
          initial.table.length !== game.table.length || initial.table.some(({ attack, defense }, i) =>
            attack.id !== game.table[i].attack.id || defense?.id !== game.table[i].defense?.id)) return stale
      // Pause/resume increments the version. Retain the original action ID
      // so even a lost acknowledgement cannot cause a second accepted move.
      data = { ...data, version: game.version }
    }
  }
  return { ok: false, code: 'OFFLINE', message: 'Соединение с сервером потеряно.' }
}

export async function request<K extends Command>(event: K, payload: ClientCommands[K], announce = true): Promise<Reply> {
  const placement = event === 'game:attack' || event === 'game:throw' || event === 'game:defend' || event === 'game:transfer'
  const reply = placement ? await placeCard(event, payload as ClientCommands[Placement]) : await new Promise<Reply>(resolve => {
    if (!socket.connected) {
      resolve({ ok: false, code: 'OFFLINE', message: 'Соединение с сервером потеряно.' })
      return
    }
    const pending = socket.timeout(5500)
    const send = pending.emit.bind(pending) as (
      name: K, body: ClientCommands[K], ack: (error: Error | null, answer?: Reply) => void,
    ) => void
    send(event, payload, (error, answer) => resolve(error || !answer
      ? { ok: false, code: 'TIMEOUT', message: 'Сервер долго отвечает. Проверьте состояние комнаты.' } : answer))
  })
  if (!reply.ok && announce) useLive.getState().report(reply.message)
  return reply
}

export function actionMeta(game: Pick<GameView, 'id' | 'version'>): ActionMeta {
  const bytes = crypto.getRandomValues(new Uint8Array(16))
  bytes[6] = (bytes[6] & 15) | 64
  bytes[8] = (bytes[8] & 63) | 128
  const hex = Array.from(bytes, byte => byte.toString(16).padStart(2, '0')).join('')
  const id = [hex.slice(0, 8), hex.slice(8, 12), hex.slice(12, 16), hex.slice(16, 20), hex.slice(20)].join('-')
  return { id, gameId: game.id, version: game.version }
}

export async function copyText(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard) {
      await navigator.clipboard.writeText(text)
      return true
    }
  } catch {
    // Clipboard API может быть недоступен по HTTP в домашней сети.
  }
  const field = document.createElement('textarea')
  const parent = document.querySelector('dialog[open]') ?? document.body
  field.value = text
  field.readOnly = true
  field.className = 'clipboard-bridge'
  parent.append(field)
  const active = document.activeElement
  field.select()
  let copied = false
  try { copied = document.execCommand('copy') } catch { /* Можно скопировать ссылку вручную. */ }
  field.remove()
  if (active instanceof HTMLElement) active.focus()
  return copied
}
