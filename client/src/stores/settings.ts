import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import type { Profile, YardLocation } from '../../../shared/game.js'

export type BackDesign = 'classic' | 'burgundy' | 'midnight'
export type TableDesign = 'pine' | 'slate' | 'wine'
export type SortMode = 'free' | 'suit' | 'rank'

export type { YardLocation } from '../../../shared/game.js'
export interface Preferences {
  location: YardLocation
  yard: boolean
  yardControls: 'classic' | 'free'
  cameraSensitivity: number
  yardHints: boolean
  ambience: number
  profile: Profile
  sound: boolean
  volume: number
  effects: number
  animated: boolean
  animationSpeed: number
  oled: boolean
  russianRanks: boolean
  hints: boolean
  mobileTextHints: boolean
  sort: SortMode
  back: BackDesign
  table: TableDesign
  scale: number
  showPing: boolean
}

interface SettingsStore extends Preferences {
  patch: (change: Partial<Preferences>) => void
}

export const useSettings = create<SettingsStore>()(persist(
  set => ({
    profile: { name: 'Игрок ' + (100 + Math.floor(Math.random() * 900)), avatar: 'crown' },
    location: 'summer', yard: false, yardControls: 'classic', cameraSensitivity: 100, yardHints: true, ambience: 42,
    sound: true, volume: 65, effects: 55, animated: true, animationSpeed: .75,
    oled: false, russianRanks: false, hints: true, mobileTextHints: false, sort: 'rank', back: 'classic', table: 'pine', scale: 120, showPing: false,
    patch: change => set(change),
  }),
  {
    name: 'durak.preferences.v1',
    version: 4,
    migrate: (raw, version) => {
      const old = raw as SettingsStore
      // Earlier defaults were manual (before v3) and suit (v3). Keep a
      // deliberate switch to manual mode and migrate the old defaults once.
      return {
        ...old,
        sort: version >= 3 && old.sort === 'free' ? 'free' : 'rank',
        ...(version < 2 && old.scale === 100 && { scale: 120 }),
        ...(version < 2 && old.animationSpeed === 1 && { animationSpeed: .75 }),
      }
    },
  },
))
