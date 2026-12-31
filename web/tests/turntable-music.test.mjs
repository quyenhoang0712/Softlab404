import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import {
  artistKey,
  buildPlaybackQueue,
  groupTracksByArtist,
  interleaveTracks,
  parseFileName,
  trackMeta,
} from '../src/rooms/node_01/vision/workspaces/turntablePlaylist.ts'
import { parseId3v1, readAudioTags } from '../src/rooms/node_01/vision/workspaces/id3.ts'
import { isStoredTrack } from '../src/rooms/node_01/vision/workspaces/musicDb.ts'
import { createBeat } from '../src/rooms/node_01/vision/workspaces/musicBeat.ts'
import { musicEngine } from '../src/rooms/node_01/vision/workspaces/musicEngine.ts'

const NONE = { artist: null, title: null }

// ── ID3 tags, byte by byte ──
const bytes = (...parts) => Buffer.concat(parts.map(part => typeof part === 'string' ? Buffer.from(part, 'latin1') : Buffer.from(part)))
const syncsafe = n => [(n >> 21) & 127, (n >> 14) & 127, (n >> 7) & 127, n & 127]
const uint32 = n => [(n >>> 24) & 255, (n >> 16) & 255, (n >> 8) & 255, n & 255]
const frame = (version, id, body, flags = 0, size = body.length) => version === 2
  ? bytes(id, uint32(size).slice(1), body)
  : bytes(id, version === 4 ? syncsafe(size) : uint32(size), [0, flags], body)
const tag = (version, frames, flags = 0) => {
  const body = bytes(...frames)
  return bytes('ID3', [version, 0, flags], syncsafe(body.length), body)
}
const latin1 = text => bytes([0], text)
const utf8 = text => bytes([3], Buffer.from(text, 'utf8'))
const utf16 = text => bytes([1, 0xff, 0xfe], Buffer.from(text, 'utf16le'))
const mp3 = (name, ...parts) => new File([bytes(...parts, Buffer.alloc(400, 0x55))], name)
const tagged = (name, artist, title) => mp3(name, tag(3, [
  ...(artist ? [frame(3, 'TPE1', utf16(artist))] : []), ...(title ? [frame(3, 'TIT2', utf16(title))] : []),
]))

test('the tag gives artist and title in every version and encoding', async () => {
  const cover = v => frame(v, v === 2 ? 'PIC' : 'APIC', Buffer.alloc(300, 0xff))
  const cases = {
    'v2.2': [tag(2, [cover(2), frame(2, 'TP1', latin1('FKJ')), frame(2, 'TT2', latin1('Skyline'))]), 'FKJ', 'Skyline'],
    'v2.3 UTF-16, after a cover': [tag(3, [cover(3), frame(3, 'TIT2', utf16('Nơi Này Có Anh')), frame(3, 'TPE1', utf16('Sơn Tùng M-TP'))]), 'Sơn Tùng M-TP', 'Nơi Này Có Anh'],
    'v2.4 UTF-8': [tag(4, [cover(4), frame(4, 'TPE1', utf8('副島俊樹')), frame(4, 'TIT2', utf8('Life'))]), '副島俊樹', 'Life'],
    'v2.4 with sizes the 2.3 way': [tag(4, [bytes('APIC', uint32(300), [0, 0], Buffer.alloc(300, 1)), frame(4, 'TPE1', utf8('FKJ')), frame(4, 'TIT2', utf8('Risk'))]), 'FKJ', 'Risk'],
    'v2.4, two artists': [tag(4, [frame(4, 'TPE1', utf8('FKJ\0Masego')), frame(4, 'TIT2', utf8('Tadow\0'))]), 'FKJ, Masego', 'Tadow'],
    'Latin-1 that is UTF-8': [tag(3, [frame(3, 'TPE1', bytes([0], Buffer.from('Đen Vâu'))), frame(3, 'TIT2', latin1('Loi Nho'))]), 'Đen Vâu', 'Loi Nho'],
    'Latin-1': [tag(3, [frame(3, 'TPE1', latin1('Beyoncé')), frame(3, 'TIT2', latin1('Halo'))]), 'Beyoncé', 'Halo'],
    'blank fields': [tag(3, [frame(3, 'TPE1', latin1('  ')), frame(3, 'TIT2', utf16(''))]), null, null],
    'compressed frame': [tag(3, [frame(3, 'TPE1', latin1('xx'), 0x80), frame(3, 'TIT2', latin1('Halo'))]), null, 'Halo'],
    'no tag': [Buffer.alloc(0), null, null],
    'cut short': [tag(3, [frame(3, 'TPE1', latin1('FKJ'), 0, 9999)]), null, null],
  }
  for (const [name, [data, artist, title]] of Object.entries(cases)) {
    assert.deepEqual(await readAudioTags(mp3('x.mp3', data)), { artist, title }, name)
  }
  // Unsynchronised: a zero follows every FF, the byte order marks included.
  const plain = bytes(frame(3, 'TPE1', utf16('FKJ')), frame(3, 'TIT2', utf16('Risk')))
  const stuffed = Buffer.from([...plain].flatMap(b => (b === 0xff ? [0xff, 0] : [b])))
  assert.deepEqual(await readAudioTags(mp3('x.mp3', tag(3, [stuffed], 0x80))), { artist: 'FKJ', title: 'Risk' })
})

test('the old tag at the end of a file is read, but not a field cut at its 30 characters', async () => {
  const v1 = (title, artist) => bytes('TAG', title.padEnd(30, '\0'), artist.padEnd(30, '\0'), Buffer.alloc(65))
  assert.deepEqual(parseId3v1(v1('Skyline', 'FKJ')), { title: 'Skyline', artist: 'FKJ' })
  assert.deepEqual(parseId3v1(v1("Feel Like Makin' Love (Neo-Sou", 'Toshiki Soejima')), { title: null, artist: 'Toshiki Soejima' })
  const file = new File([Buffer.alloc(500, 0x55), v1('Skyline', 'FKJ')], 'x.mp3')
  assert.deepEqual(await readAudioTags(file), { title: 'Skyline', artist: 'FKJ' })
})

test('"Artist - Title" is read from a file name, whoever the artist, without what downloaders add', () => {
  const cases = [
    ['FKJ - Ylang Ylang [Official Video] [hC8CH0Z3L54].mp3', 'FKJ', 'Ylang Ylang'],
    ['Nujabes - Feather.mp3', 'Nujabes', 'Feather'],
    ['Sơn Tùng M-TP - Nơi Này Có Anh (Official Music Video).mp3', 'Sơn Tùng M-TP', 'Nơi Này Có Anh'],
    ['FKJ & Masego - Tadow (Official Audio) (320kbps).mp3', 'FKJ & Masego', 'Tadow'],
    ['FKJ - Tadow (feat. Masego) [Official Music Video] (4K).mp3', 'FKJ', 'Tadow (feat. Masego)'],
    ['01. FKJ - Skyline (Official Visualizer) - 4K HQ.mp3', 'FKJ', 'Skyline'],
    ['02 - Toshiki Soejima - Departure (MP3_320K).mp3', 'Toshiki Soejima', 'Departure'],
    ['[ytmp3.cc] Toshiki Soejima - Tokyo Night [Vietsub + Lyrics].mp3', 'Toshiki Soejima', 'Tokyo Night'],
    ['FKJ - Topic - Way Out.mp3', 'FKJ', 'Way Out'],
    ['Toshiki_Soejima_-_Just_The_Two_Of_Us_(Official_Video)_[a1B2c3D4e5F].mp3', 'Toshiki Soejima', 'Just The Two Of Us'],
    ['FKJ - Ylang Ylang-hC8CH0Z3L54.mp3', 'FKJ', 'Ylang Ylang'],
    ["FKJ - Vibin' Out with ((( O ))) [Lyrics] [99ab12cd34e].mp3", 'FKJ', "Vibin' Out with ((( O )))"],
    // As long as a video's ID, but titles.
    ['ABBA - Summer-2024.mp3', 'ABBA', 'Summer-2024'],
    ['ABBA - Waterloo (Re-Recorded).mp3', 'ABBA', 'Waterloo (Re-Recorded)'],
    ['Jay-Z - Encore.mp3', 'Jay-Z', 'Encore'],
  ]
  for (const [name, artist, title] of cases) assert.deepEqual(parseFileName(name), { artist, title }, name)
})

test('a file name that does not say who the artist is leaves it unknown', () => {
  const cases = [
    ['Rain on Glass.mp3', 'Rain on Glass'],
    ['track01.mp3', 'track01'],
    ['FKJ.mp3', 'FKJ'],
    ['01 - Skyline.mp3', 'Skyline'],
    ['Track 01 - Intro.mp3', 'Track 01 - Intro'],
    ['FKJ-Skyline.mp3', 'FKJ-Skyline'],
    ['FKJ - Live in Paris - Skyline.mp3', 'FKJ - Live in Paris - Skyline'],
  ]
  for (const [name, title] of cases) assert.deepEqual(parseFileName(name), { artist: '', title }, name)
  // The other way round only shows when the artist is known already.
  const known = new Set(['toshiki soejima'])
  assert.deepEqual(parseFileName('Life - Toshiki Soejima [Official Audio].mp3', known), { artist: 'Toshiki Soejima', title: 'Life' })
  assert.deepEqual(parseFileName('Toshiki Soejima - Life.mp3', known), { artist: 'Toshiki Soejima', title: 'Life' })
})

test('the tag goes before the file name, and the name fills in what the tag leaves out', () => {
  const name = 'Wrong - Name.mp3'
  assert.deepEqual(trackMeta(name, { artist: 'Nujabes', title: 'Feather' }), { artist: 'Nujabes', title: 'Feather' })
  assert.deepEqual(trackMeta('FKJ - Skyline.mp3', NONE), { artist: 'FKJ', title: 'Skyline' })
  assert.deepEqual(trackMeta('FKJ - Skyline.mp3', { artist: null, title: 'Skyline (Live)' }), { artist: 'FKJ', title: 'Skyline (Live)' })
  assert.deepEqual(trackMeta('abc.mp3', { artist: 'FKJ', title: 'FKJ - Ylang Ylang [Official Video]' }), { artist: 'FKJ', title: 'Ylang Ylang' })
  assert.deepEqual(trackMeta('abc.mp3', { artist: 'FKJ - Topic', title: 'Risk' }), { artist: 'FKJ', title: 'Risk' })
  assert.deepEqual(trackMeta('abc.mp3', { artist: 'Unknown Artist', title: 'Risk' }), { artist: '', title: 'Risk' })
})

test('groups are the artists there are, however typed, with the unknown last; Play All takes them in turn', () => {
  const track = (id, artist) => ({ id, artist })
  const ids = list => list.map(x => x.id)
  const items = [track('u1', ''), track('t1', 'Toshiki Soejima'), track('n1', 'Nujabes'), track('t2', 'toshiki  soejima'), track('f1', 'FKJ'), track('t3', 'Toshiki Soejima')]
  assert.deepEqual(groupTracksByArtist(items).map(g => [g.artist, ids(g.tracks)]), [
    ['FKJ', ['f1']], ['Nujabes', ['n1']], ['Toshiki Soejima', ['t1', 't2', 't3']], ['', ['u1']],
  ])
  assert.deepEqual(ids(interleaveTracks(items)), ['f1', 'n1', 't1', 'u1', 't2', 't3'])
  assert.deepEqual(ids(buildPlaybackQueue(items, 'interleaved')), ['f1', 'n1', 't1', 'u1', 't2', 't3'])
  assert.deepEqual(ids(buildPlaybackQueue(items, 'grouped')), ['f1', 'n1', 't1', 't2', 't3', 'u1'])
  assert.deepEqual(interleaveTracks([]), [])
  assert.equal(artistKey(' ＦＫＪ '), 'fkj')
})

test('tracks saved when there were only two artists are still read', () => {
  const old = { id: 'local-1', fileName: 'FKJ - Risk.mp3', title: 'Risk', artist: 'FKJ', artistId: 'fkj', durationSec: 0, addedAt: 1, blob: new Blob(['x']) }
  assert.ok(isStoredTrack(old))
  const { artistId, ...now } = old
  assert.equal(artistId, 'fkj')
  assert.ok(isStoredTrack({ ...now, artist: '' }))
  assert.ok(!isStoredTrack({ ...now, blob: null }))
})

test('musicEngine manages empty state, interleaved Play All, auto-next, mute, and removal', async () => {
  const origAudio = globalThis.Audio
  const origURL = globalThis.URL
  const createdAudios = []
  const revokedUrls = []

  class FakeAudio {
    constructor(src = '') {
      this.src = src
      this.volume = 1
      this.loop = false
      this.currentTime = 0
      this.duration = 180
      this.paused = true
      this.listeners = new Map()
      if (src) createdAudios.push(this)
    }
    addEventListener(ev, fn) {
      this.listeners.set(ev, fn)
    }
    removeEventListener(ev) {
      this.listeners.delete(ev)
    }
    emit(ev) {
      this.listeners.get(ev)?.()
    }
    play() {
      this.paused = false
      return Promise.resolve()
    }
    pause() {
      this.paused = true
    }
  }

  let blobCount = 0
  globalThis.Audio = FakeAudio
  globalThis.URL = {
    createObjectURL: () => `blob:test-${++blobCount}`,
    revokeObjectURL: url => { revokedUrls.push(url) },
  }

  try {
    musicEngine.stopAndCleanup()
    assert.equal(musicEngine.getSnapshot().tracks.length, 0)
    assert.equal(musicEngine.getSnapshot().playing, false)

    // Cannot auto-play or toggle play with an empty playlist.
    musicEngine.togglePlay()
    assert.equal(musicEngine.getSnapshot().playing, false)

    const res = await musicEngine.addLocalFiles([
      { name: 'FKJ - Ylang Ylang [hC8CH0Z3L54].mp3' },
      { name: 'FKJ - Skyline (Official Audio).mp3' },
      { name: 'Toshiki Soejima - Life [AbCdEf12345].mp3' },
      { name: 'Toshiki Soejima - Departure.mp3' },
      { name: 'cover.jpg' },
      { name: 'FKJ - Ylang Ylang [Official Video] [aB1cD2eF3gH].mp3' },
    ])
    assert.deepEqual(res, { added: 4, skipped: 1, duplicates: 1, unsaved: 0 })
    assert.equal(musicEngine.getSnapshot().playing, false)
    assert.deepEqual(
      musicEngine.getSnapshot().tracks.map(t => `${t.artist}: ${t.title}`),
      [
        'FKJ: Ylang Ylang',
        'FKJ: Skyline',
        'Toshiki Soejima: Life',
        'Toshiki Soejima: Departure',
      ],
    )

    // Play All switches to interleaved order between FKJ and Toshiki Soejima.
    musicEngine.playAll()
    assert.equal(musicEngine.getSnapshot().playing, true)
    assert.equal(musicEngine.getSnapshot().order, 'interleaved')
    assert.deepEqual(
      musicEngine.getSnapshot().tracks.map(t => `${t.artist}: ${t.title}`),
      [
        'FKJ: Ylang Ylang',
        'Toshiki Soejima: Life',
        'FKJ: Skyline',
        'Toshiki Soejima: Departure',
      ],
    )
    assert.equal(musicEngine.getSnapshot().index, 0)

    // Auto-advance on track ended moves to Toshiki Soejima next.
    createdAudios.at(-1).emit('ended')
    assert.equal(musicEngine.getSnapshot().index, 1)
    assert.equal(musicEngine.getSnapshot().tracks[1].artist, 'Toshiki Soejima')

    // Previous / Next controls work.
    musicEngine.stepTrack(-1)
    assert.equal(musicEngine.getSnapshot().index, 0)
    musicEngine.stepTrack(1)
    assert.equal(musicEngine.getSnapshot().index, 1)

    // Mute silences active audio element.
    musicEngine.setMuted(true)
    assert.equal(musicEngine.getSnapshot().muted, true)
    assert.equal(createdAudios.at(-1).volume, 0)
    musicEngine.setMuted(false)
    assert.equal(musicEngine.getSnapshot().muted, false)
    assert.ok(createdAudios.at(-1).volume > 0)

    // Removing the currently playing track revokes its URL and advances smoothly.
    const playingTrack = musicEngine.getSnapshot().tracks[1]
    await musicEngine.removeTrack(playingTrack.id)
    assert.ok(revokedUrls.includes(playingTrack.url))
    assert.equal(musicEngine.getSnapshot().tracks.length, 3)
    assert.equal(musicEngine.getSnapshot().playing, true)

    // Removing all remaining tracks stops playback cleanly.
    for (const track of [...musicEngine.getSnapshot().tracks]) {
      await musicEngine.removeTrack(track.id)
    }
    assert.equal(musicEngine.getSnapshot().tracks.length, 0)
    assert.equal(musicEngine.getSnapshot().playing, false)
    assert.equal(musicEngine.getSnapshot().index, -1)
  } finally {
    musicEngine.stopAndCleanup()
    globalThis.Audio = origAudio
    globalThis.URL = origURL
  }
})

test('a track renamed in the list changes group, plays on, and is known when its file is added again', async t => {
  const origAudio = globalThis.Audio
  const { createObjectURL, revokeObjectURL } = URL
  const audios = []
  globalThis.Audio = class {
    constructor(src) { if (src) audios.push(this) }
    addEventListener(name, fn) { this[name] = fn }
    removeEventListener() {}
    pause() { this.stopped = true }
    play() { return Promise.resolve() }
  }
  URL.createObjectURL = () => 'blob:x'
  URL.revokeObjectURL = () => {}
  t.after(() => {
    musicEngine.stopAndCleanup()
    globalThis.Audio = origAudio
    Object.assign(URL, { createObjectURL, revokeObjectURL })
  })
  musicEngine.stopAndCleanup()
  const list = () => musicEngine.getSnapshot().tracks.map(x => `${x.artist}: ${x.title}`)

  const mystery = mp3('rec_0042.mp3')
  const result = await musicEngine.addLocalFiles([tagged('a.mp3', 'Nujabes', 'Feather'), tagged('b.mp3', 'FKJ', 'Risk'), mystery])
  assert.equal(result.added, 3)
  // No IndexedDB here: the panel is told that nothing was kept.
  assert.equal(result.unsaved, 3)
  assert.deepEqual(list(), ['FKJ: Risk', 'Nujabes: Feather', ': rec 0042'])

  const { id } = musicEngine.getSnapshot().tracks[2]
  musicEngine.playTrack(id)
  await musicEngine.editTrack(id, { title: '  Spring  Rain ', artist: 'Bonobo' })
  assert.deepEqual(list(), ['Bonobo: Spring Rain', 'FKJ: Risk', 'Nujabes: Feather'])
  const { index, playing } = musicEngine.getSnapshot()
  assert.deepEqual([index, playing, audios.length, audios[0].stopped], [0, true, 1, undefined])
  audios[0].ended()
  assert.equal(musicEngine.getSnapshot().index, 1)

  assert.equal((await musicEngine.addLocalFiles([mystery])).duplicates, 1)
  await musicEngine.editTrack(id, { title: ' ', artist: ' ' })
  assert.deepEqual(list(), ['FKJ: Risk', 'Nujabes: Feather', ': Spring Rain'])
})

test('vinyl record label no longer embeds legacy sample tracks', async () => {
  const src = await readFile(new URL('../src/scene/recordPlayer.ts', import.meta.url), 'utf8')
  assert.doesNotMatch(src, /Ambient Focus|Rain on Glass|Espresso Late/)
})

test('the beat follows the bass, as strong for a quiet song as for a loud one, and silence has none', () => {
  const play = (loudness, bassAt, seconds = 6) => {
    const beat = createBeat(), seen = []
    for (let i = 0; i < seconds * 60; i++) seen.push(beat(loudness * bassAt(i / 60), 1 / 60))
    return seen.slice(-120)
  }
  // A kick every half second over a held bass.
  const kicks = t => (t % 0.5 < 0.08 ? 1 : 0.25)
  const loud = play(1, kicks), quiet = play(0.01, kicks)
  assert.ok(Math.max(...loud) > 0.9 && Math.min(...loud) < 0.1, `${Math.min(...loud)} … ${Math.max(...loud)}`)
  loud.forEach((hit, i) => assert.ok(Math.abs(hit - quiet[i]) < 1e-6))
  // A bass that only hums does not thump.
  const hum = play(1, () => 1)
  assert.ok(Math.max(...hum) - Math.min(...hum) < 0.01)
  assert.equal(Math.max(...play(1, () => 0)), 0)
  assert.ok(play(0.001, t => (t < 1 ? 1 : 0), 60).every(hit => hit === 0))
})
