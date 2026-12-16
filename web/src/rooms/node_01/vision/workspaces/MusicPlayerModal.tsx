import { useSyncExternalStore } from 'react'
import { Pause, Play, Repeat, SkipBack, SkipForward, Upload, Volume2, VolumeX } from 'lucide-react'
import { useVision } from '../VisionContext'
import { WorkspaceDialog } from './WorkspaceDialog'
import { musicEngine } from './musicEngine'

function formatSec(sec: number): string {
  if (!Number.isFinite(sec) || sec <= 0) return '00:00'
  const s = Math.max(0, Math.floor(sec))
  const m = Math.floor(s / 60)
  const r = s % 60
  return `${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`
}

export default function MusicPlayerModal() {
  const { lang } = useVision()
  const vi = lang === 'vi'
  const snap = useSyncExternalStore(musicEngine.subscribe, musicEngine.getSnapshot)
  const track = snap.tracks[snap.index] ?? snap.tracks[0]
  const maxDur = Math.max(1, Math.floor(track.durationSec))

  return (
    <WorkspaceDialog
      title={vi ? 'Trình phát Âm thanh' : 'Ambient Audio Player'}
      headerExtra={
        <span className="ws-path">
          {snap.playing ? (vi ? 'ĐANG PHÁT' : 'PLAYING') : (vi ? 'TẠM DỪNG' : 'PAUSED')}
        </span>
      }
    >
      <div className="ws-card">
        <div>
          <h3 style={{ margin: 0 }}>{track.title}</h3>
          <p className="ws-muted" style={{ margin: '2px 0 0' }}>{track.artist}</p>
        </div>

        <div className="ws-range-row" style={{ marginTop: 6 }}>
          <div className="ws-range-label">
            <span>{formatSec(snap.elapsed)}</span>
            <span>{track.durationSec > 0 ? formatSec(track.durationSec) : '--:--'}</span>
          </div>
          <input
            type="range"
            className="ws-slider"
            min={0}
            max={maxDur}
            value={Math.min(snap.elapsed, maxDur)}
            onChange={e => musicEngine.seek(Number(e.target.value))}
            aria-label={vi ? 'Tiến trình bài nhạc' : 'Track progress'}
          />
        </div>

        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 12, marginTop: 6 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <button
              type="button"
              className="button icon"
              onClick={() => musicEngine.stepTrack(-1)}
              aria-label={vi ? 'Bài trước' : 'Previous track'}
            >
              <SkipBack size={16} aria-hidden="true" />
            </button>
            <button
              type="button"
              className="button primary"
              onClick={() => musicEngine.togglePlay()}
            >
              {snap.playing ? <Pause size={16} aria-hidden="true" /> : <Play size={16} aria-hidden="true" />}
              <span>{snap.playing ? (vi ? 'Tạm dừng' : 'Pause') : (vi ? 'Phát' : 'Play')}</span>
            </button>
            <button
              type="button"
              className="button icon"
              onClick={() => musicEngine.stepTrack(1)}
              aria-label={vi ? 'Bài tiếp theo' : 'Next track'}
            >
              <SkipForward size={16} aria-hidden="true" />
            </button>
            <button
              type="button"
              className="ws-chip"
              aria-pressed={snap.repeat}
              onClick={() => musicEngine.toggleRepeat()}
              title={vi ? 'Lặp lại bài hát' : 'Repeat track'}
            >
              <Repeat size={14} aria-hidden="true" />
            </button>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 150 }}>
            <button
              type="button"
              className="button icon"
              onClick={() => musicEngine.toggleMute()}
              aria-label={snap.muted ? (vi ? 'Bật tiếng' : 'Unmute') : (vi ? 'Tắt tiếng' : 'Mute')}
            >
              {snap.muted ? <VolumeX size={16} aria-hidden="true" /> : <Volume2 size={16} aria-hidden="true" />}
            </button>
            <input
              type="range"
              className="ws-slider"
              min={0}
              max={1}
              step={0.02}
              value={snap.muted ? 0 : snap.volume}
              onChange={e => musicEngine.setVolume(Number(e.target.value))}
              aria-label={vi ? 'Âm lượng' : 'Volume'}
            />
          </div>
        </div>
      </div>

      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
        <span className="ws-muted" style={{ fontSize: 'var(--text-xs)' }}>
          {vi ? 'Âm thanh tiếp tục phát khi đóng cửa sổ.' : 'Playback continues when closing this panel.'}
        </span>
        <label className="button" style={{ cursor: 'pointer' }}>
          <Upload size={14} aria-hidden="true" />
          <span>{vi ? 'Tải nhạc cục bộ' : 'Add Audio'}</span>
          <input
            type="file"
            accept="audio/*"
            multiple
            hidden
            onChange={e => {
              musicEngine.addLocalFiles(e.target.files, vi ? 'tệp âm thanh cục bộ' : 'local audio file')
              e.currentTarget.value = ''
            }}
          />
        </label>
      </div>

      <div className="ws-nav-list" role="list" aria-label={vi ? 'Danh sách phát' : 'Track list'}>
        {snap.tracks.map((item, idx) => (
          <button
            key={item.id}
            type="button"
            className="ws-nav-item"
            style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}
            aria-current={idx === snap.index ? 'true' : undefined}
            onClick={() => {
              if (idx === snap.index) musicEngine.togglePlay()
              else musicEngine.selectTrack(idx, true)
            }}
          >
            <span>{String(idx + 1).padStart(2, '0')} · {item.title}</span>
            <span className="ws-muted" style={{ fontSize: 'var(--text-xs)', flexShrink: 0 }}>
              {item.durationSec > 0 ? formatSec(item.durationSec) : '--:--'}
            </span>
          </button>
        ))}
      </div>
    </WorkspaceDialog>
  )
}
