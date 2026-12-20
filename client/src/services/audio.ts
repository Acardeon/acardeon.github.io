import type { CueKind } from '../../../shared/game.js'
import { useSettings } from '../stores/settings.js'

const quizNotes = {
  keypad:[810], submit:[480,720], tick:[1150], clash:[1387,2217,1319], battle:[164,246,330],
  hit:[142,86], arrow:[1330,920,540], tower:[119,78,59], build:[115,172,345,518],
  occupy:[293,440,587], correct:[587,740,880], miss:[277,196], fanfare:[392,523,659,784,659,784,1046],
}
type AudioCue = keyof typeof quizNotes | CueKind | 'message' | 'join' | 'win' | 'lose'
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
    ...quizNotes, role: [392], join: [440, 554], message: [587], finish: [330, 440],
    win: [392, 494, 587], lose: [415, 349, 262], taking: [255, 205],
  }
  const pitches = notes[cue]
  if (pitches) {
    const metal = cue === 'clash' || cue === 'battle'
    const percussion = cue === 'tower' || cue === 'hit' || cue === 'build'
    const length = cue==='fanfare' ? .43 : cue==='tick'||cue==='keypad' ? .054 : metal ? .28 : .16
    const gap = cue==='fanfare' ? .13 : cue==='arrow' ? .033 : .075
    pitches.forEach((frequency, index) => {
      const oscillator = context!.createOscillator()
      const gain = context!.createGain()
      const at = start + index * gap
      oscillator.type = metal || percussion || cue==='fanfare' ? 'triangle' : 'sine'
      oscillator.frequency.setValueAtTime(frequency,at)
      if(percussion||cue==='arrow') oscillator.frequency.exponentialRampToValueAtTime(frequency*.42,at+length)
      gain.gain.setValueAtTime(0.001, at)
      gain.gain.exponentialRampToValueAtTime(volume * 0.085 + 0.001, at + 0.015)
      gain.gain.exponentialRampToValueAtTime(0.001, at + length)
      oscillator.connect(gain).connect(context!.destination)
      oscillator.start(at)
      oscillator.stop(at + length + .01)
    })
    if(!percussion&&!metal&&cue!=='arrow')return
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

// A quiet, local accompaniment. Only schedule one bar ahead and share the
// unlocked context with game sounds, without changing their volume.
export function startTableMusic(): (() => void) | undefined {
  unlockAudio()
  const ctx = context
  if (!ctx) return
  const master = ctx.createGain()
  master.connect(ctx.destination)
  const chords = [
    [50,57,65,69,72], [43,55,62,69,70], [48,55,64,67,71], [45,52,60,67,69],
    [41,53,60,67,69], [43,50,62,65,70], [45,52,61,65,69], [45,52,61,64,67],
  ]
  let bar = 0
  let next = ctx.currentTime
  let timer: number
  let stopped = false
  function play(audio: AudioContext) {
    if (stopped) return
    const chord = chords[bar++ % chords.length]
    next = Math.max(next, audio.currentTime)
    master.gain.setTargetAtTime(useSettings.getState().volume / 100, audio.currentTime, .08)
    const melody = bar % 2 ? [0,2,1,4,3,2] : [0,1,3,2,4,3]
    melody.forEach((index, i) => {
      const t = next + i * .5
      const note = audio.createOscillator()
      const envelope = audio.createGain()
      note.frequency.value = 440 * 2 ** ((chord[index] - 69) / 12)
      envelope.gain.setValueAtTime(0, t)
      envelope.gain.linearRampToValueAtTime(i ? .045 : .075, t + .045)
      envelope.gain.exponentialRampToValueAtTime(.0001, t + 2.4)
      note.connect(envelope).connect(master)
      note.start(t)
      note.stop(t + 2.5)
    })
    next += 3
    timer = window.setTimeout(() => play(audio), (next - audio.currentTime - .15) * 1000)
  }
  play(ctx)
  return () => {
    stopped = true
    window.clearTimeout(timer)
    master.gain.setTargetAtTime(0, ctx.currentTime, .025)
    window.setTimeout(() => master.disconnect(), 160)
  }
}
