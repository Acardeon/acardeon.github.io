import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import type { Profile } from '../../../shared/game.js'

export type BackDesign = 'classic' | 'burgundy' | 'midnight'
export type TableDesign = 'pine' | 'slate' | 'wine'
export type SortMode = 'free' | 'suit' | 'rank'

export type YardLocation = 'summer' | 'winter'
export interface Preferences {
  location: YardLocation
  yard: boolean
  yardControls: 'classic' | 'free'
  cameraSensitivity: number
  horizon: boolean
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
    location: 'summer', yard: false, yardControls: 'classic', cameraSensitivity: 100, horizon: true, yardHints: true, ambience: 42,
    sound: true, volume: 65, effects: 55, animated: true, animationSpeed: .75,
    oled: false, russianRanks: false, hints: true, mobileTextHints: false, sort: 'suit', back: 'classic', table: 'pine', scale: 120, showPing: false,
    patch: change => set(change),
  }),
  {
    name: 'durak.preferences.v1',
    version: 3,
    migrate: (raw, version) => {
      const old = raw as SettingsStore
      return { ...old, sort: old.sort === 'free' ? 'suit' : old.sort,
        scale: version < 2 && old.scale === 100 ? 120 : old.scale,
        animationSpeed: version < 2 && old.animationSpeed === 1 ? .75 : old.animationSpeed }
    },
  },
))
