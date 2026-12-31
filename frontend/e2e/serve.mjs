// Serves the built app (frontend/dist) the way Vercel does: the rewrites and the headers of ../vercel.json, so the E2E
// test runs under the production Content-Security-Policy. `/api/**` is left to the test, which mocks it.
// Usage: node e2e/serve.mjs [port]
import { createServer } from 'node:http'
import { readFile, stat } from 'node:fs/promises'
import { extname, join, normalize } from 'node:path'
import { fileURLToPath } from 'node:url'

const web = fileURLToPath(new URL('..', import.meta.url))
const dist = join(web, 'dist')
const vercel = JSON.parse(await readFile(join(web, '..', 'vercel.json'), 'utf8'))
const port = Number(process.argv[2] ?? 4321)

// vercel.json `source` is a path-to-regexp pattern. The ones used here are regexes plus `/:name*`, which matches the
// rest of the path, or nothing.
const pattern = source => new RegExp(`^${source.replace(/\/:\w+\*/g, '(?:/.*)?')}$`)
const rewrites = (vercel.rewrites ?? []).map(r => ({ match: pattern(r.source), destination: r.destination }))
const headers = (vercel.headers ?? []).map(h => ({ match: pattern(h.source), headers: h.headers }))

const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.woff2': 'font/woff2',
  '.woff': 'font/woff',
  '.wasm': 'application/wasm',
  '.glb': 'model/gltf-binary',
  '.task': 'application/octet-stream',
}

async function file(path) {
  const full = normalize(join(dist, decodeURIComponent(path)))
  if (!full.startsWith(dist)) return null
  const info = await stat(full).catch(() => null)
  return info?.isFile() ? full : null
}

createServer(async (req, res) => {
  const path = new URL(req.url ?? '/', 'http://localhost').pathname
  // Vercel serves a file that exists before it applies a rewrite.
  let served = await file(path)
  if (!served) {
    const rewrite = rewrites.find(r => r.match.test(path))
    if (rewrite) served = await file(rewrite.destination)
  }
  for (const rule of headers) if (rule.match.test(path)) for (const { key, value } of rule.headers) res.setHeader(key, value)
  if (!served) {
    res.statusCode = 404
    res.end('not found')
    return
  }
  if (!res.hasHeader('Content-Type')) res.setHeader('Content-Type', TYPES[extname(served)] ?? 'application/octet-stream')
  res.end(await readFile(served))
}).listen(port, '127.0.0.1', () => console.log(`serving frontend/dist with vercel.json on http://127.0.0.1:${port}`))
