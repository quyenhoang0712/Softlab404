import assert from 'node:assert/strict'
import { readdirSync, readFileSync, statSync } from 'node:fs'
import path from 'node:path'
import test from 'node:test'

const src = path.resolve(import.meta.dirname, '../src')
const IMPORTS = /(?:from|import|import\()\s*['"](\.[^'"]+)['"]/g

/** Every relative import in src: the file, and what it points at, both from src. */
const imports = readdirSync(src, { recursive: true })
  .filter(file => /\.tsx?$/.test(file) && statSync(path.join(src, file)).isFile())
  .flatMap(file => [...readFileSync(path.join(src, file), 'utf8').matchAll(IMPORTS)]
    .map(([, to]) => ({ file, to: path.normalize(path.join(path.dirname(file), to)) })))

const broken = (from, allowed) => imports.filter(i => i.file.startsWith(from) && !allowed(i)).map(i => `${i.file} -> ${i.to}`)

test('PIP takes from the rest of softlab only through src/pip/host, so it can be moved out on its own', () => {
  assert.ok(imports.length > 500)
  assert.deepEqual(broken('pip/', i => /^pip(\/|$)/.test(i.to) || i.file.startsWith('pip/host/')), [])
})

test('the 3D room does not lean on the web shell around it', () => {
  assert.deepEqual(broken('room3d/', i => !i.to.startsWith('web/')), [])
})

test('what is shared leans on nothing but itself and the repository’s shared/', () => {
  assert.deepEqual(broken('shared/', i => i.to.startsWith('shared/') || i.to.startsWith('../../shared/')), [])
})
