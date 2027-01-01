import type { HandLandmarker } from '@mediapipe/tasks-vision'
import type { RawHand } from './hands'

type Result = { type: 'hands'; hands: RawHand[] } | { type: 'ready' | 'error' }

export interface TrackingSample {
  hands: RawHand[]
  aspect: number
  fps: number
  latencyMs: number
  backend: string
}

export function computeInferenceProfile(opts: {
  usingMain: boolean
  isMobile: boolean
  latencyMs: number
  hardwareConcurrency?: number
}): { maxInputEdge: number; minIntervalMs: number } {
  const constrained = opts.isMobile || (opts.hardwareConcurrency ?? 8) <= 4
  const fastWorker = !opts.usingMain && !constrained
  const maxInputEdge = constrained || (fastWorker && opts.latencyMs > 40) ? 480 : 640
  let minIntervalMs = opts.usingMain
    ? (constrained ? 115 : 90)
    : (constrained ? 75 : 30)
  if (opts.latencyMs > 65) {
    minIntervalMs = Math.min(140, minIntervalMs + 25)
  }
  return { maxInputEdge, minIntervalMs }
}

/** How long the hand model may take to load before tracking reports an error. */
const MODEL_LOAD_TIMEOUT_MS = 22_000

/** Where the vision runtime and its models are served from. */
export function visionRoot(): string {
  const visionHash = typeof __HAND_VISION_HASH__ === 'string' ? __HAND_VISION_HASH__ : ''
  return new URL(`${import.meta.env.BASE_URL}hand-vision/${visionHash ? `${visionHash}/` : ''}`, document.baseURI).href
}

export function startTracking(
  video: HTMLVideoElement,
  onHands: (sample: TrackingSample) => void,
  onState: (state: 'ready' | 'error', backend?: string) => void,
  isPaused: () => boolean = () => false,
) {
  const root = visionRoot()
  const isMobile = typeof window !== 'undefined' && window.matchMedia('(pointer: coarse)').matches
  const hwCores = typeof navigator !== 'undefined' ? navigator.hardwareConcurrency : undefined
  const input = document.createElement('canvas')
  const brush = input.getContext('2d', { alpha: false })!
  let worker: Worker | null = null
  let detector: HandLandmarker | null = null
  let sdk: typeof import('./detector') | undefined
  let stopped = false, ready = false, pending = false, usingMain = false, gaveUp = false
  let handle = 0, timeSent = 0, lastVideoTime = -1, lastTimestamp = 0, lastFrame = 0, fps = 0, aspect = 1, latencyMs = 0
  const videoCallback = typeof video.requestVideoFrameCallback === 'function'

  function currentBackend() {
    return usingMain ? 'main-thread · wasm/cpu' : 'worker · wasm/cpu'
  }

  function deliver(hands: RawHand[]) {
    if (stopped) return
    pending = false
    const now = performance.now()
    const rawLatency = Math.max(0, now - timeSent)
    latencyMs = latencyMs ? Math.round(latencyMs * 0.65 + rawLatency * 0.35) : Math.round(rawLatency)
    if (lastFrame && now > lastFrame) {
      const rate = Math.min(60, 1000 / (now - lastFrame))
      fps = fps ? 0.75 * fps + 0.25 * rate : rate
    }
    lastFrame = now
    // Discard results from a suspended tab or a stalled inference.
    onHands({
      hands: now - timeSent > 450 ? [] : hands,
      aspect,
      fps: Math.round(fps),
      latencyMs,
      backend: currentBackend(),
    })
  }

  function fail() {
    window.clearTimeout(loadTimer)
    ready = false
    pending = false
    detector?.close()
    detector = null
    if (!stopped) onState('error', currentBackend())
  }

  async function mainFallback() {
    if (stopped || usingMain) return
    usingMain = true
    ready = false
    pending = false
    worker?.terminate()
    worker = null
    try {
      sdk = await import('./detector')
      if (stopped) return
      const instance = await sdk.createDetector(root)
      if (stopped || gaveUp) { instance.close(); return }
      detector = instance
      markReady()
    } catch {
      fail()
    }
  }

  function schedule() {
    if (!stopped) handle = videoCallback ? video.requestVideoFrameCallback(tick) : requestAnimationFrame(tick)
  }

  function tick(now: number) {
    schedule()
    if (isPaused()) return
    const profile = computeInferenceProfile({
      usingMain,
      isMobile,
      latencyMs,
      hardwareConcurrency: hwCores,
    })
    if (stopped || !ready || pending || document.hidden || video.readyState < 2 || !video.videoWidth ||
      video.currentTime === lastVideoTime || now - timeSent < profile.minIntervalMs) return
    lastVideoTime = video.currentTime
    timeSent = performance.now()
    // MediaPipe VIDEO mode requires strictly monotonically increasing integer ms timestamps.
    const timestamp = Math.max(lastTimestamp + 1, Math.round(now))
    lastTimestamp = timestamp
    pending = true
    aspect = video.videoWidth / video.videoHeight
    const scale = Math.min(1, profile.maxInputEdge / Math.max(video.videoWidth, video.videoHeight))
    const w = Math.max(1, Math.round(video.videoWidth * scale))
    const h = Math.max(1, Math.round(video.videoHeight * scale))
    if (w !== input.width || h !== input.height) { input.width = w; input.height = h }
    try {
      brush.drawImage(video, 0, 0, w, h)
      if (worker) {
        const target = worker
        void createImageBitmap(input).then(bitmap => {
          if (stopped || target !== worker) { bitmap.close(); return }
          target.postMessage({ type: 'frame', bitmap, timestamp }, [bitmap])
        }).catch(mainFallback)
      } else if (detector && sdk) {
        deliver(sdk.unpack(detector.detectForVideo(input, timestamp)))
      }
    } catch {
      if (usingMain) fail()
      else void mainFallback()
    }
  }

  function markReady() {
    window.clearTimeout(loadTimer)
    ready = true
    onState('ready', currentBackend())
  }

  // The model and WASM (~17 MB) may hang on a poor network: give up and let the user retry.
  const loadTimer = window.setTimeout(() => {
    if (stopped || ready) return
    gaveUp = true
    usingMain = true
    worker?.terminate()
    worker = null
    fail()
  }, MODEL_LOAD_TIMEOUT_MS)

  try {
    if (typeof Worker !== 'undefined' && typeof OffscreenCanvas !== 'undefined' && typeof createImageBitmap === 'function') {
      worker = new Worker(root + 'tracker.js')
      worker.onmessage = ({ data }: MessageEvent<Result>) => {
        if (stopped || usingMain) return
        if (data.type === 'ready') markReady()
        else if (data.type === 'hands') deliver(data.hands)
        else void mainFallback()
      }
      worker.onerror = () => void mainFallback()
      worker.postMessage({ type: 'init', root })
    } else {
      void mainFallback()
    }
  } catch {
    void mainFallback()
  }
  schedule()
  return () => {
    stopped = true
    window.clearTimeout(loadTimer)
    if (videoCallback) video.cancelVideoFrameCallback(handle)
    else cancelAnimationFrame(handle)
    worker?.terminate()
    detector?.close()
    input.width = input.height = 0
  }
}
