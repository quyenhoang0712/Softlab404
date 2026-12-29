import { useEffect, useRef, useState } from 'react'
import { Headphones } from 'lucide-react'
import { useVision } from '../VisionContext'
import { musicEngine } from '../workspaces/musicEngine'
import { SPOTIFY_EMBED_URL, takeTurns } from '../workspaces/spotifyEmbed'

/**
 * Spotify's player for an artist to work to. Nothing is asked of Spotify until the visitor wants it: a button first,
 * unless `asked` says they already pressed one. It stops as this goes.
 */
export function SpotifyArtist({ asked = false }: { asked?: boolean }) {
  const vi = useVision().lang === 'vi'
  const frameRef = useRef<HTMLIFrameElement>(null)
  const [load, setLoad] = useState(asked)
  useEffect(() => takeTurns(() => frameRef.current?.contentWindow, musicEngine), [])
  return (
    <>
      <p className="spotify-note">
        {vi ? 'Mình hay vừa làm việc vừa nghe nghệ sĩ này.' : 'I often listen to this artist while I work.'}
      </p>
      {load ? (
        <iframe
          ref={frameRef}
          className="spotify-frame"
          src={SPOTIFY_EMBED_URL}
          title={vi ? 'Toshiki Soejima trên Spotify' : 'Toshiki Soejima on Spotify'}
          allow="autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture"
        />
      ) : (
        <button type="button" className="popup-btn spotify-load" onClick={() => setLoad(true)}>
          <Headphones size={14} aria-hidden="true" />
          <span>{vi ? 'Mở Spotify' : 'Open Spotify'}</span>
        </button>
      )}
    </>
  )
}
