import {
  deleteStoredTrack,
  loadStoredTracks,
  saveStoredTrack,
  updateStoredTrack,
} from './musicDb.ts'
import { softlabCore } from '../../../../core/index.ts'
import { audioContext } from '../chime.ts'
import { readAudioTags } from './id3.ts'
import { listenTo, type BeatMeter } from './musicBeat.ts'
import { artistKey, buildPlaybackQueue, tagArtist, tidy, trackMeta, type PlaybackOrder } from './turntablePlaylist.ts'

export interface TrackItem {
  id: string
  fileName: string
  title: string
  /** Empty when it is not known. */
  artist: string
  durationSec: number
  kind: 'local'
  url: string
  size: number
  addedAt: number
}

export interface AddFilesResult {
  added: number
  /** Not MP3 files. */
  skipped: number
  duplicates: number
  /** Added, but the browser would not keep them: they are gone at the next load. */
  unsaved: number
}

export interface MusicSnapshot {
  tracks: TrackItem[]
  index: number
  playing: boolean
  repeat: boolean
  muted: boolean
  volume: number
  elapsed: number
  order: PlaybackOrder
  hydrated: boolean
}

const listeners = new Set<() => void>()

let library: TrackItem[] = []
let state: MusicSnapshot = {
  tracks: [],
  index: -1,
  playing: false,
  repeat: false,
  muted: false,
  volume: 0.55,
  elapsed: 0,
  order: 'grouped',
  hydrated: false,
}

let cleanupAudio: (() => void) | null = null
let audioEl: HTMLAudioElement | null = null
let meter: BeatMeter | null = null
let inLeadIn = false
let playbackToken = 0
let sessionToken = 0
let hydratePromise: Promise<void> | null = null

function emit() {
  state = { ...state }
  listeners.forEach(fn => fn())
}

/** The same file again, even renamed in the list since, or another file of the same song. */
function isSameTrack(a: TrackItem, b: TrackItem): boolean {
  if (a.fileName === b.fileName && a.size === b.size) return true
  const key = artistKey(a.artist)
  return key !== '' && key === artistKey(b.artist) && a.title.toLowerCase() === b.title.toLowerCase()
}

function currentTrack(): TrackItem | null {
  if (state.index < 0 || state.index >= state.tracks.length) return null
  return state.tracks[state.index] ?? null
}

function rebuildQueue(keepTrackId: string | null) {
  state.tracks = buildPlaybackQueue(library, state.order)
  if (state.tracks.length === 0) {
    state.index = -1
    return
  }
  if (keepTrackId) {
    const found = state.tracks.findIndex(t => t.id === keepTrackId)
    if (found >= 0) {
      state.index = found
      return
    }
  }
  state.index = Math.max(0, Math.min(state.index < 0 ? 0 : state.index, state.tracks.length - 1))
}

function stopActivePlayback() {
  playbackToken += 1
  inLeadIn = false
  cleanupAudio?.()
  cleanupAudio = null
  meter?.stop()
  meter = null
  if (audioEl) {
    audioEl.pause()
    audioEl = null
  }
}

function updateDuration(id: string, durationSec: number, persist: boolean) {
  let changed = false
  library = library.map(t => {
    if (t.id !== id || t.durationSec === durationSec) return t
    changed = true
    return { ...t, durationSec }
  })
  if (!changed) return
  state.tracks = state.tracks.map(t => (t.id === id ? { ...t, durationSec } : t))
  emit()
  if (persist) void updateStoredTrack(id, { durationSec })
}

function probeDuration(id: string, url: string, persist: boolean) {
  if (typeof Audio === 'undefined') return
  const probe = new Audio()
  probe.preload = 'metadata'
  probe.src = url
  const finish = () => {
    probe.src = ''
  }
  probe.addEventListener('loadedmetadata', () => {
    if (Number.isFinite(probe.duration) && probe.duration > 0) {
      updateDuration(id, Math.round(probe.duration), persist)
    }
    finish()
  }, { once: true })
  probe.addEventListener('error', finish, { once: true })
}

/** `leadIn`: seconds of silence first, while the needle is on its way to the record. */
function startActivePlayback(leadIn = 0, freshStart = false) {
  stopActivePlayback()
  const token = playbackToken
  const track = currentTrack()
  if (!state.playing || !track || !track.url || typeof Audio === 'undefined') {
    if (state.playing) {
      state.playing = false
      emit()
    }
    return
  }

  if (freshStart) {
    softlabCore.events.emit(
      'room.music.started',
      'room',
      { roomId: 'node_01', trackTitle: track.title },
      { dedupeKey: 'room.music.started:node_01', dedupeWindowMs: 60_000 },
    )
  }

  const audio = new Audio(track.url)
  inLeadIn = leadIn > 0
  audio.volume = state.muted || inLeadIn ? 0 : state.volume
  audio.loop = state.repeat
  audioEl = audio

  const syncDuration = () => {
    if (token !== playbackToken) return
    if (Number.isFinite(audio.duration) && audio.duration > 0) {
      const dur = Math.round(audio.duration)
      updateDuration(track.id, dur, true)
      if (state.elapsed < dur) audio.currentTime = state.elapsed
    }
  }
  const onTime = () => {
    if (token !== playbackToken) return
    state.elapsed = audio.currentTime
    emit()
  }
  const onEnded = () => {
    if (token !== playbackToken) return
    if (state.repeat || state.tracks.length === 0) return
    state.elapsed = 0
    state.index = (state.index + 1) % state.tracks.length
    emit()
    startActivePlayback(0)
  }
  // Its sound can be listened in on once it flows.
  const onPlaying = () => {
    if (token !== playbackToken) return
    try {
      meter ??= listenTo(audio, audioContext())
    } catch {
      meter = null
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
  audio.addEventListener('playing', onPlaying)

  if (state.elapsed > 0 && track.durationSec > 0 && state.elapsed < track.durationSec) {
    audio.currentTime = state.elapsed
  }
  void audio.play().catch(() => {
    if (token !== playbackToken) return
    state.playing = false
    emit()
  })

  // Starts at once, unheard, as browsers let sound start only inside the click; then unmutes as the needle lands.
  const from = state.elapsed
  const landing = leadIn > 0
    ? globalThis.setTimeout(() => {
        if (token !== playbackToken) return
        inLeadIn = false
        audio.currentTime = from
        audio.volume = state.muted ? 0 : state.volume
      }, leadIn * 1000)
    : null

  cleanupAudio = () => {
    if (landing !== null) globalThis.clearTimeout(landing)
    audio.removeEventListener('loadedmetadata', syncDuration)
    audio.removeEventListener('timeupdate', onTime)
    audio.removeEventListener('ended', onEnded)
    audio.removeEventListener('error', onError)
    audio.removeEventListener('playing', onPlaying)
    audio.pause()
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

  /** How hard the music hits now, 0 to 1, less when it is turned down; null where the browser cannot tell. */
  beat(): number | null {
    if (!state.playing || state.muted || inLeadIn || state.volume === 0) return 0
    return meter && meter.read() * (0.4 + 0.6 * state.volume)
  },

  /** Loads saved MP3 files from browser IndexedDB without auto-playing. */
  hydrate(): Promise<void> {
    if (state.hydrated) return Promise.resolve()
    if (hydratePromise) return hydratePromise
    const mySession = sessionToken
    hydratePromise = loadStoredTracks()
      .then(records => {
        if (mySession !== sessionToken) return
        const existingIds = new Set(library.map(t => t.id))
        const restored: TrackItem[] = []
        for (const rec of records) {
          if (existingIds.has(rec.id)) continue
          const url = URL.createObjectURL(rec.blob)
          restored.push({
            id: rec.id,
            fileName: rec.fileName,
            title: rec.title,
            artist: rec.artist,
            durationSec: rec.durationSec,
            kind: 'local',
            url,
            size: rec.blob.size,
            addedAt: rec.addedAt,
          })
          if (rec.durationSec <= 0) probeDuration(rec.id, url, true)
        }
        const activeId = currentTrack()?.id ?? null
        library = [...restored, ...library]
        state.hydrated = true
        rebuildQueue(activeId)
        emit()
      })
      .catch(() => {
        if (mySession !== sessionToken) return
        state.hydrated = true
        emit()
      })
      .finally(() => {
        if (mySession === sessionToken) hydratePromise = null
      })
    return hydratePromise
  },

  togglePlay(leadIn = 0) {
    if (state.tracks.length === 0) {
      if (state.playing) {
        state.playing = false
        stopActivePlayback()
        emit()
      }
      return
    }
    if (state.index < 0 || state.index >= state.tracks.length) state.index = 0
    const wasPlaying = state.playing
    state.playing = !state.playing
    emit()
    if (state.playing) startActivePlayback(leadIn, !wasPlaying)
    else stopActivePlayback()
  },

  selectTrack(nextIndex: number, autoPlay = true, leadIn = 0) {
    if (nextIndex < 0 || nextIndex >= state.tracks.length) return
    const wasPlaying = state.playing
    state.index = nextIndex
    state.elapsed = 0
    if (autoPlay) state.playing = true
    emit()
    if (state.playing) startActivePlayback(wasPlaying ? 0 : leadIn, !wasPlaying)
    else stopActivePlayback()
  },

  playTrack(id: string, leadIn = 0) {
    const nextIndex = state.tracks.findIndex(t => t.id === id)
    if (nextIndex < 0) return
    this.selectTrack(nextIndex, true, leadIn)
  },

  /** Plays everything, one track of each artist in turn. */
  playAll(leadIn = 0) {
    if (library.length === 0) return
    const wasPlaying = state.playing
    state.order = 'interleaved'
    state.tracks = buildPlaybackQueue(library, 'interleaved')
    state.index = 0
    state.elapsed = 0
    state.playing = true
    emit()
    startActivePlayback(wasPlaying ? 0 : leadIn, !wasPlaying)
  },

  setOrder(order: PlaybackOrder) {
    if (state.order === order) return
    const activeId = currentTrack()?.id ?? null
    state.order = order
    rebuildQueue(activeId)
    emit()
  },

  stepTrack(delta: -1 | 1) {
    if (state.tracks.length === 0) return
    const base = state.index < 0 ? 0 : state.index
    const next = (base + delta + state.tracks.length) % state.tracks.length
    this.selectTrack(next, state.playing, 0)
  },

  toggleRepeat() {
    state.repeat = !state.repeat
    if (audioEl) audioEl.loop = state.repeat
    emit()
  },

  toggleMute() {
    state.muted = !state.muted
    if (audioEl && !inLeadIn) audioEl.volume = state.muted ? 0 : state.volume
    emit()
  },

  setMuted(muted: boolean) {
    if (state.muted === muted) return
    state.muted = muted
    if (audioEl && !inLeadIn) audioEl.volume = state.muted ? 0 : state.volume
    emit()
  },

  setVolume(vol: number) {
    state.muted = false
    state.volume = Math.max(0, Math.min(1, vol))
    if (audioEl && !inLeadIn) audioEl.volume = state.volume
    emit()
  },

  seek(sec: number) {
    const track = currentTrack()
    if (!track) return
    state.elapsed = Math.max(0, Math.min(track.durationSec, sec))
    if (audioEl) audioEl.currentTime = state.elapsed
    emit()
  },

  async addLocalFiles(files: FileList | readonly { name: string }[] | null): Promise<AddFilesResult> {
    const result: AddFilesResult = { added: 0, skipped: 0, duplicates: 0, unsaved: 0 }
    if (!files?.length) return result
    // The picker's list empties once its input is reset: copied before anything is awaited.
    const all = Array.from(files as ArrayLike<{ name: string }>)
    const mp3s = all.filter(file => /\.mp3$/i.test(file.name))
    result.skipped = all.length - mp3s.length

    const mySession = sessionToken
    // What is saved already has to be here to tell a file that is added twice.
    await this.hydrate()
    const read = []
    for (const file of mp3s) {
      const blob = file instanceof Blob ? file : null
      read.push({ file, blob, tags: blob ? await readAudioTags(blob) : { artist: null, title: null } })
    }
    if (mySession !== sessionToken) return result

    const known = new Set([...library.map(t => t.artist), ...read.map(({ tags }) => tagArtist(tags) ?? '')].map(artistKey))
    known.delete('')
    const added: { item: TrackItem; blob: Blob | null }[] = []
    const now = Date.now()
    for (const [i, { file, blob, tags }] of read.entries()) {
      const item: TrackItem = {
        id: `local-${now}-${i}-${Math.random().toString(36).slice(2, 6)}`,
        fileName: file.name,
        ...trackMeta(file.name, tags, known),
        durationSec: 0,
        kind: 'local',
        url: '',
        size: blob?.size ?? 0,
        addedAt: now + i,
      }
      if (library.some(t => isSameTrack(t, item)) || added.some(a => isSameTrack(a.item, item))) {
        result.duplicates += 1
        continue
      }
      item.url = URL.createObjectURL(file as unknown as Blob)
      added.push({ item, blob })
    }
    if (!added.length) return result

    const activeId = currentTrack()?.id ?? null
    library = [...library, ...added.map(a => a.item)]
    rebuildQueue(activeId ?? added[0].item.id)
    emit()
    result.added = added.length
    // Each on its own: when the browser runs out of room, those before it are kept.
    const saved = await Promise.all(added.map(({ item, blob }) => {
      if (!blob) return true
      const { id, fileName, title, artist, durationSec, addedAt } = item
      const saving = saveStoredTrack({ id, fileName, title, artist, durationSec, addedAt, blob })
      probeDuration(id, item.url, true)
      return saving
    }))
    result.unsaved = saved.filter(ok => !ok).length
    return result
  },

  /** Renames a track in the list. A blank title keeps the one it has; a blank artist is not known. False: not saved. */
  async editTrack(id: string, next: { title: string; artist: string }): Promise<boolean> {
    const track = library.find(t => t.id === id)
    if (!track) return false
    const patch = { title: tidy(next.title) || track.title, artist: tidy(next.artist) }
    if (patch.title === track.title && patch.artist === track.artist) return true
    const activeId = currentTrack()?.id ?? null
    library = library.map(t => (t.id === id ? { ...t, ...patch } : t))
    // Its place in the queue moves with its artist; what plays goes on playing.
    rebuildQueue(activeId)
    emit()
    return updateStoredTrack(id, patch)
  },

  async removeTrack(id: string): Promise<void> {
    const target = library.find(t => t.id === id)
    if (!target) return

    const wasPlaying = state.playing
    const oldIndex = state.index
    const activeId = currentTrack()?.id ?? null
    const removingCurrent = activeId === id

    library = library.filter(t => t.id !== id)
    URL.revokeObjectURL(target.url)

    if (removingCurrent) {
      stopActivePlayback()
      state.tracks = buildPlaybackQueue(library, state.order)
      state.elapsed = 0
      if (state.tracks.length === 0) {
        state.index = -1
        state.playing = false
      } else {
        state.index = Math.min(Math.max(0, oldIndex), state.tracks.length - 1)
        state.playing = wasPlaying
      }
      emit()
      if (state.playing) startActivePlayback(0)
    } else {
      rebuildQueue(activeId)
      emit()
    }

    await deleteStoredTrack(id)
  },

  /** Stops playback and releases in-memory blob URLs (keeps IndexedDB records intact). */
  stopAndCleanup() {
    sessionToken += 1
    hydratePromise = null
    stopActivePlayback()
    state.playing = false
    state.elapsed = 0
    for (const track of library) {
      URL.revokeObjectURL(track.url)
    }
    library = []
    state.tracks = []
    state.index = -1
    state.order = 'grouped'
    state.hydrated = false
    emit()
  },
}
