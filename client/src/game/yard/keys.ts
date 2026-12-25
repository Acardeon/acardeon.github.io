import { useEffect, useState } from 'react'
import type { Card, CardId, GameView } from '../../../../shared/game.js'

// Chat, profile forms, reaction pickers and dialogs own their keystrokes.
export function yardInputBlocked(gesturesOpen = false) {
  return (
    !!document.querySelector('dialog[open], [role="dialog"], .reaction-panel, .durak-menu') ||
    (!gesturesOpen && !!document.querySelector('.chat--open')) ||
    !!document.activeElement?.matches('input,textarea,select,[contenteditable=true]')
  )
}

interface HandControls {
  enabled: boolean
  waiting: boolean
  game: GameView
  ordered: Card[]
  chosen: CardId[]
  legal: Set<CardId>
  target: CardId | null
  select: (card: Card) => void
  play: (ids: CardId[], cover?: CardId) => Promise<boolean>
  transfer: (card: CardId) => Promise<boolean>
  confirmMove: () => Promise<void>
  report: (message: string) => void
}

export function useHandKeys({
  enabled,
  waiting,
  game,
  ordered,
  chosen,
  legal,
  target,
  select,
  play,
  transfer,
  confirmMove,
  report,
}: HandControls) {
  const [cursor, setCursor] = useState<CardId>()
  const [aim, setAim] = useState<CardId>()
  const current = ordered.find((card) => card.id === cursor) ?? ordered[0]
  const picked = chosen[0]
  // Z/C can pick a target before Space. After a selection only keep attacks
  // that this card can cover. A/D never move the table cursor.
  const targets =
    enabled && game.legal.take
      ? game.table
          .filter((pair) => {
            if (pair.defense) return false
            const options = game.legal.defend[pair.attack.id]
            return game.legal.bluff || (picked ? options?.includes(picked) : !!options?.length)
          })
          .map((pair) => pair.attack.id)
      : []
  const active =
    aim && targets.includes(aim) ? aim : target && targets.includes(target) ? target : picked ? targets[0] : undefined
  useEffect(() => {
    if (!enabled || !game.legal.take) setAim(undefined)
  }, [enabled, game.legal.take, game.round])
  useEffect(() => {
    if (!enabled) return
    function key(e: KeyboardEvent) {
      if (
        e.defaultPrevented ||
        e.ctrlKey ||
        e.altKey ||
        e.metaKey ||
        e.isComposing ||
        yardInputBlocked() ||
        document.querySelector('.yard-gesture-list')
      )
        return
      const code = e.code
      if (!['KeyA', 'KeyD', 'Space', 'KeyE', 'KeyZ', 'KeyC', 'KeyS'].includes(code)) return
      e.preventDefault()
      if (waiting) return
      // A player can still vote after playing the last card in their hand.
      if (code === 'KeyS') {
        if (!e.repeat) void confirmMove()
        return
      }
      if (!current) return
      if (code === 'KeyA' || code === 'KeyD') {
        const index = ordered.indexOf(current)
        setCursor(ordered[(index + (code === 'KeyA' ? -1 : 1) + ordered.length) % ordered.length].id)
        return
      }
      if (code === 'KeyZ' || code === 'KeyC') {
        if (targets.length) {
          const direction = code === 'KeyZ' ? -1 : 1
          const at = active ? targets.indexOf(active) : direction === 1 ? -1 : 0
          setAim(targets[(at + direction + targets.length) % targets.length])
        }
        return
      }
      if (e.repeat) return
      if (code === 'Space') {
        if (
          !chosen.includes(current.id) &&
          !legal.has(current.id) &&
          !game.legal.bluff &&
          !game.legal.attack.includes(current.id)
        ) {
          report('Этой картой сейчас нельзя ходить.')
          return
        }
        if (chosen.includes(current.id)) setAim(undefined)
        select(current)
        return
      }
      if (!picked) {
        report('Сначала выберите карту пробелом.')
        return
      }
      if (active) void play([picked], active)
      else if (chosen.length === 1 && game.legal.transfer?.includes(picked)) void transfer(picked)
      else if (
        (game.legal.attack.length || game.legal.throw.length) &&
        chosen.length <= game.attackLimit - game.table.length &&
        chosen.every((id) => legal.has(id))
      )
        void play(chosen)
      else report('Проверьте выбранные карты и цель на столе.')
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  })
  return { focus: enabled ? current?.id : undefined, active, targets }
}
