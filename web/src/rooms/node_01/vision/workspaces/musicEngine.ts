export interface TrackItem {
  id: string
  title: string
  artist: string
  durationSec: number
  kind: 'synth-pad' | 'synth-rain' | 'synth-drone' | 'local'
  url?: string
  freqs?: readonly number[]
}

export const BUILTIN_TRACKS: readonly TrackItem[] = [
  {
    id: 'warm-tape',
    title: 'Warm Tape Study (Lo-Fi Ambient)',
    artist: 'softlab · web audio synth',
    durationSec: 240,
    kind: 'synth-pad',
    freqs: [130.81, 196.0, 246.94, 293.66],
  },
  {
    id: 'japandi-rain',
    title: 'Japandi Rain & Pine',
    artist: 'softlab · procedural texture',
    durationSec: 300,
    kind: 'synth-rain',
    freqs: [110.0, 164.81, 220.0],
  },
  {
    id: 'espresso-shift',
    title: 'Espresso Late Shift (92 Hz Bed)',
    artist: 'softlab · warm analog chord',
    durationSec: 210,
    kind: 'synth-drone',
    freqs: [92.5, 138.59, 185.0, 277.18],
  },
]

export interface MusicSnapshot {
  tracks: TrackItem[]
  index: number
  playing: boolean
  repeat: boolean
  muted: boolean
  volume: number
  elapsed: number
}

const listeners = new Set<() => void>()

let state: MusicSnapshot = {
  tracks: [...BUILTIN_TRACKS],
  index: 0,
  playing: false,
  repeat: false,
  muted: false,
  volume: 0.55,
  elapsed: 0,
}

let ctx: AudioContext | null = null
let master: GainNode | null = null
let cleanupSynth: (() => void) | null = null
let audioEl: HTMLAudioElement | null = null
let playbackToken = 0
const localUrls: string[] = []

function emit() {
  state = { ...state }
  listeners.forEach(fn => fn())
}

function stopActivePlayback() {
  playbackToken += 1
  cleanupSynth?.()
  cleanupSynth = null
  if (audioEl) {
    audioEl.pause()
    audioEl = null
  }
}

/** `leadIn`: seconds of silence first, while the needle is on its way to the record. */
function startActivePlayback(leadIn = 0) {
  stopActivePlayback()
  const token = playbackToken
  const track = state.tracks[state.index] ?? state.tracks[0]
  if (!state.playing || !track) return

  if (track.kind === 'local' && track.url) {
    const audio = new Audio(track.url)
    audio.volume = state.muted || leadIn > 0 ? 0 : state.volume
    audio.loop = state.repeat
    audioEl = audio

    const syncDuration = () => {
      if (token !== playbackToken) return
      if (Number.isFinite(audio.duration) && audio.duration > 0) {
        const dur = Math.round(audio.duration)
        state.tracks = state.tracks.map(t => (t.id === track.id ? { ...t, durationSec: dur } : t))
        if (state.elapsed < dur) audio.currentTime = state.elapsed
        emit()
      }
    }
    const onTime = () => {
      if (token !== playbackToken) return
      state.elapsed = audio.currentTime
      emit()
    }
    const onEnded = () => {
      if (token !== playbackToken) return
      if (!state.repeat) {
        state.elapsed = 0
        state.index = (state.index + 1) % state.tracks.length
        emit()
        startActivePlayback()
      }
    }
    const onError = () => {
      if (token !== playbackToken) return
      state.playing = false
      emit()
    }
    audio.addEventListener('loadedmetadata', syncDuration)
    audio.addEventListener('timeupdate', onTime)
    audio.addEventListener('ended', onEnded)
    audio.addEventListener('error', onError)
    if (state.elapsed > 0 && state.elapsed < track.durationSec) {
      audio.currentTime = state.elapsed
    }
    void audio.play().catch(() => {
      if (token !== playbackToken) return
      state.playing = false
      emit()
    })
    // It starts at once, unheard, as browsers let sound start only in the click itself; then from the top.
    const from = state.elapsed
    const landing = leadIn > 0 ? window.setTimeout(() => {
      audio.currentTime = from
      audio.volume = state.muted ? 0 : state.volume
    }, leadIn * 1000) : 0
    cleanupSynth = () => {
      if (landing) window.clearTimeout(landing)
      audio.removeEventListener('loadedmetadata', syncDuration)
      audio.removeEventListener('timeupdate', onTime)
      audio.removeEventListener('ended', onEnded)
      audio.removeEventListener('error', onError)
      audio.pause()
    }
    return
  }

  const AudioCtor = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
  if (!AudioCtor) {
    state.playing = false
    emit()
    return
  }
  ctx = ctx ?? new AudioCtor()
  if (ctx.state === 'suspended') {
    void ctx.resume().catch(() => {
      if (token !== playbackToken) return
      state.playing = false
      emit()
    })
  }

  const masterGain = ctx.createGain()
  masterGain.gain.value = state.muted ? 0 : state.volume * 0.24
  // The silence is apart from the volume, which can change meanwhile.
  let needle: GainNode | null = null
  if (leadIn > 0) {
    needle = ctx.createGain()
    needle.gain.setValueAtTime(0, ctx.currentTime)
    needle.gain.setValueAtTime(0, ctx.currentTime + leadIn)
    needle.gain.linearRampToValueAtTime(1, ctx.currentTime + leadIn + 0.25)
  }
  needle?.connect(ctx.destination)
  masterGain.connect(needle ?? ctx.destination)
  master = masterGain

  const filter = ctx.createBiquadFilter()
  filter.type = 'lowpass'
  filter.frequency.value = track.kind === 'synth-rain' ? 680 : 540
  filter.connect(masterGain)

  const oscs: OscillatorNode[] = []
  ;(track.freqs ?? [130.81, 196.0]).forEach((freq, i) => {
    const osc = ctx!.createOscillator()
    const g = ctx!.createGain()
    osc.type = i % 2 === 0 ? 'sine' : 'triangle'
    osc.frequency.value = freq
    g.gain.value = 0.22 / (i + 1)
    osc.connect(g)
    g.connect(filter)
    osc.start()
    oscs.push(osc)
  })

  let noiseSrc: AudioBufferSourceNode | null = null
  if (track.kind === 'synth-rain') {
    const len = ctx.sampleRate * 2
    const buffer = ctx.createBuffer(1, len, ctx.sampleRate)
    const data = buffer.getChannelData(0)
    let lastOut = 0
    for (let i = 0; i < len; i++) {
      const white = Math.random() * 2 - 1
      data[i] = (lastOut + 0.04 * white) / 1.04
      lastOut = data[i]
    }
    noiseSrc = ctx.createBufferSource()
    noiseSrc.buffer = buffer
    noiseSrc.loop = true
    const noiseGain = ctx.createGain()
    noiseGain.gain.value = 0.28
    noiseSrc.connect(noiseGain)
    noiseGain.connect(filter)
    noiseSrc.start()
  }

  const timer = window.setInterval(() => {
    const current = state.tracks[state.index]
    if (!current) return
    if (state.elapsed + 1 >= current.durationSec) {
      state.elapsed = 0
      if (!state.repeat) {
        state.index = (state.index + 1) % state.tracks.length
        emit()
        startActivePlayback()
        return
      }
    } else {
      state.elapsed += 1
    }
    emit()
  }, 1000)

  cleanupSynth = () => {
    window.clearInterval(timer)
    oscs.forEach(o => {
      try { o.stop() } catch { /* noop */ }
      o.disconnect()
    })
    if (noiseSrc) {
      try { noiseSrc.stop() } catch { /* noop */ }
      noiseSrc.disconnect()
    }
    filter.disconnect()
    masterGain.disconnect()
    needle?.disconnect()
    if (master === masterGain) master = null
  }
}

export const musicEngine = {
  subscribe(fn: () => void) {
    listeners.add(fn)
    return () => listeners.delete(fn)
  },
  getSnapshot(): MusicSnapshot {
    return state
  },
  togglePlay(leadIn = 0) {
    state.playing = !state.playing
    emit()
    if (state.playing) startActivePlayback(leadIn)
    else stopActivePlayback()
  },
  selectTrack(nextIndex: number, autoPlay = true) {
    if (nextIndex < 0 || nextIndex >= state.tracks.length) return
    state.index = nextIndex
    state.elapsed = 0
    if (autoPlay) state.playing = true
    emit()
    if (state.playing) startActivePlayback()
    else stopActivePlayback()
  },
  stepTrack(delta: -1 | 1) {
    const next = (state.index + delta + state.tracks.length) % state.tracks.length
    this.selectTrack(next, state.playing)
  },
  toggleRepeat() {
    state.repeat = !state.repeat
    if (audioEl) audioEl.loop = state.repeat
    emit()
  },
  toggleMute() {
    state.muted = !state.muted
    if (master && ctx) master.gain.setTargetAtTime(state.muted ? 0 : state.volume * 0.24, ctx.currentTime, 0.04)
    if (audioEl) audioEl.volume = state.muted ? 0 : state.volume
    emit()
  },
  setVolume(vol: number) {
    state.muted = false
    state.volume = Math.max(0, Math.min(1, vol))
    if (master && ctx) master.gain.setTargetAtTime(state.volume * 0.24, ctx.currentTime, 0.04)
    if (audioEl) audioEl.volume = state.volume
    emit()
  },
  seek(sec: number) {
    const track = state.tracks[state.index]
    if (!track) return
    state.elapsed = Math.max(0, Math.min(track.durationSec, sec))
    if (audioEl) audioEl.currentTime = state.elapsed
    emit()
  },
  addLocalFiles(files: FileList | null, artistLabel: string) {
    if (!files?.length) return
    const nextTracks: TrackItem[] = []
    for (const file of Array.from(files)) {
      const url = URL.createObjectURL(file)
      localUrls.push(url)
      const id = `local-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`
      nextTracks.push({
        id,
        title: file.name.replace(/\.[^.]+$/, ''),
        artist: artistLabel,
        durationSec: 0,
        kind: 'local',
        url,
      })
      // Probe actual audio duration via metadata without auto-playing.
      const probe = new Audio()
      probe.preload = 'metadata'
      probe.src = url
      probe.addEventListener('loadedmetadata', () => {
        if (Number.isFinite(probe.duration) && probe.duration > 0) {
          const dur = Math.round(probe.duration)
          state.tracks = state.tracks.map(t => (t.id === id ? { ...t, durationSec: dur } : t))
          emit()
        }
        probe.src = ''
      }, { once: true })
      probe.addEventListener('error', () => {
        probe.src = ''
      }, { once: true })
    }
    const firstNewIdx = state.tracks.length
    state.tracks = [...state.tracks, ...nextTracks]
    state.index = firstNewIdx
    state.elapsed = 0
    emit()
    if (state.playing) startActivePlayback()
  },
  stopAndCleanup() {
    stopActivePlayback()
    state.playing = false
    state.elapsed = 0
    if (ctx) {
      void ctx.close().catch(() => {})
      ctx = null
    }
    localUrls.splice(0).forEach(u => URL.revokeObjectURL(u))
    state.tracks = [...BUILTIN_TRACKS]
    state.index = 0
    emit()
  },
}
