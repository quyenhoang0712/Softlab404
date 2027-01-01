import { visionRoot } from './session'

export type PhoneWatchState = 'watching' | 'denied' | 'failed'

/** The longer side of the picture the detector is given: it looks at 448 px itself. */
const INPUT_EDGE = 640
/** The model and its runtime (~17 MB) may hang on a poor network. */
const LOAD_TIMEOUT_MS = 30_000

/**
 * Opens the camera and has a worker look for a phone in it now and then. The pictures stay in this browser: each goes to the
 * worker, comes back as one number and is thrown away. Returns what turns it all off.
 */
export function startPhoneWatch(onScore: (score: number) => void, onState: (state: PhoneWatchState) => void): () => void {
  let stopped = false
  let busy = false
  let stream: MediaStream | null = null
  let worker: Worker | null = null
  const video = document.createElement('video')
  video.muted = true
  video.playsInline = true

  const stop = () => {
    stopped = true
    window.clearTimeout(loading)
    worker?.terminate()
    stream?.getTracks().forEach(track => {
      track.onended = null
      track.stop()
    })
    video.srcObject = null
  }
  const end = (state: 'denied' | 'failed') => {
    if (stopped) return
    stop()
    onState(state)
  }
  const loading = window.setTimeout(() => end('failed'), LOAD_TIMEOUT_MS)

  const look = async () => {
    if (stopped || busy || video.readyState < 2 || !video.videoWidth) return
    busy = true
    try {
      const scale = Math.min(1, INPUT_EDGE / Math.max(video.videoWidth, video.videoHeight))
      const bitmap = await createImageBitmap(video, {
        resizeWidth: Math.round(video.videoWidth * scale), resizeHeight: Math.round(video.videoHeight * scale),
      })
      if (stopped) bitmap.close()
      else worker!.postMessage({ type: 'frame', bitmap }, [bitmap])
    } catch {
      busy = false
    }
  }

  const open = async () => {
    try {
      const opened = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 }, frameRate: { ideal: 10 } }, audio: false })
      if (stopped) {
        opened.getTracks().forEach(track => track.stop())
        return
      }
      stream = opened
      stream.getVideoTracks().forEach(track => { track.onended = () => end('failed') })
      video.srcObject = stream
      await video.play()
      if (stopped) return
      const root = visionRoot()
      worker = new Worker(root + 'phone.js')
      let ready = false
      worker.onmessage = ({ data }: MessageEvent<{ type: 'look' | 'error' } | { type: 'seen'; score: number }>) => {
        if (stopped) return
        if (data.type === 'error') return end('failed')
        if (data.type === 'seen') {
          busy = false
          return onScore(data.score)
        }
        if (!ready) {
          ready = true
          window.clearTimeout(loading)
          onState('watching')
        }
        void look()
      }
      worker.onerror = () => end('failed')
      worker.postMessage({ type: 'init', root })
    } catch (error) {
      end(error instanceof DOMException && (error.name === 'NotAllowedError' || error.name === 'SecurityError') ? 'denied' : 'failed')
    }
  }
  void open()
  return stop
}
