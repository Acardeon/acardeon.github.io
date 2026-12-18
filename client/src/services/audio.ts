import type { CueKind } from '../../../shared/game.js'
import { useSettings } from '../stores/settings.js'

type AudioCue = CueKind | 'message' | 'join' | 'win' | 'lose'
let context: AudioContext | undefined
let noise: AudioBuffer | undefined

export function unlockAudio(): void {
  if (!useSettings.getState().sound) return
  try {
    const Constructor = window.AudioContext
      || (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
    if (!Constructor) return
    context ??= new Constructor()
    if (context.state === 'suspended') void context.resume().catch(() => {})
  } catch {
    // Браузер может заблокировать звук до взаимодействия с сайтом.
  }
}

export function sound(cue: AudioCue, roomSound = true): void {
  const settings = useSettings.getState()
  if (!context || context.state !== 'running' || !roomSound || !settings.sound) return
  const volume = settings.volume / 100 * (settings.effects / 100)
  if (!volume) return
  const start = context.currentTime
  const notes: Partial<Record<AudioCue, number[]>> = {
    role: [392], join: [440, 554], message: [587], finish: [330, 440],
    win: [392, 494, 587], lose: [415, 349, 262], taking: [255, 205],
  }
  const pitches = notes[cue]
  if (pitches) {
    pitches.forEach((frequency, index) => {
      const oscillator = context!.createOscillator()
      const gain = context!.createGain()
      const at = start + index * 0.075
      oscillator.type = 'sine'
      oscillator.frequency.value = frequency
      gain.gain.setValueAtTime(0.001, at)
      gain.gain.exponentialRampToValueAtTime(volume * 0.085 + 0.001, at + 0.015)
      gain.gain.exponentialRampToValueAtTime(0.001, at + 0.16)
      oscillator.connect(gain).connect(context!.destination)
      oscillator.start(at)
      oscillator.stop(at + 0.17)
    })
    return
  }

  noise ??= context.createBuffer(1, Math.ceil(context.sampleRate * 0.12), context.sampleRate)
  const values = noise.getChannelData(0)
  if (!values[0]) for (let i = 0; i < values.length; i++) values[i] = Math.random() * 2 - 1
  if (cue === 'chips' || cue === 'award') {
    // Layer short, slightly detuned ceramic resonances over a filtered contact transient.
    for (let i = 0; i < (cue === 'chips' ? 3 : 7); i++) {
      const at = start + i * .041 + Math.random() * .012
      const pitch = .93 + Math.random() * .15
      const level = volume * (.94 ** i)
      for (const frequency of [1060, 2370, 3880]) {
        const osc = context.createOscillator()
        const gain = context.createGain()
        osc.frequency.value = frequency * pitch
        gain.gain.setValueAtTime(level * .066 + .0001, at)
        gain.gain.exponentialRampToValueAtTime(.0001, at + (frequency === 1060 ? .036 : .062))
        osc.connect(gain).connect(context.destination)
        osc.start(at)
        osc.stop(at + .065)
      }
      const source = context.createBufferSource()
      const filter = context.createBiquadFilter()
      const gain = context.createGain()
      source.buffer = noise
      filter.type = 'highpass'
      filter.frequency.value = 2300
      gain.gain.setValueAtTime(level * .09 + .0001, at)
      gain.gain.exponentialRampToValueAtTime(.0001, at + .017)
      source.connect(filter).connect(gain).connect(context.destination)
      source.start(at)
      source.stop(at + .02)
    }
    return
  }
  const count = cue === 'shuffle' || cue === 'deal' ? 3 : 1
  for (let i = 0; i < count; i++) {
    const source = context.createBufferSource()
    const filter = context.createBiquadFilter()
    const gain = context.createGain()
    const at = start + i * 0.052
    source.buffer = noise
    filter.type = 'bandpass'
    filter.frequency.value = cue === 'defend' ? 1550 : 1050
    filter.Q.value = 0.45
    gain.gain.setValueAtTime(volume * 0.18 + 0.001, at)
    gain.gain.exponentialRampToValueAtTime(0.001, at + 0.095)
    source.connect(filter).connect(gain).connect(context.destination)
    source.start(at)
  }
}
