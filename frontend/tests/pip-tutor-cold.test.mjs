import assert from 'node:assert/strict'
import test from 'node:test'
import { build } from 'esbuild'

// PIP Tutor before its lazily loaded intent model is available. Every bundle below is a fresh
// module instance, so the model starts unloaded ('idle') in each one.
let instances = 0
async function loadTutor({ failModelLoad = false } = {}) {
  const plugins = failModelLoad
    ? [{
        // Stand-in for a failed network fetch of the ~640 kB model chunk.
        name: 'fail-intent-model',
        setup(b) {
          b.onLoad({ filter: /intentModel\.json$/ }, () => ({
            contents: "throw new Error('network down')",
            loader: 'js',
          }))
        },
      }]
    : []
  const { outputFiles } = await build({
    stdin: {
      contents: `
        export * from './src/pip/tutor/intentClassifier';
        export * from './src/pip/tutor/tutorEngine';
      `,
      resolveDir: process.cwd(),
    },
    bundle: true,
    write: false,
    format: 'esm',
    splitting: false,
    plugins,
  })
  // The number keeps Node from handing back the instance it made of the same code before.
  return import('data:text/javascript;base64,' + Buffer.from(`${outputFiles[0].text}\n// ${++instances}`).toString('base64'))
}

const text = res => res.lines.map(l => l.text).join('\n')
const OUT_OF_SCOPE = /outside Softlab Terminal scope|ngoài phạm vi/

test('PIP answers in basic mode while the intent model is still loading, never as out of scope', async () => {
  const { PipTutorEngine, getIntentModelLoadState, loadIntentModel, isIntentModelReady } = await loadTutor()
  assert.equal(getIntentModelLoadState(), 'idle')
  const tutor = new PipTutorEngine()

  const vi = tutor.ask('làm sao vào phòng 01', 'vi')
  assert.equal(vi.intentPrediction.modelReady, false)
  assert.match(vi.lines[0].text, /PIP đang tải mô hình…/)
  assert.doesNotMatch(text(vi), OUT_OF_SCOPE)
  assert.equal(vi.suggestedCommand, 'join lab')
  assert.ok(vi.lines.some(l => /cú pháp +join lab/.test(l.text)), 'explains the suggested command from the knowledge base')

  // Asking started the download; later questions in the meantime say so too.
  assert.equal(getIntentModelLoadState(), 'loading')
  const typo = tutor.ask('hepl', 'en')
  assert.match(typo.lines[0].text, /PIP is loading its model…/)
  assert.equal(typo.suggestedCommand, 'help')

  // Long natural-language input is not fed to the command corrector, and nothing is invented.
  const unknown = tutor.ask('sudo rm -rf / please now', 'en')
  assert.equal(unknown.suggestedCommand, null)
  assert.doesNotMatch(text(unknown), OUT_OF_SCOPE)
  assert.match(text(unknown), /basic mode/)

  // Once loaded, the trained classifier answers as before.
  await loadIntentModel()
  assert.equal(isIntentModelReady(), true)
  const ready = tutor.ask('làm sao vào phòng 01', 'vi')
  assert.equal(ready.intentPrediction.modelReady, true)
  assert.doesNotMatch(text(ready), /đang tải mô hình/)
})

test('a failed model download is reported as a load error, not as an out-of-scope question', async () => {
  const { PipTutorEngine, getIntentModelLoadState, loadIntentModel } = await loadTutor({ failModelLoad: true })
  const tutor = new PipTutorEngine()

  tutor.ask('how do i enter room 01', 'en')
  await assert.rejects(loadIntentModel(), /network down/)
  assert.equal(getIntentModelLoadState(), 'failed')

  for (const [lang, pattern] of [['en', /Couldn't load PIP's model/], ['vi', /Không tải được mô hình của PIP/]]) {
    const res = tutor.ask('how do i enter room 01', lang)
    assert.equal(res.lines[0].tone, 'amber')
    assert.match(res.lines[0].text, pattern)
    assert.doesNotMatch(text(res), OUT_OF_SCOPE)
    assert.equal(res.suggestedCommand, 'join lab')
    // Each question retries the download in the background.
    await loadIntentModel().catch(() => {})
  }
})

test('a mistyped command gets its correction without downloading the intent model', async () => {
  const { PipTutorEngine, getIntentModelLoadState } = await loadTutor()
  const tutor = new PipTutorEngine()
  assert.equal(tutor.observeTerminalExecution('hepl', true, 'en').correction.suggestedCommand, 'help')
  const sentence = tutor.observeTerminalExecution('somebody show me around', true, 'en')
  assert.equal(sentence.correction.kind, 'unsupported')
  assert.match(sentence.feedbackLines[0].text, /I don't know 'somebody show me around'/)
  assert.equal(getIntentModelLoadState(), 'idle')
})

test('what is in the room PIP knows without its model: the gist and three steps, or the one step asked for', async () => {
  const { PipTutorEngine } = await loadTutor({ failModelLoad: true })
  const tutor = new PipTutorEngine()
  const who = tutor.ask('casablanca. là ai?', 'vi')
  assert.match(who.lines[0].text, /Mac Studio.*casablanca\./)
  assert.equal(who.lines.length, 4)
  assert.equal(who.suggestedCommand, 'join lab')
  const cv = tutor.ask('how do I download the CV', 'en')
  assert.equal(cv.lines.length, 1)
  assert.match(cv.lines[0].text, /SD card/)
})
