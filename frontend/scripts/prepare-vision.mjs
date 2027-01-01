// Keep the browser runtime and the repository's vision models on the same origin.
import { cp, mkdir } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { build } from 'esbuild'

const root = fileURLToPath(new URL('../', import.meta.url))
const runtime = resolve(root, 'public/hand-vision')
const sdk = dirname(createRequire(import.meta.url).resolve('@mediapipe/tasks-vision'))
await mkdir(runtime, { recursive: true })
await Promise.all([
  cp(resolve(sdk, 'wasm'), resolve(runtime, 'wasm'), { recursive: true }),
  ...['hand_landmarker.task', 'phone_detector.tflite'].map(model => cp(resolve(root, 'models', model), resolve(runtime, model))),
  build({
    entryPoints: { tracker: resolve(root, 'src/room3d/camera/tracker.worker.ts'), phone: resolve(root, 'src/room3d/camera/phone.worker.ts') },
    outdir: runtime,
    bundle: true, format: 'iife', platform: 'browser', target: 'es2020', minify: true,
  }),
])
