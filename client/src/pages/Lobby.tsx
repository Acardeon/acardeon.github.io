import { Portraits, YardLobby } from '../game/yard/Yard.js'
import { SeatPicker } from '../game/yard/SeatPicker.js'
import { SeatArea } from '../game/yard/SeatArea.js'
import { useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import {
  ArrowLeft, Bot, Check, Clipboard, Clock3, Crown, Eye, Play, Settings2, ShieldCheck,
  UserPlus, UsersRound, UserX, Layers3,
} from 'lucide-react'
import { TopicPicker } from '../components/RoomForms.js'
import { Modal } from '../components/Modal.js'
import { QUIZ_TURN_OPTIONS, DEFAULT_BOT_DELAY, BOT_LEVELS, DEFAULT_BOT, LEVEL_LABEL, STYLE_LABEL, DURAK_LABEL, MODEL_NAMES, assignModels, cheaters, yardChairs, yardSlots } from '../../../shared/game.js'
import type { BotConfig, ModelId, RoomMember, RoomView } from '../../../shared/game.js'
import { Avatar } from '../components/Avatar.js'
import { Chat } from '../components/Chat.js'
import { site, split } from '../services/backend.js'
import { copyText, request } from '../services/realtime.js'
import { useLive } from '../stores/live.js'

export function Lobby({ room, self, settings, summary }: {
  room: RoomView; self: string; settings: () => void; summary: () => void
}) {
  const report = useLive(state => state.report)
  const publicOrigin = useLive(state => state.session?.publicOrigin)
  const [showCopy, setShowCopy] = useState(false)
  const [editor, edit] = useState<{ id: string; skinOnly: boolean } | null>(null)
  const skinOnly = editor?.skinOnly
  const [botError, setBotError] = useState('')
  const [botName, setBotName] = useState<string>()
  const [botModel, setBotModel] = useState<ModelId>()
  const [config, configure] = useState<BotConfig>(DEFAULT_BOT)
  const quiz = room.settings.mode === 'frontier'
  const poker = room.settings.mode === 'holdem'
  const checkers=room.settings.mode==='checkers', blackjack=room.settings.mode==='blackjack'
  const simple=quiz||blackjack||checkers
  const fullInfo = cheaters(room.members)
  const labels: Partial<Record<BotConfig['style'], string>> = poker || simple ? STYLE_LABEL : DURAK_LABEL
  function currentConfig(member: RoomMember): BotConfig {
    const bot = member.config ?? DEFAULT_BOT
    if (poker || simple) return bot
    return { ...bot, style: bot.style === 'gto' ? 'calc' : bot.style === 'bluff' ? 'risk' : bot.style }
  }
  function openBot(member: RoomMember, skinOnly = false) {
    configure(currentConfig(member))
    setBotName(undefined)
    setBotModel(undefined)
    setBotError('')
    edit({ id: member.id, skinOnly })
  }
  const [busy, setBusy] = useState(false)
  const players = room.members.filter(member => member.seat === 'player')
  const watchers = room.members.filter(member => member.seat === 'spectator')
  const local = room.members.find(member => member.id === self)
  const host = room.hostId === self
  const finished = (room.game ?? room.poker ?? room.frontier ?? room.club)?.phase === 'FINISHED'
  const seating = !finished && (room.settings.mode ?? 'durak') === 'durak'
  const models = seating ? assignModels(players) : []
  const botIndex = host && !finished ? players.findIndex(member => member.bot && member.id === editor?.id) : -1
  const editing = players[botIndex]
  const occupied = models.filter((_, i) => i !== botIndex)
  const validSkin = botModel && !occupied.includes(botModel)
  const train = room.location === 'train'
  const places = seating ? yardChairs(players) : []
  const slots = seating ? yardSlots(players, train) : []
  const vacant = slots.filter(n => !places.includes(n)).slice(0, room.settings.maxPlayers - players.length)
  const shown = seating ? slots.filter(n => places.includes(n) || vacant.includes(n))
    : Array.from({length: room.settings.maxPlayers}, (_, i) => i)
  const hint = train ? 'Для игры в купе нужны четыре готовых игрока. Свободные места можно занять ботами.' : blackjack ? 'Можно играть одному против дилера. Подтвердите готовность.' : quiz ? 'Нужны три готовых игрока. Свободные места можно занять ботами.' : 'Для запуска нужны хотя бы два игрока. Все должны быть готовы.'
  const ready = (train ? players.length === 4 : quiz ? players.length === 3 : players.length >= (blackjack?1:2)) && players.every(member => member.online && member.ready)
  const frontend = useLive(state => state.session?.frontendUrl)
  const base = split ? site : frontend ?? (publicOrigin ? publicOrigin + '/' : site)
  const invite = base + '?room=' + room.code

  return <main className="lobby-main">
    <div className="lobby-title">
      <div>
        <span className="status-chip"><ShieldCheck size={15} /> {room.passwordRequired ? 'Вход с паролем' : 'Вход по коду'}</span>
        <h1>{room.settings.name}</h1>
      </div>
      <button className="button ghost" onClick={() => void request('room:leave', {})}><ArrowLeft size={17} /> Выйти из комнаты</button>
    </div>
    {(room.settings.mode ?? 'durak') === 'durak' && <YardLobby room={room} self={self}/>}
    <div className="lobby-grid">
      <section className="panel lobby-seats">
        <div className="panel-heading">
          <h2><UsersRound size={20} /> Игроки</h2>
          <span className="count-chip">{players.filter(member => member.online).length} / {room.settings.maxPlayers}</span>
          {seating && <SeatPicker train={train} players={players} self={self} host={host} swap={room.seatSwap} />}
        </div>
        <SeatArea players={players} host={host && seating} report={report}>
          <AnimatePresence initial={false} mode="popLayout">
            {shown.map(chair => {
              const playerIndex = seating ? places.indexOf(chair) : chair
              const member = players[playerIndex]
              const number = slots.indexOf(chair) + 1
              if (!member) return <motion.div layout className="lobby-seat empty" key={'empty-' + chair} data-chair={seating ? chair : undefined}>
                <span className="seat-placeholder"><UserPlus size={18} /></span><span>Свободное место{seating && ' №' + number}</span>
              </motion.div>
              const owner = room.hostId === member.id
              return <motion.div layout initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
                data-person={seating ? member.id : undefined} data-chair={seating ? chair : undefined}
                className={`lobby-seat ${member.id === self ? 'lobby-seat--self' : ''}`} key={member.id}>
                <Avatar name={member.avatar} />
                <div className="seat-info">
                  <strong>{member.name}{owner && <Crown size={14} aria-label="Владелец" />}
                    {member.bot && <Bot size={14} aria-label="Игровой бот" />}</strong>
                  <small className={member.ready && member.online ? 'positive' : 'muted'}>
                    {!member.online ? 'Отключён' : member.ready ? 'Готов' : 'Ожидает'}
                    {member.id === self && ' · Вы'}
                    {seating && ' · №' + number}
                    {member.bot && <span className={member.config?.style === 'cheater' ? 'bot-personality cheater-label' : 'bot-personality'}>{LEVEL_LABEL[member.config?.level ?? 'normal']}{!simple && ' · ' + labels[currentConfig(member).style]}</span>}
                  </small>
                </div>
                {host && member.id !== self && !finished && <div className="seat-commands">
                  {member.bot && seating && <button type="button" className="bot-skin" aria-haspopup="dialog"
                    aria-label={`Скин бота ${member.name}`} title={`Сменить скин · ${MODEL_NAMES[models[playerIndex]]}`}
                    onClick={() => openBot(member, true)}>
                    <img width="34" height="30" src={import.meta.env.BASE_URL + 'yard/' + models[playerIndex] + '.webp'} alt="" />
                    Скин
                  </button>}
                  {member.bot && <button className="icon-button" title="Настроить бота" aria-label={`Настроить ${member.name}`}
                    onClick={() => openBot(member)}><Settings2 size={17} /></button>}
                  {!member.bot && <button className="icon-button" title="Передать права" aria-label={`Передать права игроку ${member.name}`}
                    disabled={!member.online} onClick={() => {
                      if (window.confirm(`Передать права игроку «${member.name}»?`)) void request('player:transfer', { playerId: member.id })
                    }}><Crown size={16} /></button>}
                  <button className="icon-button" title={member.bot ? 'Убрать бота' : 'Исключить'}
                    aria-label={member.bot ? `Убрать ${member.name}` : `Исключить игрока ${member.name}`} onClick={() => {
                    if (member.bot || window.confirm(`Исключить игрока «${member.name}»?`)) void request('player:kick', { playerId: member.id })
                  }}><UserX size={16} /></button>
                </div>}
              </motion.div>
            })}
          </AnimatePresence>
        </SeatArea>
        {(room.settings.spectators || watchers.length > 0) && <div className="spectators">
          <Eye size={17} /><span>Зрители{watchers.length ? ' · ' + watchers.map(member => member.name).join(', ') : ' · 0'}</span>
          {host && !finished && watchers.map(member => <button className="icon-button" key={member.id}
            aria-label={`Исключить зрителя ${member.name}`}
            onClick={() => void request('player:kick', { playerId: member.id })}><UserX size={16} /></button>)}
        </div>}
        {fullInfo.length > 0 && <p role="alert" className="bot-description cheater-warning">
          <strong>Читер · {players.filter(p => fullInfo.includes(p.id)).map(p => p.name).join(', ')}</strong>
          {' '}видит карты всех игроков и порядок колоды. Для игры нужно согласие каждого участника.
        </p>}
        <div className="lobby-actions">
          {!finished && local?.seat === 'player' && <button type="button" disabled={busy}
            className={`button ${local.ready ? 'secondary' : 'primary'}`} onClick={async () => {
              setBusy(true)
              await request('player:ready', { ready: !local.ready, acceptCheaters: fullInfo.length ? fullInfo : undefined })
              setBusy(false)
            }}><Check size={18} /> {local.ready ? 'Отменить готовность' : fullInfo.length ? 'Согласен на Читера · Готов' : 'Готов'}</button>}
          {!finished && host && <button className="button primary" disabled={!ready || busy}
            title={ready ? undefined : hint}
            onClick={() => void request('game:start', {})}><Play size={17} /> Начать игру</button>}
          {!finished && host && players.length < room.settings.maxPlayers && <button type="button" className="button secondary"
            onClick={() => void request('room:addBot', {})}><Bot size={18} /> Добавить бота</button>}
          {finished && <button className="button primary" onClick={summary}>Показать итоги</button>}
          {finished && host && <button className="button secondary" onClick={() => void request('room:lobby', {})}>Открыть лобби</button>}
        </div>
        {!finished && host && !ready && <p className="muted lobby-note">{hint}</p>}
      </section>

      <div className="lobby-side">
        <section className="panel invite-panel">
          <h2>Пригласить друзей</h2>
          <p className="muted">{room.passwordRequired
            ? 'Отправьте ссылку или код. Пароль передайте отдельно.'
            : publicOrigin ? 'Отправьте ссылку. После входа через Telegram другу понадобится только код комнаты.'
              : 'Отправьте ссылку или код комнаты.'}</p>
          <code className="room-code">{room.code}</code>
          <button className="button secondary full" onClick={async () => {
            if (await copyText(invite)) report('Ссылка скопирована.')
            else setShowCopy(true)
          }}><Clipboard size={17} /> Скопировать ссылку</button>
          {showCopy && <input value={invite} aria-label="Ссылка-приглашение" readOnly onFocus={event => event.target.select()} />}
        </section>
        <section className="panel lobby-rules">
          <div className="panel-heading">
            <h2>Условия партии</h2>
            {host && !finished && <button className="icon-button" aria-label="Настройки комнаты" onClick={settings}><Settings2 size={18} /></button>}
          </div>
          <div><Layers3 size={16} /> {checkers?'Русские шашки · 8 × 8':blackjack?'Блэкджек · 4 колоды':quiz ? 'Квизарион · 15 областей' : poker ? 'Техасский холдем · 52 карты' : (room.settings.deckSize === 52 ? '52 карты' : '36 карт') + (room.settings.variant === 'transfer' ? ' · Подкидной с переводным' : ' · Подкидной')}</div>
          <div><Bot size={16} /> Ход бота · {((room.settings.botDelay ?? DEFAULT_BOT_DELAY) / 1000).toLocaleString('ru-RU')} с</div>
          <div><Clock3 size={16} /> {quiz && host && !finished ? <label>Время на ответ <select className="quiz-time" disabled={busy} value={room.settings.turnSeconds||15}
            onChange={async e=>{
              const turnSeconds=Number(e.target.value) as typeof room.settings.turnSeconds
              setBusy(true)
              try { await request('room:settings',{settings:{...room.settings,turnSeconds}}) }
              finally { setBusy(false) }
            }}>{QUIZ_TURN_OPTIONS.map(s=><option value={s} key={s}>{s} с</option>)}</select></label> : quiz ? (room.settings.turnSeconds || 15) + ' с на ответ' : room.settings.turnSeconds ? room.settings.turnSeconds + ' с на ход' : 'Без таймера'}</div>
          <div><UsersRound size={16} /> {checkers?'2 игрока · обязательное взятие':blackjack?(room.settings.stack??2000)+' фишек · 5 раздач':quiz ? '3 участника · 6 походов' : poker ? (room.settings.stack ?? 2000) + ' фишек · Блайнды 10/20' : (room.settings.throwers === 'neighbors' ? 'Подкидывают соседи' : 'Подкидывают все') + (room.settings.cheats ? room.settings.cheatPenalty ? ' · Шулеры (+1)' : ' · Шулеры' : '')}</div>
          {quiz && <>
            <TopicPicker selected={room.settings.topics} disabled={busy} change={host && !finished ? async topics => {
              setBusy(true)
              try { await request('room:settings', { settings: { ...room.settings, topics } }) }
              finally { setBusy(false) }
            } : undefined} />
            {host && !finished && <small className="muted">После смены тем игрокам нужно снова нажать «Готов».</small>}
          </>}
        </section>
      </div>
      {room.settings.chat && <div className="lobby-chat"><Chat messages={room.chat} /></div>}
    </div>
    {editing && <Modal title={(skinOnly ? 'Скин бота ' : 'Настроить ') + editing.name} onClose={() => edit(null)}>
      <form className="dialog-form" onSubmit={async event => {
        event.preventDefault()
        if (busy || (skinOnly && !validSkin)) return
        setBusy(true)
        const reply = await request('room:bot', {
          playerId: editing.id, config: skinOnly ? currentConfig(editing) : config,
          name: botName?.trim(), model: botModel,
        }, false)
        setBusy(false)
        if (reply.ok) edit(null)
        else setBotError(reply.message)
      }}>
        {!skinOnly && <label className="field"><span>Имя бота</span>
          <input required minLength={2} maxLength={24}
            value={botName ?? (botModel && botModel !== editing.model && !editing.customBotName ? MODEL_NAMES[botModel] : editing.name)}
            onChange={event => setBotName(event.target.value)} />
        </label>}
        {seating && <div className="field">
          <span>{skinOnly ? 'Выберите персонажа для 3D-стола' : 'Персонаж бота в 3D'}</span>
          <Portraits id={botModel ?? models[botIndex]} select={model => { setBotModel(model); setBotError('') }}
            disabled={busy} occupied={occupied} />
          {skinOnly && <small className="muted">Серые портреты уже заняты.</small>}
        </div>}
        {!skinOnly && <label className="field"><span>Сложность</span><select value={config.level}
          onChange={event => configure({ ...config, level: event.target.value as BotConfig['level'] })}>
          {BOT_LEVELS.map(level => <option value={level} key={level}>{LEVEL_LABEL[level]}</option>)}
        </select></label>}
        {!skinOnly && !simple && <><label className="field"><span>Характер</span><select value={config.style}
          onChange={event => configure({ ...config, style: event.target.value as BotConfig['style'] })}>
          {Object.entries(labels).map(([style, label]) => <option value={style} key={style}>{label}</option>)}
        </select></label>
        <p className="bot-description">{{
          calc: 'Запоминает вышедшие и взятые карты, оценивает шансы защиты и риск подкидывания.',
          optimal: 'Моделирует возможные раздачи и подстраивается под стиль соперников. Чужих карт не видит.',
          cheater: 'Видит чужие руки и порядок колоды. Ходит по обычным правилам. Все игроки должны подтвердить согласие.',
          random: !poker ? 'Один из четырёх честных характеров. Читер никогда не выбирается случайно.' : 'Сервер выберет один из четырёх характеров в начале партии. При реванше выбор повторится.',
          gto: poker ? 'Сбалансированная стратегия с оценкой шансов банка и смешанными действиями. Приближение без GTO-солвера.' : 'Сбалансированно расходует карты и бережёт козыри.',
          bluff: poker ? 'Чаще повышает ставку со слабой рукой, чтобы забрать банк без вскрытия.' : 'Чередует осторожные ходы и неожиданные атаки несколькими картами.',
          timid: poker ? 'Часто сбрасывает карты под давлением, редко повышает.' : 'Осторожно подкидывает и иногда берёт карты, чтобы сохранить козырь.',
          risk: poker ? 'Делает крупные ставки и чаще идёт олл-ин.' : 'Охотно подкидывает козыри и атакует парами.',
        }[config.style]}</p></>}
        {botError && <p role="alert">{botError}</p>}
        <button className="button primary" disabled={busy || (skinOnly && (!validSkin || botModel === models[botIndex]))}>Сохранить</button>
      </form>
    </Modal>}
  </main>
}
