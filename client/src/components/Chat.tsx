import { useEffect, useRef, useState } from 'react'
import { ChevronDown, ChevronUp, MessageCircle, Send } from 'lucide-react'
import type { ChatMessage } from '../../../shared/game.js'
import { request } from '../services/realtime.js'

const time = new Intl.DateTimeFormat('ru', { hour: '2-digit', minute: '2-digit' })

export function Chat({ messages, closedInitially = false, floating = false }: { messages: ChatMessage[]; closedInitially?: boolean; floating?: boolean }) {
  const [open, setOpen] = useState(!closedInitially)
  const [entry, setEntry] = useState('')
  const [sending, setSending] = useState(false)
  const [lastRead, setLastRead] = useState<string | undefined>(() => messages.at(-1)?.id)
  const scroll = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!open) return
    setLastRead(messages.at(-1)?.id)
    if (scroll.current) scroll.current.scrollTop = scroll.current.scrollHeight
  }, [messages, open])

  const readIndex = messages.findIndex(item => item.id === lastRead)
  const unread = open ? 0 : messages.slice(readIndex + 1).length

  const body = open && <>
      <div className="chat-log" role="log" aria-label="Переписка" ref={scroll}>
        {messages.length === 0 && <p className="muted">Сообщений пока нет.</p>}
        {messages.map(message => <div key={message.id} className={`chat-line ${message.sender ? '' : 'system-line'}`}>
          <div><time dateTime={new Date(message.time).toISOString()}>{time.format(message.time)}</time>{message.sender && <strong>{message.sender}</strong>}</div>
          <p>{message.text}</p>
        </div>)}
      </div>
      <form className="chat-form" onSubmit={async event => {
        event.preventDefault()
        const text = entry.trim()
        if (!text || sending) return
        setSending(true)
        const result = await request('chat:message', { text })
        if (result.ok) setEntry(current => current === entry ? '' : current)
        setSending(false)
      }}>
        <input value={entry} onChange={event => setEntry(event.target.value)} maxLength={320}
          aria-label="Сообщение" placeholder="Написать сообщение" />
        <button type="submit" className="icon-button" disabled={!entry.trim() || sending} aria-label="Отправить сообщение"><Send size={17} /></button>
      </form>
    </>

  return <aside className={`chat panel ${open ? 'chat--open' : ''}`}>
    <button className="chat-toggle" aria-label="Чат комнаты" type="button" onClick={() => setOpen(!open)} aria-expanded={open}>
      <MessageCircle size={19} /><strong>Чат комнаты</strong>
      {unread > 0 && <span className="unread" aria-label={`Непрочитанных сообщений: ${unread}`}>{unread}</span>}
      {open ? <ChevronUp size={17} /> : <ChevronDown size={17} />}
    </button>
    {floating && open ? <div className="phone-chat-panel panel">{body}</div> : body}
  </aside>
}
