import { track as recordEvent } from '../../shared/analyticsEvents.ts'
import { useCallback, useEffect, useRef, useState } from 'react'
import type { Dictionary } from '../../shared/i18n'

export type FacingMode = 'user' | 'environment'
export type CameraErrorKind = 'denied' | 'unavailable' | 'busy' | 'unsupported' | 'inapp' | 'unknown'
export type CameraErrorKey = keyof Dictionary['camera']['errors']

export type CameraState =
  | { status: 'standby' | 'requesting' }
  | { status: 'live'; stream: MediaStream; facing: FacingMode }
  | { status: 'error'; kind: CameraErrorKind; errorKey: CameraErrorKey }

export function detectInAppBrowser(ua?: string): boolean {
  const agent = ua ?? (typeof navigator !== 'undefined' ? navigator.userAgent : '')
  if (!agent) return false
  return /Instagram|FBAN|FBAV|Line\/|MicroMessenger/i.test(agent)
}

function classifyError(error: unknown): { kind: CameraErrorKind; errorKey: CameraErrorKey } {
  const name = error instanceof DOMException ? error.name : ''
  const inApp = detectInAppBrowser()
  if (name === 'NotAllowedError' || name === 'SecurityError') {
    return { kind: inApp ? 'inapp' : 'denied', errorKey: inApp ? 'inAppBlocked' : 'denied' }
  }
  if (name === 'NotFoundError') {
    return { kind: 'unavailable', errorKey: 'unavailable' }
  }
  if (name === 'NotReadableError') {
    return { kind: 'busy', errorKey: 'busy' }
  }
  return { kind: inApp ? 'inapp' : 'unknown', errorKey: inApp ? 'inAppUnsupported' : 'unknown' }
}

export function useWebcam(enabled = true) {
  const [state, setState] = useState<CameraState>({ status: 'standby' })
  const [facing, setFacing] = useState<FacingMode>('user')
  const [canSwitchCamera, setCanSwitchCamera] = useState(false)
  const inAppBrowser = detectInAppBrowser()
  const active = useRef<MediaStream | null>(null)
  const generation = useRef(0)

  const refreshDevices = useCallback(async () => {
    try {
      if (!navigator.mediaDevices?.enumerateDevices) return
      const devices = await navigator.mediaDevices.enumerateDevices()
      const videoInputs = devices.filter(d => d.kind === 'videoinput')
      setCanSwitchCamera(videoInputs.length > 1)
    } catch {
      // Ignore device enumeration errors on restricted browsers.
    }
  }, [])

  const release = useCallback(() => {
    generation.current++
    if (active.current) recordEvent('camera_stopped')
    active.current?.getTracks().forEach(track => {
      track.onended = null
      track.stop()
    })
    active.current = null
  }, [])

  const stop = useCallback(() => {
    release()
    setState({ status: 'standby' })
  }, [release])

  useEffect(() => { if (!enabled) stop() }, [enabled, stop])

  const startWithFacing = useCallback(async (targetFacing: FacingMode) => {
    release()
    if (!enabled) return
    const request = generation.current
    if (!navigator.mediaDevices?.getUserMedia) {
      recordEvent('camera_error')
      const inApp = detectInAppBrowser()
      setState({
        status: 'error',
        kind: inApp ? 'inapp' : 'unsupported',
        errorKey: inApp ? 'inAppUnsupported' : 'apiUnavailable',
      })
      return
    }
    setState({ status: 'requesting' })
    try {
      let stream: MediaStream
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: targetFacing, width: { ideal: 1280 }, height: { ideal: 720 }, frameRate: { ideal: 30, max: 30 } },
          audio: false,
        })
      } catch (err) {
        if (err instanceof DOMException && err.name === 'OverconstrainedError') {
          stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: targetFacing }, audio: false })
        } else {
          throw err
        }
      }
      if (generation.current !== request) {
        stream.getTracks().forEach(track => track.stop())
        return
      }
      recordEvent('camera_permission_granted')
      recordEvent('camera_started')
      active.current = stream
      setFacing(targetFacing)
      stream.getVideoTracks().forEach(track => {
        track.onended = () => {
          recordEvent('camera_error')
          release()
          setState({ status: 'error', kind: 'unavailable', errorKey: 'ended' })
        }
      })
      void refreshDevices()
      setState({ status: 'live', stream, facing: targetFacing })
    } catch (error) {
      if (generation.current === request) {
        recordEvent('camera_error')
        if (error instanceof DOMException && ['NotAllowedError','SecurityError'].includes(error.name)) recordEvent('camera_permission_denied')
        const info = classifyError(error)
        setState({ status: 'error', ...info })
      }
    }
  }, [enabled, release, refreshDevices])

  const start = useCallback(() => startWithFacing(facing), [startWithFacing, facing])

  const switchCamera = useCallback(() => {
    const next: FacingMode = facing === 'user' ? 'environment' : 'user'
    return startWithFacing(next)
  }, [facing, startWithFacing])

  useEffect(() => {
    void refreshDevices()
    window.addEventListener('pagehide', stop)
    return () => {
      window.removeEventListener('pagehide', stop)
      release()
    }
  }, [release, stop, refreshDevices])

  return { state, facing, canSwitchCamera, inAppBrowser, start, stop, switchCamera }
}

export type Webcam = ReturnType<typeof useWebcam>
