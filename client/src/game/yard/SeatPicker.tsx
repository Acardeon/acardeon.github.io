import { useEffect, useRef, useState } from 'react'
import { Armchair, ArrowLeftRight, Bot, Check, Plus } from 'lucide-react'
import { assignModels, yardChairs, yardSlots, type RoomMember, type SeatSwap } from '../../../../shared/game.js'
import { Modal } from '../../components/Modal.js'
import { request } from '../../services/realtime.js'
import { useLive } from '../../stores/live.js'
import { SeatArea } from './SeatArea.js'

function Deadline({ expiresAt }: { expiresAt: number }) {
  const offset = useLive((s) => s.clockOffset)
  const [now, setNow] = useState(Date.now)
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 500)
    return () => clearInterval(timer)
  }, [])
  return <span className="swap-clock">{Math.max(0, Math.ceil((expiresAt - now - offset) / 1000))} с</span>
}

type Props = { train: boolean; players: RoomMember[]; self: string; host: boolean; swap?: SeatSwap | null }

export function SeatPicker({ train, players, self, host, swap }: Props) {
  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [status, setStatus] = useState('')
  const previous = useRef(swap)
  const [closing, setClosing] = useState(false)
  const report = useLive((s) => s.report)
  const me = players.find((p) => p.id === self)
  const places = yardChairs(players)
  const slots = yardSlots(players, train)
  const numberOf = (chair: number) => slots.indexOf(chair) + 1
  const models = assignModels(players)
  const incoming = swap?.targetId === self
  const other = players.find((p) => p.id === (incoming ? swap?.senderId : swap?.targetId))
  const guidance = [
    players.some((p) => p !== me && !p.bot) && 'Нажмите на игрока, чтобы предложить обмен.',
    players.some((p) => p.bot) && 'С ботом можно поменяться сразу.',
    players.length < slots.length && 'Нажмите на свободное место, чтобы пересесть.',
    me?.chair === undefined && players.length === 1 && 'Нажмите на свой портрет, чтобы закрепить место.',
  ]
    .filter(Boolean)
    .join(' ')
  useEffect(() => {
    if (!incoming) return
    setError('')
    setClosing(false)
    setOpen(true)
  }, [incoming, swap?.id])
  useEffect(() => {
    if (!closing) return
    const id = window.setTimeout(() => {
      setOpen(false)
      setClosing(false)
    }, 520)
    return () => clearTimeout(id)
  }, [closing])
  useEffect(() => {
    const before = previous.current
    previous.current = swap
    if (!before || swap) return
    const exchanged =
      players[places.indexOf(before.from)]?.id === before.targetId &&
      players[places.indexOf(before.to)]?.id === before.senderId
    const message = exchanged
      ? 'Вы поменялись местами.'
      : before.expiresAt <= Date.now() + useLive.getState().clockOffset
        ? 'Время на обмен истекло.'
        : 'Обмен отменён.'
    if (open) setStatus(message)
    else report(message)
  }, [swap, players, places, open, report])

  async function choose(chair: number) {
    if (!me || busy || swap || closing) return
    const person = players[places.indexOf(chair)]
    const invite = person && person !== me && !person.bot
    if (me.chair === chair || (invite && !person.online)) return
    setBusy(true)
    setError('')
    setStatus('')
    const reply = invite
      ? await request(
          'player:seatRequest',
          { targetId: person.id, from: places[players.indexOf(me)], to: chair },
          false
        )
      : await request('player:seat', { chair, swapBotId: person?.bot ? person.id : undefined }, false)
    setBusy(false)
    if (!reply.ok) setError(reply.message)
    else if (!invite) setClosing(true)
  }
  async function replyToSwap(accept: boolean) {
    if (!swap || busy) return
    setBusy(true)
    setError('')
    const reply = await request('player:seatReply', { requestId: swap.id, accept }, false)
    setBusy(false)
    if (!reply.ok) setError(reply.message)
  }
  function show(visible: boolean) {
    setOpen(visible)
    setClosing(false)
    setError('')
    setStatus('')
  }
  return (
    <>
      <button
        type="button"
        className={'seat-picker' + (swap ? ' has-request' : '')}
        aria-haspopup="dialog"
        onClick={() => show(true)}
      >
        {swap ? <ArrowLeftRight size={17} /> : <Armchair size={17} />}
        {swap
          ? incoming
            ? 'Запрос на обмен'
            : 'Ждём ответа'
          : !me
            ? 'Рассадка'
            : me.chair === undefined
              ? 'Выбрать место'
              : 'Место №' + numberOf(me.chair)}
      </button>
      {open && (
        <Modal title={swap ? 'Обмен местами' : me ? 'Выбрать место' : 'Рассадка'} onClose={() => show(false)}>
          <div className="chair-picker">
            {swap && other ? (
              <div className="swap-offer">
                <p>
                  <strong>{other.name}</strong>
                  {incoming
                    ? ' предлагает поменяться местами. Вы займёте место №' +
                      numberOf(swap.from) +
                      ' вместо №' +
                      numberOf(swap.to) +
                      '.'
                    : ' получит ваше место №' +
                      numberOf(swap.from) +
                      ', а вы займёте №' +
                      numberOf(swap.to) +
                      '. Ждём ответа.'}
                </p>
                <div>
                  {incoming && (
                    <button className="button primary" disabled={busy} onClick={() => void replyToSwap(true)}>
                      Принять
                    </button>
                  )}
                  <button className="button ghost" disabled={busy} onClick={() => void replyToSwap(false)}>
                    {incoming ? 'Отклонить' : 'Отменить запрос'}
                  </button>
                  <Deadline expiresAt={swap.expiresAt} />
                </div>
              </div>
            ) : (
              <div className="chair-guide">
                <p>{me ? guidance : 'Вы наблюдаете за столом.'}</p>
                {host && <p>Как хост вы можете перетащить любого участника без запроса.</p>}
              </div>
            )}
            <SeatArea plan train={train} players={players} host={host} busy={busy || closing || !!swap} report={setError}>
              <div className="chair-table" aria-hidden="true">
                <span>
                  6<span>♥</span>
                </span>
                <span>
                  6<span>♠</span>
                </span>
              </div>
              {slots.map((chair, i) => {
                const index = places.indexOf(chair)
                const person = players[index]
                const mine = person?.id === self
                const bot = person?.bot
                const available = !!me && (!person || bot || (mine ? me.chair === undefined : person.online))
                const number = i + 1
                const label = !person
                  ? me
                    ? 'Занять место ' + number
                    : 'Свободное место ' + number
                  : mine
                    ? available
                      ? 'Закрепить место ' + number
                      : 'Ваше место ' + number
                    : bot && me
                      ? 'Поменяться с ботом ' + person.name + ' · место ' + number
                      : me && person.online
                        ? 'Предложить обмен · ' + person.name + ' · место ' + number
                        : 'Место ' + number + ' · ' + person.name
                return (
                  <button
                    type="button"
                    key={person?.id ?? 'free-' + chair}
                    aria-label={label}
                    title={label}
                    className={'chair-slot' + (!person ? ' chair-free' : '')}
                    data-place={number}
                    data-chair={chair}
                    data-person={person?.id}
                    data-swap={swap && (swap.from === chair || swap.to === chair) ? true : undefined}
                    aria-pressed={mine}
                    disabled={(!available && !host) || busy || closing || !!swap}
                    onClick={() => void choose(chair)}
                  >
                    <span className="chair-number">{number}</span>
                    <span className="chair-face">
                      {person ? (
                        <img
                          draggable={false}
                          src={import.meta.env.BASE_URL + 'yard/' + models[index] + '.webp'}
                          alt=""
                        />
                      ) : (
                        <Plus size={19} />
                      )}
                      {mine ? <Check size={14} /> : bot && <Bot size={14} />}
                    </span>
                    <span className="chair-name">{mine ? 'Вы' : (person?.name ?? (me ? 'Сесть' : 'Пусто'))}</span>
                    {person && !mine && available && <ArrowLeftRight className="chair-swap" size={13} />}
                  </button>
                )
              })}
            </SeatArea>
            {error && <p role="alert">{error}</p>}
            <p className="chair-foot" role="status">
              {status ||
                (me?.chair !== undefined
                  ? 'Ваше место №' + numberOf(me.chair)
                  : players.every((p) => p.chair === undefined)
                    ? 'Автоматическая рассадка'
                    : 'Вид сверху')}
              <span>По часовой стрелке</span>
            </p>
          </div>
        </Modal>
      )}
    </>
  )
}
