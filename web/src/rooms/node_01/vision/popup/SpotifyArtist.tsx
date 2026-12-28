import { useEffect, useRef } from 'react'
import { useVision } from '../VisionContext'
import { musicEngine } from '../workspaces/musicEngine'
import { SPOTIFY_EMBED_URL, takeTurns } from '../workspaces/spotifyEmbed'

/** Spotify's player for an artist to work to. It loads as this mounts, and stops as it goes. */
export function SpotifyArtist() {
  const vi = useVision().lang === 'vi'
  const frameRef = useRef<HTMLIFrameElement>(null)
  useEffect(() => takeTurns(() => frameRef.current?.contentWindow, musicEngine), [])
  return (
    <>
      <p className="spotify-note">
        {vi ? 'Mình hay vừa làm việc vừa nghe nghệ sĩ này.' : 'I often listen to this artist while I work.'}
      </p>
      <iframe
        ref={frameRef}
        className="spotify-frame"
        src={SPOTIFY_EMBED_URL}
        title={vi ? 'Toshiki Soejima trên Spotify' : 'Toshiki Soejima on Spotify'}
        allow="autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture"
      />
    </>
  )
}
