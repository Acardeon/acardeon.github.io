import { railClips, shotImpact, type RailClip } from '../game/yard/railCues.js'
import type { CueKind, GameCue } from '../../../shared/game.js'
import { useLive } from '../stores/live.js'
import { useSettings } from '../stores/settings.js'

const quizNotes = {
  keypad:[810], submit:[480,720], tick:[1150], clash:[1387,2217,1319], battle:[164,246,330],
  hit:[142,86], arrow:[1330,920,540], tower:[119,78,59], build:[115,172,345,518],
  occupy:[293,440,587], correct:[587,740,880], miss:[277,196], fanfare:[392,523,659,784,659,784,1046],
}
type AudioCue = keyof typeof quizNotes | CueKind | 'clink' | 'cup' | 'message' | 'join' | 'win' | 'lose'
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
    if (useSettings.getState().yard) {
      preloadTap(context)
      if (useLive.getState().room?.location === 'train') preloadTrain()
    }
  } catch {
    // Браузер может заблокировать звук до взаимодействия с сайтом.
  }
}

const paper = new Map<string, AudioBuffer>()
let loadingTap = false
function preloadTap(ctx: AudioContext) {
  const path = import.meta.env.BASE_URL + 'yard/play.mp3'
  if (loadingTap || paper.has(path)) return
  loadingTap = true
  void fetch(path).then(r => r.arrayBuffer()).then(buf => ctx.decodeAudioData(buf))
    .then(clip => paper.set(path, clip)).catch(() => {}).finally(() => { loadingTap = false })
}

const trainClips = new Map<RailClip, AudioBuffer>()
const loading = new Set<RailClip>()
export function preloadTrain() {
  const ctx = context
  if (!ctx || !useSettings.getState().sound) return
  for (const clip of railClips) {
    if (trainClips.has(clip) || loading.has(clip)) continue
    loading.add(clip)
    void fetch(import.meta.env.BASE_URL + 'yard/' + clip + '.mp3')
      .then(r => r.arrayBuffer()).then(raw => ctx.decodeAudioData(raw))
      .then(buffer => trainClips.set(clip, buffer))
      .catch(() => {}).finally(() => loading.delete(clip))
  }
}

export function trainSound(clip: RailClip, level: number, rate: number) {
  const ctx = context
  const prefs = useSettings.getState()
  if (!ctx || ctx.state !== 'running' || document.hidden || !useLive.getState().room?.settings.sound ||
      !prefs.sound || !prefs.volume || !prefs.effects || !prefs.animated) return
  if (clip === 'shot-down' && !trainClips.has(clip)) trainClips.set(clip, shotImpact(ctx))
  const buffer = trainClips.get(clip)
  if (!buffer) return preloadTrain()
  const source = ctx.createBufferSource(), gain = ctx.createGain()
  source.buffer = buffer
  source.playbackRate.value = rate
  gain.gain.value = level * prefs.volume * prefs.effects / 10000
  source.connect(gain).connect(ctx.destination)
  source.start()
}

export function tableImpact(cue: GameCue) {
  const { room, playerId } = useLive.getState()
  if (!room?.settings.sound || !room.game || document.hidden) return
  const prefs = useSettings.getState()
  if (!prefs.yard || prefs.oled) return sound(cue.kind)
  const seats = room.game.players
  const index = seats.findIndex(s => s.id === cue.playerId) - seats.findIndex(s => s.id === playerId)
  yardEffect(cue.kind === 'discard' || cue.kind === 'take', -Math.sin(index * 2 * Math.PI / seats.length))
}

export function yardEffect(sweep: boolean, pan: number, loudness=1) {
  const {volume,effects,sound:enabled}=useSettings.getState()
  const ctx=context
  if(!enabled||ctx?.state!=='running'||!volume||!effects)return
  const path=import.meta.env.BASE_URL+'yard/'+(sweep?'sweep':'play')+'.mp3'
  const play=(clip:AudioBuffer)=>{
    const source=ctx.createBufferSource(), gain=ctx.createGain(), stereo=ctx.createStereoPanner()
    source.buffer=clip
    stereo.pan.value=Math.min(1,Math.max(-1,pan))
    gain.gain.value=volume*effects/10000*(sweep?1.05:.6)*loudness
    source.connect(gain).connect(stereo).connect(ctx.destination)
    // Skip the quiet lead-in of the recorded tap.
    source.start(0, sweep ? 0 : .016)
  }
  const cached=paper.get(path)
  if(cached)play(cached)
  else if (!sweep) {
    // Never replay a late tap when a slow download finally finishes.
    preloadTap(ctx)
    sound('attack')
  } else void fetch(path).then(r=>r.arrayBuffer()).then(buf=>ctx.decodeAudioData(buf)).then(clip=>{
    paper.set(path,clip)
    play(clip)
  }).catch(()=>{})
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
  if (cue === 'clink') {
    // Short, bright contact followed by two slightly different glass resonances.
    const impact = context.createBufferSource(), edge = context.createBiquadFilter(), tap = context.createGain()
    impact.buffer = noise
    edge.type = 'highpass'
    edge.frequency.value = 3900
    tap.gain.setValueAtTime(.17 * volume, start)
    tap.gain.exponentialRampToValueAtTime(.00001, start + .018)
    impact.connect(edge).connect(tap).connect(context.destination)
    impact.start(start)
    impact.stop(start + .019)
    for (const [frequency, delay, decay, level] of [
      [2180,0,.56,.105], [3480,.002,.32,.067], [2250,.022,.47,.093], [5190,.023,.18,.04],
    ]) {
      const glass = context.createOscillator(), gain = context.createGain()
      glass.frequency.value = frequency
      const at = start + delay
      gain.gain.setValueAtTime(level * volume, at)
      gain.gain.exponentialRampToValueAtTime(.00001, at + decay)
      glass.connect(gain).connect(context.destination)
      glass.start(at)
      glass.stop(at + decay)
    }
    return
  }
  if (cue === 'cup') {
    // A broad impact through the wood followed by the holder and spoon rattling.
    for (const [hz, delay, decay, level, q] of [
      [185, 0, .106, 1.8, 2], [690, 0, .044, .75, 1.5],
      [2740, .003, .095, .48, 16], [3720, .032, .077, .38, 21], [2660, .079, .039, .27, 16],
    ]) {
      const source = context.createBufferSource()
      const filter = context.createBiquadFilter()
      const gain = context.createGain()
      source.buffer = noise
      filter.type = 'bandpass'
      filter.frequency.value = hz
      filter.Q.value = q
      const at = start + delay
      gain.gain.setValueAtTime(level * volume, at)
      gain.gain.exponentialRampToValueAtTime(.0001, at + decay)
      source.connect(filter).connect(gain).connect(context.destination)
      source.start(at)
      source.stop(at + decay)
    }
    return
  }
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
