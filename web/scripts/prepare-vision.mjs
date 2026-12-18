// Keep the browser runtime and the repository's existing hand model on the same origin.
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
  cp(resolve(root, 'models/hand_landmarker.task'), resolve(runtime, 'hand_landmarker.task')),
  build({
    entryPoints: [resolve(root, 'src/camera/vision/tracker.worker.ts')],
    outfile: resolve(runtime, 'tracker.js'),
    bundle: true, format: 'iife', platform: 'browser', target: 'es2020', minify: true,
  }),
])
