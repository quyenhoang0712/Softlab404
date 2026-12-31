import type { MusicSnapshot } from './musicEngine.ts'

export const SPOTIFY_ORIGIN = 'https://open.spotify.com'
/** Toshiki Soejima. `utm_source` is what Spotify's iFrame API adds; `theme=0` is the dark one. */
export const SPOTIFY_EMBED_URL = `${SPOTIFY_ORIGIN}/embed/artist/6IqHDslsV3usaxCdciL3XO?utm_source=iframe-api&theme=0`

interface Music {
  subscribe: (fn: () => void) => () => void
  getSnapshot: () => Pick<MusicSnapshot, 'playing'>
  togglePlay: () => void
}

/**
 * Only one of the two is heard: when Spotify starts, the visitor's music pauses, and the other way round.
 *
 * Speaks to the embed with the messages of Spotify's iFrame API, without its script: that one runs through `eval`,
 * which the site's Content-Security-Policy does not allow, and allowing it would be for every page.
 */
export function takeTurns(frame: () => Window | null | undefined, music: Music, page: Pick<Window, 'addEventListener' | 'removeEventListener'> = window): () => void {
  let spotifyPlays = false
  let musicPlays = music.getSnapshot().playing
  const send = (command: string) => frame()?.postMessage({ command }, SPOTIFY_ORIGIN)

  const hear = (event: MessageEvent) => {
    if (event.origin !== SPOTIFY_ORIGIN || !event.source || event.source !== frame()) return
    const message = event.data as { type?: unknown; payload?: { isPaused?: unknown } } | null
    if (message?.type === 'ready') send('load_complete_ack')
    if (message?.type !== 'playback_update' || typeof message.payload?.isPaused !== 'boolean') return
    const plays = !message.payload.isPaused
    // Only its start counts: told to pause, it goes on saying for a moment that it plays.
    if (plays && !spotifyPlays && music.getSnapshot().playing) music.togglePlay()
    spotifyPlays = plays
  }
  page.addEventListener('message', hear)
  const unsubscribe = music.subscribe(() => {
    const plays = music.getSnapshot().playing
    if (plays && !musicPlays && spotifyPlays) send('pause')
    musicPlays = plays
  })
  return () => {
    page.removeEventListener('message', hear)
    unsubscribe()
  }
}
