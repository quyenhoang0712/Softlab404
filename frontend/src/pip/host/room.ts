// The lab around PIP's popups and game: its state, its camera and its dialogs.
import { musicEngine } from '../../room3d/lab/music/musicEngine'

export type { Hand } from '../../room3d/camera/hands'
export { useVision } from '../../room3d/lab/VisionContext'
export { audioContext } from '../../room3d/lab/chime'
export { FOCUS_LINES } from '../../room3d/lab/focusSession'
export { PopupDialog } from '../../room3d/lab/popup/PopupDialog'
export { useRoomy } from '../../room3d/lab/popup/roomy'
export { LiveCamera } from '../../room3d/lab/studio/LiveCamera'
export { usePrefersReducedMotion } from '../../room3d/lab/usePrefersReducedMotion'

/** True while the room's turntable music is audibly playing. */
export function isRoomMusicPlaying(): boolean {
  const snap = musicEngine.getSnapshot()
  return snap.playing && !snap.muted && snap.volume > 0
}

/** True while the room's sound is off: its music, its guitar and PIP. */
export const isRoomMuted = musicEngine.silent

export const watchRoomSound = musicEngine.subscribe
