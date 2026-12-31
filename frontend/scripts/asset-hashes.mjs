// Content hashes (8-hex SHA-256) and Vite plugin for immutable static model and hand-vision URLs
// (`/models/<hash>/<file>` and `/hand-vision/<hash>/...`).
import { createHash } from 'node:crypto'
import { mkdirSync, readdirSync, readFileSync, renameSync, rmSync, statSync } from 'node:fs'
import { dirname, join, relative, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const FRONTEND_ROOT = fileURLToPath(new URL('..', import.meta.url))

function walkFiles(dir) {
  const out = []
  function walk(at) {
    for (const entry of readdirSync(at, { withFileTypes: true })) {
      if (entry.name === '.DS_Store') continue
      const full = join(at, entry.name)
      if (entry.isDirectory()) walk(full)
      else if (entry.isFile()) out.push(full)
    }
  }
  try {
    if (statSync(dir).isDirectory()) walk(dir)
  } catch {
    return []
  }
  return out.sort()
}

function pruneEmptyDirs(dir) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (!entry.isDirectory()) continue
    const sub = join(dir, entry.name)
    pruneEmptyDirs(sub)
    if (readdirSync(sub).length === 0) rmSync(sub, { recursive: true })
  }
}

/** Per-file 8-hex SHA-256 map keyed by relative path under `public/models/`. */
export function hashModels(modelsDir = resolve(FRONTEND_ROOT, 'public/models')) {
  const hashes = {}
  for (const full of walkFiles(modelsDir)) {
    const rel = relative(modelsDir, full).split('\\').join('/')
    hashes[rel] = createHash('sha256').update(readFileSync(full)).digest('hex').slice(0, 8)
  }
  return hashes
}

/** Single 8-hex SHA-256 covering every file under `public/hand-vision/`. */
export function hashHandVision(visionDir = resolve(FRONTEND_ROOT, 'public/hand-vision')) {
  const files = walkFiles(visionDir)
  if (!files.length) return ''
  const h = createHash('sha256')
  for (const full of files) {
    const rel = relative(visionDir, full).split('\\').join('/')
    h.update(rel).update('\0').update(readFileSync(full)).update('\0')
  }
  return h.digest('hex').slice(0, 8)
}

/**
 * Vite plugin that rewrites `/models/<hash>/` and `/hand-vision/<hash>/` back to `public/` in dev,
 * and relocates the copied files inside `dist/` into their hashed folders at the end of a build.
 */
export function hashedStaticAssetsPlugin(modelHashes, visionHash) {
  let outDir = resolve(FRONTEND_ROOT, 'dist')
  return {
    name: 'hashed-static-assets',
    configResolved(config) {
      outDir = resolve(config.root, config.build.outDir)
    },
    configureServer(server) {
      server.middlewares.use((req, _res, next) => {
        if (req.url) {
          req.url = req.url.replace(/^\/(models|hand-vision)\/[0-9a-f]{8}\//, '/$1/')
        }
        next()
      })
    },
    closeBundle() {
      const distModels = join(outDir, 'models')
      for (const [rel, hash] of Object.entries(modelHashes)) {
        const src = join(distModels, rel)
        try {
          if (!statSync(src).isFile()) continue
        } catch {
          continue
        }
        const dst = join(distModels, hash, rel)
        mkdirSync(dirname(dst), { recursive: true })
        renameSync(src, dst)
      }
      try {
        if (statSync(distModels).isDirectory()) pruneEmptyDirs(distModels)
      } catch {
        // public/models may be absent in minimal checkouts
      }

      const distVision = join(outDir, 'hand-vision')
      if (visionHash) {
        try {
          if (statSync(distVision).isDirectory()) {
            const entries = readdirSync(distVision).filter(name => name !== visionHash)
            if (entries.length) {
              const dst = join(distVision, visionHash)
              mkdirSync(dst, { recursive: true })
              for (const name of entries) renameSync(join(distVision, name), join(dst, name))
            }
          }
        } catch {
          // public/hand-vision may be absent
        }
      }
    },
  }
}
