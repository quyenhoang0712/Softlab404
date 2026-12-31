import { createDetector, unpack } from './detector'

let detector: Awaited<ReturnType<typeof createDetector>> | undefined
// A classic bundled worker also supports MediaPipe's importScripts WASM loader.
self.onmessage = async ({ data }: MessageEvent<
  { type: 'init'; root: string } | { type: 'frame'; bitmap: ImageBitmap; timestamp: number }
>) => {
  try {
    if (data.type === 'init') {
      detector = await createDetector(data.root)
      self.postMessage({ type: 'ready' })
    } else if (detector) {
      const result = detector.detectForVideo(data.bitmap, data.timestamp)
      self.postMessage({ type: 'hands', hands: unpack(result) })
    }
  } catch {
    self.postMessage({ type: 'error' })
  } finally {
    if (data.type === 'frame') data.bitmap.close()
  }
}
