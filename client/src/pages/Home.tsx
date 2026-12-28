import { SwitchView, YardCanvas, LocationTitle, CurrentLocation } from '../game/yard/Yard.js'
import { useSettings } from '../stores/settings.js'
import { ArrowUpRight, Globe2, Layers3, LockKeyhole, Plus, Send, UsersRound } from 'lucide-react'
import { beginLogin, split } from '../services/backend.js'
import { useLive } from '../stores/live.js'
import { ModePicker } from '../components/RoomForms.js'
import { Jester } from '../components/Jester.js'
import { colors, Garrison } from '../game/Quiztador/Pieces.js'
import { Atlas } from '../game/Frontier.js'
import { CheckersArt } from '../game/ClubBoard.js'
import { Chip } from '../game/Chips.js'
import type { GameMode, Card } from '../../../shared/game.js'
import { CardFace, SuitMark } from '../game/CardFace.js'

const heroCards: Card[] = [
  { id: 'clubs-12', rank: 12, suit: 'clubs' },
  { id: 'spades-14', rank: 14, suit: 'spades' },
  { id: 'hearts-13', rank: 13, suit: 'hearts' },
]

const durakCards: Card[] = [
  { id: 'clubs-6', rank: 6, suit: 'clubs' },
  { id: 'spades-11', rank: 11, suit: 'spades' },
  { id: 'hearts-14', rank: 14, suit: 'hearts' },
]

export function Home({ create, join, ready, login, mode, setMode }: {
  mode: GameMode; setMode: (mode: GameMode) => void
  create: () => void; join: () => void; ready: boolean
  login?: { href: string; note?: string; redirect: boolean }
}) {
  const yard=useSettings(s=>s.yard) && mode==='durak'
  const quiz = mode === 'frontier'
  const poker = mode === 'holdem'
  const checkers=mode==='checkers', blackjack=mode==='blackjack'
  return <main className="home-main">
    <section className="home-hero" aria-labelledby="home-title">
      <div className="hero-copy">
        <ModePicker mode={mode} change={setMode} />
        <h1 id="home-title"><span>{checkers?<>Русские<br/><em>шашки</em></>:blackjack?<em>Блэкджек</em>:quiz ? <em>Квизарион</em> : <>{poker ? 'Техасский' : 'Подкидной'}<br /><em>{poker ? 'холдем' : 'дурак'}</em></>}</span></h1>
        <div className="hero-text">{[
          'Войдите через Telegram, чтобы создать комнату или присоединиться к друзьям по коду.',
          'Отвечайте на вопросы, выбирайте земли и штурмуйте крепости. Сыграйте втроём с друзьями или добавьте ботов.',
          'Безлимитный турнир на игровые фишки. Соберите друзей или сыграйте против ботов с разными характерами.',
          'Играйте в подкидного или переводного с подкидным. Выберите, кто подкидывает, и попробуйте режим «Шулеры» с друзьями или ботами.',
          'Играйте вдвоём или с ботом. Проводите серии взятий и превращайте шашки в дамки на дальней горизонтали.',
          'Сыграйте пять раздач против дилера. Делите пары, удваивайте ставки и собирайте 21 в одиночку или с друзьями.',
        ].map((text,index)=><p key={index} className="hero-description" aria-hidden={index!==(login?0:checkers?4:blackjack?5:quiz?1:poker?2:3)}>{text}</p>)}</div>
        {mode==='durak'&&<SwitchView/>}
        {yard&&<CurrentLocation/>}
        <div className="home-actions">
          {login ? <a className="button primary" href={login.href} onClick={event => {
            if (login.redirect || !split) return
            event.preventDefault()
            void beginLogin(login.href).catch(() => useLive.getState().report('Разрешите хранилище сайта для входа через Telegram.'))
          }}>
            {login.redirect ? <ArrowUpRight size={19} /> : <Send size={18} />}
            {login.redirect ? 'Открыть игровой адрес' : 'Войти через Telegram'}
          </a> : <>
            <button className="button primary" type="button" onClick={create} disabled={!ready}><Plus size={20} /> Создать комнату</button>
            <button className="button secondary" type="button" onClick={join} disabled={!ready}><Globe2 size={18} /> Присоединиться</button>
          </>}
        </div>
        {login?.note && <p className="form-error login-note" role="alert">{login.note}</p>}
        <div className="hero-facts" aria-label="Параметры игры">
          <span><UsersRound size={16} /> {checkers?'2 игрока':blackjack?'1–6 игроков':quiz ? '3 игрока' : '2–6 игроков'}</span>
          <span><Layers3 size={16} /> {checkers?'Поле 8 × 8':blackjack?'Блэкджек 3:2':quiz ? '15 областей' : poker ? 'Блайнды 10/20' : '36 или 52 карты'}</span>
          <span><LockKeyhole size={15} /> {login ? "Вход через Telegram" : mode === 'durak' ? "Вход по коду" : "Закрытая комната"}</span>
        </div>
      </div>
      {yard ? <div className="yard-preview yard-home"><YardCanvas/><LocationTitle/></div> : checkers?<CheckersArt/>:quiz ? <div className="hero-art atlas-hero" aria-hidden="true">
        <Atlas />
        <svg className="atlas-guard" viewBox="0 0 560 480">
          {[[0,108,257,-5.25],[2,452,257,5.25],[1,280,365,7.4]].map(([seat,x,y,scale]) =>
            <g key={seat} color={colors[seat]} transform={'translate('+x+' '+y+') scale('+scale+' '+Math.abs(scale)+')'}>
              <ellipse cy="10" rx="16" ry="2.4" fill="#332314" opacity=".3"/>
              <Garrison />
            </g>
          )}
        </svg>
      </div> : <div className={blackjack?'hero-art bj-art':poker ? 'hero-art' : 'hero-art durak-art'} aria-hidden="true">
        <div className="hero-felt">
          <div className="hero-ornament hero-ornament--top"><SuitMark suit="diamonds" /></div>
          <div className="hero-orbit" />
          <div className="hero-deck">
            {(blackjack?heroCards.slice(1):poker ? heroCards : durakCards).map(card => <div className={`hero-card hero-card--${card.suit}`} key={card.id}><CardFace card={card} /></div>)}
          </div>
          {poker||blackjack ? <div className="hero-chips">
            <Chip value={25} height={4} /><Chip value={100} height={7} /><Chip value={5} height={3} />
          </div> : <Jester />}
          <div className="hero-ornament hero-ornament--bottom">
            <SuitMark suit="spades" /><SuitMark suit="hearts" /><SuitMark suit="clubs" /><SuitMark suit="diamonds" />
          </div>
        </div>
      </div>}
    </section>
  </main>
}
