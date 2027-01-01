import { FilesetResolver, ObjectDetector } from '@mediapipe/tasks-vision'

/** A look at the camera this often, ms. Kept here: a page out of sight has its own timers slowed down, a worker does not. */
const LOOK_MS = 1500

let detector: ObjectDetector | undefined

self.onmessage = async ({ data }: MessageEvent<{ type: 'init'; root: string } | { type: 'frame'; bitmap: ImageBitmap }>) => {
  try {
    if (data.type === 'init') {
      detector = await ObjectDetector.createFromOptions(await FilesetResolver.forVisionTasks(data.root + 'wasm'), {
        baseOptions: { modelAssetPath: data.root + 'phone_detector.tflite', delegate: 'CPU' },
        runningMode: 'IMAGE', maxResults: 3, scoreThreshold: 0.1, categoryAllowlist: ['cell phone'],
      })
      self.postMessage({ type: 'look' })
      setInterval(() => self.postMessage({ type: 'look' }), LOOK_MS)
    } else if (detector) {
      const scores = detector.detect(data.bitmap).detections.map(found => found.categories[0]?.score ?? 0)
      self.postMessage({ type: 'seen', score: Math.max(0, ...scores) })
    }
  } catch {
    self.postMessage({ type: 'error' })
  } finally {
    if (data.type === 'frame') data.bitmap.close()
  }
}
