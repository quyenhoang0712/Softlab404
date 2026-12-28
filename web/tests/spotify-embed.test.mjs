import assert from 'node:assert/strict'
import test from 'node:test'
import { SPOTIFY_EMBED_URL, SPOTIFY_ORIGIN, takeTurns } from '../src/rooms/node_01/vision/workspaces/spotifyEmbed.ts'

function setup() {
  const sent = [], heard = new Set(), changed = new Set()
  const frame = { postMessage: (message, origin) => sent.push([message.command, origin]) }
  const music = {
    playing: false,
    subscribe: fn => { changed.add(fn); return () => changed.delete(fn) },
    getSnapshot: () => ({ playing: music.playing }),
    togglePlay: () => { music.playing = !music.playing; changed.forEach(fn => fn()) },
  }
  const page = { addEventListener: (_, fn) => heard.add(fn), removeEventListener: (_, fn) => heard.delete(fn) }
  const stop = takeTurns(() => frame, music, page)
  const say = (data, from = {}) => heard.forEach(fn => fn({ origin: SPOTIFY_ORIGIN, source: frame, data, ...from }))
  const update = (isPaused, from) => say({ type: 'playback_update', payload: { isPaused } }, from)
  return { sent, heard, changed, music, stop, say, update }
}

test('Spotify pauses the music as it starts, and the music pauses Spotify', () => {
  const { sent, music, say, update } = setup()
  say({ type: 'ready' })
  assert.deepEqual(sent, [['load_complete_ack', SPOTIFY_ORIGIN]])
  sent.length = 0
  music.togglePlay()
  // It is not playing: told to pause, it would complain.
  assert.deepEqual(sent, [])
  update(true)
  assert.equal(music.playing, true)
  update(false)
  assert.equal(music.playing, false)
  music.togglePlay()
  assert.deepEqual(sent, [['pause', SPOTIFY_ORIGIN]])
  // It still says it plays until the pause reaches it: the music goes on.
  update(false)
  assert.equal(music.playing, true)
  update(true)
  assert.equal(music.playing, true)
  update(false)
  assert.equal(music.playing, false)
})

test('only the embed is listened to, and nothing once it is gone', () => {
  const { sent, heard, changed, music, stop, say, update } = setup()
  music.togglePlay()
  update(false, { origin: 'https://example.com' })
  update(false, { source: {} })
  update(false, { source: null })
  for (const data of [null, 'x', { type: 'playback_update' }, { type: 'playback_update', payload: { isPaused: 'no' } }]) say(data)
  assert.equal(music.playing, true)
  stop()
  assert.equal(heard.size + changed.size, 0)
  sent.length = 0
  music.togglePlay()
  assert.deepEqual(sent, [])
  assert.equal(new URL(SPOTIFY_EMBED_URL).pathname, '/embed/artist/6IqHDslsV3usaxCdciL3XO')
})
