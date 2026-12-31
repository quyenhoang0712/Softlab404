#!/usr/bin/env node
// Lists every file under public/models with its size, flags the .glb files over 3 MB (each one
// slows the room's first load) and the files no prop loads. `npm run models:sizes`.
import { readdir, readFile, stat } from 'node:fs/promises'
import { join, relative } from 'node:path'
import { fileURLToPath } from 'node:url'

export const HEAVY_BYTES = 3 * 1024 * 1024

/** Every file under `dir`, with its size and whether it is over HEAVY_BYTES. */
export async function scanModels(dir) {
  const files = []
  async function walk(at) {
    for (const entry of await readdir(at, { withFileTypes: true })) {
      const path = join(at, entry.name)
      if (entry.isDirectory()) await walk(path)
      else if (entry.isFile() && entry.name !== '.DS_Store') {
        const { size } = await stat(path)
        files.push({ file: relative(dir, path).split('\\').join('/'), bytes: size, heavy: size > HEAVY_BYTES })
      }
    }
  }
  await walk(dir)
  return files.sort((a, b) => a.file.localeCompare(b.file))
}

const mb = bytes => (bytes / 1024 / 1024).toFixed(2)

async function main() {
  const web = fileURLToPath(new URL('..', import.meta.url))
  const dir = join(web, 'public/models')
  let files
  try {
    files = await scanModels(dir)
  } catch {
    console.error(`No ${relative(web, dir)} folder: the room shows its built-in stand-ins.`)
    process.exitCode = 1
    return
  }
  // A file is used when the prop list names it (spaces are URL-encoded there).
  const specs = await readFile(join(web, 'src/room3d/scene/props/hybridProps.ts'), 'utf8')
  const used = file => specs.includes(file) || specs.includes(file.split('/').pop())
  const width = Math.max(...files.map(f => f.file.length))
  let total = 0
  for (const { file, bytes, heavy } of files) {
    total += bytes
    const notes = [heavy && file.endsWith('.glb') ? '⚠ > 3 MB' : '', used(file) ? '' : 'not loaded'].filter(Boolean)
    console.log(`${file.padEnd(width)}  ${mb(bytes).padStart(7)} MB  ${notes.join(', ')}`)
  }
  const heavy = files.filter(f => f.heavy && f.file.endsWith('.glb'))
  console.log(`\n${files.length} files, ${mb(total)} MB in all.`)
  if (heavy.length) {
    console.warn(`[GLB Size] ${heavy.length} .glb files over 3 MB: compress them (gltf-transform optimize: meshopt + webp, 1024 px textures).`)
  }
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) await main()
