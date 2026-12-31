import { useCallback, useRef } from 'react'
import { PipLoader } from '../../../../pip/svg/PipIcons'
import { useVision, type VisionContextValue } from '../VisionContext'

/** The camera's picture with the hands on it, and how the hand model's download is going. Nothing while the camera is off. */
export function LiveCamera({ register }: { register: VisionContextValue['registerOverlayCanvas'] }) {
  const { lang, t, webcam, telemetry, retryTracking } = useVision()
  const vi = lang === 'vi'
  const previous = useRef<HTMLCanvasElement | null>(null)
  const attach = useCallback((canvas: HTMLCanvasElement | null) => {
    register(canvas, previous.current)
    previous.current = canvas
  }, [register])
  if (webcam.state.status !== 'live') return null
  return (
    <>
      <canvas ref={attach} aria-label={vi ? 'Camera và khung xương bàn tay' : 'Camera and hand skeletons'} />
      {telemetry.modelStatus === 'loading' && (
        <div className="vision-model-status">
          <PipLoader size={28} label={t.camera.loadingModel} />
          <span aria-hidden="true">{t.camera.loadingModel}</span>
        </div>
      )}
      {telemetry.modelStatus === 'error' && (
        <div className="vision-model-status is-error" role="alert">
          <span>{t.camera.trackingError}</span>
          <button type="button" onClick={retryTracking}>{vi ? 'Thử lại' : 'Retry'}</button>
        </div>
      )}
    </>
  )
}
