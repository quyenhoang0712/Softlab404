import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import { build } from 'esbuild'

const { outputFiles } = await build({
  stdin: {
    contents: `
      export { PROP_SPECS } from './src/scene/hybridProps';
      export { MODEL_CREDITS } from './src/scene/modelCredits';
    `,
    resolveDir: process.cwd(),
  },
  define: { 'import.meta.env': '{"BASE_URL":"/","DEV":false}' },
  bundle: true,
  write: false,
  format: 'esm',
})
const { PROP_SPECS, MODEL_CREDITS } = await import(`data:text/javascript;base64,${Buffer.from(outputFiles[0].text).toString('base64')}`)

const fileOf = url => decodeURIComponent(url.replace(/^\/models\//, ''))

test('every model the room loads is credited, and every credit names a model the room loads', () => {
  const used = new Set(Object.values(PROP_SPECS).map(spec => fileOf(spec.url)))
  const credited = new Set(MODEL_CREDITS.map(credit => credit.file))
  for (const file of used) assert.ok(credited.has(file), `${file} has no credit`)
  for (const file of credited) assert.ok(used.has(file), `${file} is credited but not used`)
})

test('a complete credit names the author, the licence and a Sketchfab source', () => {
  for (const credit of MODEL_CREDITS.filter(c => c.author)) {
    assert.match(credit.license, /^CC BY/, credit.file)
    assert.match(credit.url, /^https:\/\/sketchfab\.com\/3d-models\//, credit.file)
  }
})

test('a credit still being verified is left whole: no licence or link without its author', () => {
  for (const credit of MODEL_CREDITS.filter(c => !c.author)) {
    assert.equal(credit.license, undefined, credit.file)
    assert.equal(credit.url, undefined, credit.file)
  }
})

test('the snake plant (CC BY-NC-ND: no derivatives) is shown as its author made it', () => {
  const credit = MODEL_CREDITS.find(c => c.file === fileOf(PROP_SPECS.snakePlant.url))
  assert.equal(credit.license, 'CC BY-NC-ND 4.0')
  assert.equal(PROP_SPECS.snakePlant.materials, undefined)
})

test('the Deployment Journal lists the model credits', async () => {
  const source = await readFile(new URL('../src/rooms/node_01/vision/workspaces/ChangelogModal.tsx', import.meta.url), 'utf8')
  assert.match(source, /MODEL_CREDITS\.map/)
})
