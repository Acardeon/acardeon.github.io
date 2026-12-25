import { useState } from 'react'
import { Armchair, ArrowLeftRight, Bot, Check, Plus } from 'lucide-react'
import { assignModels, yardChairs, YARD_PLACES, type RoomMember } from '../../../../shared/game.js'
import { Modal } from '../../components/Modal.js'
import { request } from '../../services/realtime.js'

export function SeatPicker({ players, self }: { players: RoomMember[]; self: string }) {
  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const me = players.find((p) => p.id === self)
  const places = yardChairs(players)
  const models = assignModels(players)
  const bots = players.some((p) => p.bot)
  async function choose(chair: number, swapBotId?: string) {
    if (busy) return
    setBusy(true)
    setError('')
    const reply = await request('player:seat', { chair, swapBotId }, false)
    setBusy(false)
    if (reply.ok) setOpen(false)
    else setError(reply.message)
  }
  return (
    <>
      <button
        type="button"
        className="seat-picker"
        aria-haspopup="dialog"
        onClick={() => {
          setError('')
          setOpen(true)
        }}
      >
        <Armchair size={17} />
        {!me ? 'Рассадка' : me.chair === undefined ? 'Выбрать место' : 'Место №' + (me.chair + 1)}
      </button>
      {open && (
        <Modal title={me ? 'Выбрать место' : 'Рассадка'} onClose={() => setOpen(false)}>
          <div className="chair-picker">
            <p>
              {!me
                ? 'Вы наблюдаете за столом.'
                : bots
                  ? 'Выберите свободное место или нажмите на бота, чтобы поменяться с ним местами.'
                  : me.chair === undefined
                    ? 'Нажмите на свободное место или закрепите за собой текущее.'
                    : 'Нажмите на свободное место, чтобы пересесть.'}
            </p>
            <div className="chair-plan" role="group" aria-label="Вид на стол сверху" aria-busy={busy}>
              <div className="chair-table" aria-hidden="true">
                <span>
                  6<span>♥</span>
                </span>
                <span>
                  6<span>♠</span>
                </span>
              </div>
              {Array.from({ length: YARD_PLACES }, (_, chair) => {
                const index = places.indexOf(chair)
                const person = players[index]
                const mine = person?.id === self
                const bot = person?.bot
                const available = !!me && (!person || bot || (mine && me.chair === undefined))
                const number = chair + 1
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
                      : 'Место ' + number + ' · ' + person.name
                return (
                  <button
                    type="button"
                    key={chair}
                    aria-label={label}
                    title={label}
                    className={'chair-slot' + (!person ? ' chair-free' : '')}
                    data-place={number}
                    aria-pressed={mine}
                    disabled={!available || busy}
                    onClick={() => void choose(chair, bot ? person.id : undefined)}
                  >
                    <span className="chair-number">{number}</span>
                    <span className="chair-face">
                      {person ? (
                        <img src={import.meta.env.BASE_URL + 'yard/' + models[index] + '.webp'} alt="" />
                      ) : (
                        <Plus size={19} />
                      )}
                      {mine ? <Check size={14} /> : bot && <Bot size={14} />}
                    </span>
                    <span className="chair-name">{mine ? 'Вы' : (person?.name ?? (me ? 'Сесть' : 'Пусто'))}</span>
                    {bot && me && <ArrowLeftRight className="chair-swap" size={13} />}
                  </button>
                )
              })}
            </div>
            {error && <p role="alert">{error}</p>}
            <p className="chair-foot">
              {me?.chair !== undefined
                ? 'Ваше место №' + (me.chair + 1)
                : players.every((p) => p.chair === undefined)
                  ? 'Автоматическая рассадка'
                  : 'Вид сверху'}
              <span>По часовой стрелке</span>
            </p>
          </div>
        </Modal>
      )}
    </>
  )
}
