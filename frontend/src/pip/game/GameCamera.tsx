import { useEffect, type ReactNode } from 'react'
import { Camera, CameraOff } from 'lucide-react'
import { createHandSignTracker, type HandSign } from '../hands/handSigns'
import { LiveCamera, useVision } from '../host/room'
import { pickPrimaryHand } from './primaryHand'

/** The player's camera in a game. `onSign` hears every frame's steady hand sign while it runs; keep it the same function. */
export function useGameCamera(onSign: (sign: HandSign, confidence: number, nowMs: number) => void) {
  const { webcam, telemetry, settings, toggleSetting, registerHandSampleListener } = useVision()
  const live = webcam.state.status === 'live'

  // Tracking paused in Vision Studio is not paused here: the games have no button for it.
  useEffect(() => { if (!settings.tracking) toggleSetting('tracking') }, [settings.tracking, toggleSetting])

  useEffect(() => {
    if (!live || !settings.tracking) return
    const tracker = createHandSignTracker({ steadyFrames: 3 })
    return registerHandSampleListener((hands, nowMs) => {
      const hand = pickPrimaryHand(hands)
      const seen = tracker.observe(hand ? hand.p : null, nowMs, { aspect: 1, handScore: hand ? hand.score : 0 })
      onSign(seen.sign, seen.confidence, nowMs)
    })
  }, [live, settings.tracking, registerHandSampleListener, onSign])

  return {
    live,
    loading: live && telemetry.modelStatus === 'loading',
    ready: live && settings.tracking && telemetry.modelStatus === 'ready',
  }
}

/** The player's side: their camera, or the way to start it. */
export function GameCameraView({ camera: { live }, children }: { camera: ReturnType<typeof useGameCamera>; children: ReactNode }) {
  const { lang, t, webcam, playBlocked, registerOverlayCanvas } = useVision()
  const vi = lang === 'vi'
  const requesting = webcam.state.status === 'requesting'
  const note = live
    ? (playBlocked ? t.camera.playStream : null)
    : webcam.state.status === 'error'
      ? t.camera.errors[webcam.state.errorKey]
      : requesting
        ? t.camera.awaitingHint
        : (vi ? 'Bật camera để giơ tay chơi với PIP, hoặc chơi bằng nút bên dưới.' : 'Start the camera to play with your hand, or use the buttons below.')
  return (
    <div className="rps-you-view">
      <LiveCamera register={registerOverlayCanvas} />
      {note && (
        <div className="rps-camera-note">
          <p>{note}</p>
          {!live && (
            <button type="button" className="rps-camera-start" disabled={requesting} onClick={() => void webcam.start()}>
              <Camera size={15} aria-hidden="true" />
              {vi ? 'Bật camera' : 'Start camera'}
            </button>
          )}
        </div>
      )}
      {live && (
        <button type="button" className="rps-camera-stop" onClick={webcam.stop}>
          <CameraOff size={14} aria-hidden="true" />
          {vi ? 'Tắt camera' : 'Stop camera'}
        </button>
      )}
      {children}
    </div>
  )
}
