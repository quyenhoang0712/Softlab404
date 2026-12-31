import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { fileURLToPath } from 'node:url'
import { runLocal } from '../../backend/local.mjs'

const cwd = fileURLToPath(new URL('../../frontend/', import.meta.url))
await runLocal(async (port, apiPort, stop) => {
  await import('../../frontend/scripts/prepare-vision.mjs')
  const vite = spawn(process.execPath, ['node_modules/vite/bin/vite.js', '--host', '127.0.0.1',
    '--port', String(port), '--strictPort'], {
    cwd, stdio: ['ignore', 'inherit', 'inherit'],
    env: { ...process.env, API_PORT: String(apiPort) },
  })
  const done = once(vite, 'exit')
  done.then(([code]) => stop(new Error('Vite exited with status ' + code)), stop)
  return { async close() { vite.kill('SIGTERM'); await done } }
})
