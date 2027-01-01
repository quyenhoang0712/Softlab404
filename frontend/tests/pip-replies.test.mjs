import assert from 'node:assert/strict'
import fs from 'node:fs'
import test from 'node:test'
import { build } from 'esbuild'

// What PIP says when asked something: its own words, for every answer the question model can give.
const { outputFiles } = await build({
  stdin: {
    contents: `
      export * from './src/pip/tutor/replies';
      export * from './src/pip/tutor/intentClassifier';
      export * from './src/pip/tutor/tutorEngine';
      export { currentCommand } from './src/pip/tutor/errorCorrector';
      export { resolvePipPath, groups, atTerminal } from './src/pip/commands/registry';
      export { resolveCommand } from './src/web/terminal/resolver';
    `,
    resolveDir: process.cwd(),
  },
  bundle: true, write: false, format: 'esm', splitting: false,
})
const pip = await import('data:text/javascript;base64,' + Buffer.from(outputFiles[0].contents).toString('base64'))
await pip.loadIntentModel()
const { REPLIES, pickReply, PipTutorEngine } = pip
const model = JSON.parse(fs.readFileSync('src/pip/tutor/intentModel.json', 'utf8'))

test('PIP has words for every command and small-talk topic the model can answer with', () => {
  assert.ok(model.commands.labels.length > 30)
  for (const label of model.commands.labels) assert.ok(REPLIES[pip.currentCommand(label)], `no reply for ${label}`)
})

test('replies are bilingual, fit the speech bubble, and only name commands that run', () => {
  const runs = command => {
    const words = command.split(' ')
    if (words[0] !== 'pip') return pip.resolveCommand(words) !== null
    return ['help', ...pip.groups.map(g => g.name)].includes(words[1]) || Boolean(pip.resolvePipPath(words.slice(1)))
  }
  for (const [key, lines] of Object.entries(REPLIES)) {
    for (const reply of lines) {
      for (const text of [reply.vi, reply.en]) {
        assert.ok(text.length > 0 && text.length <= 125, `${key} (${text.length}): ${text}`)
        for (const [, command] of text.matchAll(/(?<!\w)'([a-z][a-z ]*(?: \d+)?)'/g)) {
          assert.ok(runs(command), `${key} names '${command}'`)
          assert.equal(pip.atTerminal(command), command, `${key} names '${command}', which is for the lab`)
        }
      }
      const named = text => [...text.matchAll(/(?<!\w)'([a-z][a-z ]*(?: \d+)?)'/g)].map(m => m[1]).sort()
      assert.deepEqual(named(reply.vi), named(reply.en), `${key}: both languages offer the same commands`)
    }
  }
})

test('PIP does not say the same line twice in a row', () => {
  for (const [key, lines] of Object.entries(REPLIES)) {
    if (lines.length < 2) continue
    let last = null
    for (let i = 0; i < 12; i++) {
      const line = pickReply(key)
      assert.notEqual(line, last, key)
      last = line
    }
  }
})

test('asked something, PIP talks like PIP: no intent names, confidence figures or [PIP Tutor]', () => {
  const jargon = /\[PIP Tutor|intent|_|confidence|độ tin cậy|phong cách|style:|%/
  for (const [question, lang] of [
    ['giờ làm gì tiếp', 'vi'], ['tắt tiếng giùm', 'vi'], ['clear là gì', 'vi'], ['thời tiết hôm nay', 'vi'], ['sudo rm -rf /', 'en'],
    ['cảm ơn pip', 'vi'], ['hello', 'en'], ['i typed histroy and it failed', 'en'], ['how do i write lang', 'en'], ['hepl', 'en'],
  ]) {
    const tutor = new PipTutorEngine()
    const answer = tutor.ask(question, lang)
    assert.ok(answer.lines.length > 0 && answer.lines.length <= 4, question)
    for (const { text } of answer.lines) assert.doesNotMatch(text, jargon, question)
    for (const { text } of tutor.observeTerminalExecution(question, true, lang).feedbackLines) assert.doesNotMatch(text, jargon, question)
  }
})

test('small talk is answered with words and offers no command', () => {
  const said = (question, lang) => {
    const { spoken, suggestedCommand } = new PipTutorEngine().ask(question, lang)
    assert.equal(suggestedCommand, null, question)
    return spoken
  }
  const one = (key, lang) => REPLIES[key].map(r => r[lang])
  assert.ok(one('say:thanks', 'vi').includes(said('cảm ơn pip nhiều nha', 'vi')))
  assert.ok(one('say:greeting', 'en').includes(said('hello pip', 'en')))
  assert.ok(one('say:goodbye', 'en').includes(said('bye pip', 'en')))
  assert.ok(one('miss:other_shell', 'en').includes(said('sudo rm -rf /', 'en')))
  assert.ok(one('miss:off_topic', 'vi').includes(said('thời tiết hôm nay', 'vi')))
  assert.equal(new PipTutorEngine().observeTerminalExecution('cảm ơn pip', true, 'vi').correction.suggestedCommand, null)
})
