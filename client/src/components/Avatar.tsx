import { api, split, ngrok } from '../services/backend.js'
import { useLive } from '../stores/live.js'
import { useEffect, useState } from 'react'
import { Crown, Diamond, Flame, Moon, Mountain, Star, Sun, Zap } from 'lucide-react'
import type { AvatarIcon, Avatar as AvatarName } from '../../../shared/game.js'

const icons = { crown: Crown, diamond: Diamond, flame: Flame, moon: Moon, mountain: Mountain, star: Star, sun: Sun, bolt: Zap }

export const AVATAR_LABEL: Record<AvatarIcon, string> = {
  crown: 'Корона', diamond: 'Ромб', flame: 'Пламя', moon: 'Луна',
  mountain: 'Гора', star: 'Звезда', sun: 'Солнце', bolt: 'Молния',
}

export function Avatar({ name, className = '' }: { name: AvatarName; className?: string }) {
  const player = useLive(state => state.playerId)
  const [remote, setRemote] = useState<{ name: string; url: string }>()
  const fetchImage = split || ngrok
  useEffect(() => {
    if (!player || !fetchImage || !name.startsWith('photo-')) return
    setFailed('')
    let cancelled = false
    let url: string | undefined
    void portrait(name).then(blob => {
      if (cancelled) return
      url = URL.createObjectURL(blob)
      setRemote({ name, url })
    }).catch(() => { if (!cancelled) setFailed(name) })
    return () => {
      cancelled = true
      if (url) URL.revokeObjectURL(url)
    }
  }, [name, player, fetchImage])
  const src = fetchImage ? (remote?.name === name ? remote.url : undefined) : '/api/avatar/' + name
  const [failed, setFailed] = useState('')
  if (name.startsWith('photo-') && name !== failed && src) return <span className={`avatar avatar--photo ${className}`} aria-hidden="true">
    <img alt="" src={src} onError={() => setFailed(name)} draggable={false} />
  </span>
  const Icon = icons[name as AvatarIcon] ?? Crown
  return <span className={`avatar avatar--${name} ${className}`} aria-hidden="true"><Icon size={17} strokeWidth={1.65} /></span>
}

// Coalesce simultaneous renders of the same portrait. Later requests use the
// browser's authenticated, private HTTP cache. Built-in icons need no request.
const pending = new Map<string, Promise<Blob>>()
function portrait(name: string) {
  const prior = pending.get(name)
  if (prior) return prior
  const request = api('/api/avatar/' + name).then(response => {
    if (!response.ok || response.headers.get('content-type') !== 'image/png') throw Error('Фото недоступно.')
    return response.blob()
  }).finally(() => pending.delete(name))
  pending.set(name, request)
  return request
}
