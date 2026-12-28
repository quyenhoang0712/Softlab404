import { useSyncExternalStore } from 'react'
import { Volume1, Volume2 } from 'lucide-react'
import { useVision } from '../VisionContext'
import { musicEngine } from '../workspaces/musicEngine'
import { loadVolume, saveVolume } from './volume'

const saved = loadVolume()
if (saved !== null) musicEngine.setVolume(saved)

const heard = () => {
  const { muted, volume } = musicEngine.getSnapshot()
  return muted ? 0 : volume
}

/** The speakers' panel: how loud the music is, and nothing else. */
export function SpeakerVolume() {
  const vi = useVision().lang === 'vi'
  const volume = useSyncExternalStore(musicEngine.subscribe, heard)
  const percent = `${Math.round(volume * 100)}%`
  return (
    <div className="speaker-volume">
      <Volume1 size={16} aria-hidden="true" />
      <input
        type="range"
        min={0}
        max={1}
        step={0.02}
        value={volume}
        onChange={e => {
          musicEngine.setVolume(Number(e.target.value))
          saveVolume(Number(e.target.value))
        }}
        aria-label={vi ? 'Âm lượng' : 'Volume'}
        aria-valuetext={percent}
      />
      <Volume2 size={16} aria-hidden="true" />
      <output>{percent}</output>
    </div>
  )
}
