import { useEffect, useId, useRef, useState, useSyncExternalStore, type FormEvent } from 'react'
import { Check, ListMusic, Pause, Pencil, Play, Plus, SkipBack, SkipForward, Trash2, Volume2, X } from 'lucide-react'
import { NEEDLE_S } from '../../../../scene/roomMotion'
import { useVision } from '../VisionContext'
import { musicEngine, type TrackItem } from '../workspaces/musicEngine'
import { groupTracksByArtist } from '../workspaces/turntablePlaylist'
import { saveVolume } from './volume'

/** A row of the list while its title and artist are typed. Enter saves, Escape leaves it as it was. */
function TrackEditor({ track, artists, vi, onDone }: {
  track: TrackItem
  artists: readonly string[]
  vi: boolean
  onDone: (next: { title: string; artist: string } | null) => void
}) {
  const [title, setTitle] = useState(track.title)
  const [artist, setArtist] = useState(track.artist)
  const listId = useId()
  const submit = (e: FormEvent) => {
    e.preventDefault()
    onDone({ title, artist })
  }
  return (
    <form
      className="turntable-edit"
      onSubmit={submit}
      onKeyDown={e => {
        // Escape would otherwise close the whole panel. While a word is being composed it belongs to the keyboard.
        if (e.key !== 'Escape' || e.nativeEvent.isComposing) return
        e.preventDefault()
        e.stopPropagation()
        onDone(null)
      }}
    >
      <input
        type="text"
        value={title}
        onChange={e => setTitle(e.target.value)}
        maxLength={200}
        required
        autoFocus
        autoComplete="off"
        placeholder={vi ? 'Tên bài' : 'Title'}
        aria-label={vi ? 'Tên bài' : 'Title'}
      />
      <input
        type="text"
        value={artist}
        onChange={e => setArtist(e.target.value)}
        maxLength={200}
        list={listId}
        autoComplete="off"
        placeholder={vi ? 'Nghệ sĩ' : 'Artist'}
        aria-label={vi ? 'Nghệ sĩ' : 'Artist'}
      />
      <datalist id={listId}>{artists.map(name => <option key={name} value={name} />)}</datalist>
      <button type="submit" className="turntable-track-act" aria-label={vi ? 'Lưu' : 'Save'} title={vi ? 'Lưu' : 'Save'}>
        <Check size={13} aria-hidden="true" />
      </button>
      <button type="button" className="turntable-track-act" onClick={() => onDone(null)} aria-label={vi ? 'Huỷ' : 'Cancel'} title={vi ? 'Huỷ' : 'Cancel'}>
        <X size={13} aria-hidden="true" />
      </button>
    </form>
  )
}

/** What plays, and the playlist under it. `small` folds the playlist away. */
export function TurntablePanel({
  compact = false,
  small = false,
  useNeedleLeadIn = false,
  showVolume = false,
}: {
  compact?: boolean
  small?: boolean
  useNeedleLeadIn?: boolean
  showVolume?: boolean
}) {
  const { lang } = useVision()
  const vi = lang === 'vi'
  const fileInputRef = useRef<HTMLInputElement>(null)
  const listRef = useRef<HTMLDivElement>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [editing, setEditing] = useState<string | null>(null)
  const [edited, setEdited] = useState<string | null>(null)

  useEffect(() => {
    void musicEngine.hydrate()
  }, [])

  // Out of the editor, the keyboard goes back to the row's own button, wherever the row is now.
  useEffect(() => {
    if (!edited) return
    const button = listRef.current?.querySelector<HTMLElement>(`[data-edit="${CSS.escape(edited)}"]`)
    button?.focus({ preventScroll: true })
    button?.scrollIntoView({ block: 'nearest' })
  }, [edited])

  const snap = useSyncExternalStore(musicEngine.subscribe, musicEngine.getSnapshot)
  const { tracks, index, playing, muted, volume, order } = snap
  const current = index >= 0 ? tracks[index] ?? null : null
  const groups = groupTracksByArtist(tracks)
  const artists = groups.filter(group => group.key).map(group => group.artist)
  const unknown = vi ? 'Chưa rõ nghệ sĩ' : 'Unknown artist'
  const hasTracks = tracks.length > 0

  const leadIn = () =>
    useNeedleLeadIn && !window.matchMedia('(prefers-reduced-motion: reduce)').matches ? NEEDLE_S : 0

  const handleFilesSelected = async (files: FileList | null) => {
    if (!files?.length) return
    const result = await musicEngine.addLocalFiles(files)
    if (result.unsaved > 0) {
      setNotice(
        vi
          ? `Trình duyệt không lưu được ${result.unsaved} bài. Các bài này sẽ mất khi tải lại trang.`
          : `The browser could not save ${result.unsaved} track(s). They will be gone after a reload.`,
      )
    } else if (result.skipped > 0) {
      setNotice(
        vi ? `Đã bỏ qua ${result.skipped} file không phải mp3.` : `Skipped ${result.skipped} file(s) that are not mp3.`,
      )
    } else if (result.added === 0 && result.duplicates > 0) {
      setNotice(vi ? 'Các bài đã chọn đã có trong playlist.' : 'Selected tracks are already in the playlist.')
    } else {
      setNotice(null)
    }
  }

  const finishEdit = async (id: string, next: { title: string; artist: string } | null) => {
    setEditing(null)
    setEdited(id)
    if (!next) return
    const saved = await musicEngine.editTrack(id, next)
    setNotice(saved ? null : vi ? 'Trình duyệt không lưu được thay đổi này.' : 'The browser could not save this change.')
  }

  return (
    <div className={`turntable-panel${compact ? ' is-compact' : ''}`}>
      <div className="turntable-now">
        <div className="turntable-now-meta">
          {current ? (
            <>
              <p className="popup-strong turntable-now-title" title={current.title}>
                {current.title}
              </p>
              <p className="popup-muted turntable-now-artist">
                {current.artist || unknown}
                {playing && muted && (vi ? ' · Đang tắt tiếng' : ' · Muted')}
              </p>
            </>
          ) : (
            <p className="popup-muted turntable-empty">{vi ? 'Thêm nhạc để nghe' : 'Add music to listen'}</p>
          )}
        </div>

        <div className="popup-row turntable-transport">
          <button
            type="button"
            className="popup-btn is-icon"
            disabled={tracks.length < 2}
            onClick={() => musicEngine.stepTrack(-1)}
            aria-label={vi ? 'Bài trước' : 'Previous track'}
            title={vi ? 'Bài trước' : 'Previous track'}
          >
            <SkipBack size={14} aria-hidden="true" />
          </button>
          <button
            type="button"
            className="popup-btn is-icon is-primary"
            disabled={!hasTracks}
            onClick={() => musicEngine.togglePlay(playing ? 0 : leadIn())}
            aria-label={playing ? (vi ? 'Tạm dừng' : 'Pause') : (vi ? 'Phát' : 'Play')}
            title={playing ? (vi ? 'Tạm dừng' : 'Pause') : (vi ? 'Phát' : 'Play')}
          >
            {playing ? <Pause size={14} aria-hidden="true" /> : <Play size={14} aria-hidden="true" />}
          </button>
          <button
            type="button"
            className="popup-btn is-icon"
            disabled={tracks.length < 2}
            onClick={() => musicEngine.stepTrack(1)}
            aria-label={vi ? 'Bài sau' : 'Next track'}
            title={vi ? 'Bài sau' : 'Next track'}
          >
            <SkipForward size={14} aria-hidden="true" />
          </button>
        </div>
      </div>

      {showVolume && (
        <div className="popup-row turntable-volume">
          <Volume2 size={14} className="popup-muted" aria-hidden="true" />
          <input
            type="range"
            min={0}
            max={1}
            step={0.02}
            value={muted ? 0 : volume}
            onChange={e => {
              const next = Number(e.target.value)
              musicEngine.setVolume(next)
              saveVolume(next)
            }}
            aria-label={vi ? 'Âm lượng' : 'Volume'}
          />
        </div>
      )}

      <div className={`turntable-fold${small ? ' is-folded' : ''}`} inert={small}>
        <div className="turntable-fold-clip">
          <div className="turntable-fold-page">
            <div className="turntable-playlist">
              <div className="turntable-playlist-head">
                <h3 className="turntable-playlist-title">
                  Playlist{hasTracks ? ` (${tracks.length})` : ''}
                </h3>
                <div className="popup-row turntable-playlist-actions">
                  {hasTracks && (
                    <button
                      type="button"
                      className="popup-btn turntable-action-btn"
                      aria-pressed={order === 'interleaved' && playing}
                      onClick={() => musicEngine.playAll(leadIn())}
                      title={vi ? 'Phát xen kẽ các nghệ sĩ' : 'Play the artists in turn'}
                    >
                      <ListMusic size={13} aria-hidden="true" />
                      <span>{vi ? 'Phát tất cả' : 'Play all'}</span>
                    </button>
                  )}
                  <button
                    type="button"
                    className={`popup-btn turntable-action-btn${!hasTracks ? ' is-primary' : ''}`}
                    onClick={() => fileInputRef.current?.click()}
                  >
                    <Plus size={13} aria-hidden="true" />
                    <span>{vi ? 'Thêm nhạc' : 'Add music'}</span>
                  </button>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept=".mp3,audio/mpeg"
                    multiple
                    hidden
                    aria-label={vi ? 'Chọn file mp3 từ máy' : 'Choose mp3 files from device'}
                    onChange={e => {
                      void handleFilesSelected(e.currentTarget.files)
                      e.currentTarget.value = ''
                    }}
                  />
                </div>
              </div>

              {notice && (
                <p className="popup-muted turntable-notice" role="status">
                  {notice}
                </p>
              )}

              {hasTracks && (
                <div ref={listRef} className="turntable-playlist-list">
                  {groups.map(group => (
                    <div key={group.key} className="turntable-group">
                      <div className="turntable-group-head">
                        <span className="turntable-group-name">{group.artist || unknown}</span>
                        <span className="turntable-group-count">{group.tracks.length}</span>
                      </div>
                      <ul className="turntable-tracks">
                        {group.tracks.map(track => {
                          const isCurrent = current?.id === track.id
                          if (editing === track.id) {
                            return (
                              <li key={track.id} className="turntable-track-row">
                                <TrackEditor track={track} artists={artists} vi={vi} onDone={next => void finishEdit(track.id, next)} />
                              </li>
                            )
                          }
                          return (
                            <li key={track.id} className={`turntable-track-row${isCurrent ? ' is-active' : ''}`}>
                              <button
                                type="button"
                                className="turntable-track-btn"
                                aria-current={isCurrent ? 'true' : undefined}
                                onClick={() => musicEngine.playTrack(track.id, leadIn())}
                                title={track.title}
                              >
                                <span className="turntable-track-icon" aria-hidden="true">
                                  {isCurrent && playing ? <Volume2 size={12} /> : <Play size={11} />}
                                </span>
                                <span className="turntable-track-name">{track.title}</span>
                              </button>
                              <button
                                type="button"
                                className="turntable-track-act"
                                data-edit={track.id}
                                onClick={() => {
                                  setEdited(null)
                                  setEditing(track.id)
                                }}
                                aria-label={vi ? `Sửa ${track.title}` : `Edit ${track.title}`}
                                title={vi ? 'Sửa tên bài và nghệ sĩ' : 'Edit title and artist'}
                              >
                                <Pencil size={12} aria-hidden="true" />
                              </button>
                              <button
                                type="button"
                                className="turntable-track-act"
                                onClick={() => void musicEngine.removeTrack(track.id)}
                                aria-label={vi ? `Xoá ${track.title}` : `Remove ${track.title}`}
                                title={vi ? 'Xoá bài' : 'Remove track'}
                              >
                                <Trash2 size={12} aria-hidden="true" />
                              </button>
                            </li>
                          )
                        })}
                      </ul>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {hasTracks && (
              <p className="popup-muted turntable-note">
                {vi ? 'Tôi hay nghe nhạc này lúc làm việc' : 'I often listen to this while I work'}
              </p>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
