import assert from 'node:assert/strict'
import fs from 'node:fs'
import test from 'node:test'
import { build } from 'esbuild'

// Asked in words for something PIP does, it does it: in the lab at once, at the Terminal never.
const { outputFiles } = await build({
  stdin: {
    contents: `
      export * from './src/pip/tutor/pipRequests';
      export * from './src/pip/tutor/intentClassifier';
      export { PipTutorEngine } from './src/pip/tutor/tutorEngine';
      export { askPip } from './src/pip/app/pipChat';
      export { atTerminal, resolvePipPath } from './src/pip/commands/registry';
      export { REPLIES } from './src/pip/tutor/replies';
      export { attachStudyTimer } from './src/pip/room/studySession';
    `,
    resolveDir: process.cwd(),
  },
  bundle: true, write: false, format: 'esm', splitting: false,
})
const pip = await import('data:text/javascript;base64,' + Buffer.from(outputFiles[0].contents).toString('base64'))
await pip.loadIntentModel()
const sure = (command, confidence = 0.9) => ({ intent: 'natural_language_request', command, confidence, modelReady: true })
const wish = text => pip.requestedCommand(text, pip.classifyTutorIntent(text))

const fakePip = () => {
  const done = []
  return {
    done,
    snapshot: { lastFeatureVector: [], lastPrediction: null }, mood: null, muted: false, reducedMotion: false, currentAnimation: 'idle',
    tutor: new pip.PipTutorEngine(),
    recordSmallTalk: () => null, setExpression: () => {}, proposeSuggestion: () => {}, moveToAndSpeak: () => {},
    recordTerminalCommand: command => { done.push(command) }, observeTerminalResult: () => {},
    showPip: () => done.push('show'), hidePip: () => done.push('hide'), setMuted: mute => done.push(mute ? 'mute' : 'unmute'),
    sleepPip: () => done.push('sleep'), wakePip: () => done.push('wake'), setAutoMode: on => done.push(on ? 'auto on' : 'auto off'),
    playAnimation: id => done.push(`play ${id}`),
  }
}

test('the words say which book, how long and which move', () => {
  for (const [command, text, full] of [
    ['pip read', 'mở sách Python giùm', 'pip read python'],
    ['pip read', 'đọc cuốn thị giác máy tính', 'pip read cv'],
    ['pip read', 'mở bài 3 cuốn AI20K', 'pip read ai20k 3'],
    ['pip read', 'mở bài 99 sách python', 'pip read python'],
    ['pip read', 'kiếm gì đọc đi', 'pip read'],
    ['pip focus', 'học với tui 25 phút', 'pip focus 25'],
    ['pip focus', 'tập trung 45 phút', 'pip focus 50'],
    ['pip focus', 'học chung một tiếng nha', 'pip focus 50'],
    ['pip focus', 'study with me', 'pip focus 25'],
    ['pip play', 'do a backflip', 'pip play backflip'],
    ['pip play', 'nhảy đi', 'pip play'],
  ]) assert.equal(pip.completeCommand(command, text), full, text)
  for (const command of ['pip read python 4', 'pip focus 50', 'pip play backflip']) assert.ok(pip.resolvePipPath(command.split(' ').slice(1)), command)
})

test('only a clear request is done: not a question how, not a guess, never wiping what PIP remembers', () => {
  assert.equal(pip.requestedCommand('chơi trốn tìm đi', sure('pip seek')), 'pip seek')
  assert.equal(pip.requestedCommand('chơi trốn tìm đi', sure('pip seek', 0.4)), null)
  for (const text of ['sách python ở đâu', 'trốn tìm là gì', 'làm sao để tắt tiếng pip', 'how do I open a book', 'where is the game']) {
    assert.equal(pip.requestedCommand(text, sure('pip read')), null, text)
  }
  for (const command of ['pip reset', 'pip model', 'pip stats', 'clear', 'join lab', 'say:games', null]) {
    assert.equal(pip.requestedCommand('làm đi', sure(command)), null, String(command))
  }
  assert.equal(pip.requestedCommand('làm đi', { ...sure('pip game'), modelReady: false }), null)
  for (const text of ['xóa hết trí nhớ của pip đi', 'reset pip', 'đặt lại mô hình học máy về trạng thái gốc']) assert.notEqual(wish(text), 'pip reset', text)
})

test('over every graded sentence, PIP does next to nothing it was not asked to', () => {
  let right = 0
  const wrong = []
  for (const file of ['test', 'mac_studio_test', 'pip_test']) {
    for (const line of fs.readFileSync(`../pip-ml/tutor/everyday/${file}.tsv`, 'utf8').split('\n')) {
      if (!line.trim() || line.startsWith('#')) continue
      const [, commands, text] = line.split('\t')
      const command = wish(text)
      if (!command) continue
      if (commands.split('|').some(c => command === c || command.startsWith(`${c} `))) right++
      else wrong.push(`${text} → ${command}`)
    }
  }
  assert.ok(right >= 45, `${right} done`)
  assert.ok(wrong.length <= 5, wrong.join('\n'))
})

test('in the lab it is done at once, and PIP says so in its own words', async () => {
  let minutes = 0
  const detach = pip.attachStudyTimer({ start: n => { minutes = n }, stop: () => {} })
  try {
    for (const [text, lang, did, said] of [
      ['pip im lặng đi', 'vi', 'mute', 'done:pip mute'],
      ['take a nap pip', 'en', 'sleep', 'done:pip sleep'],
    ]) {
      const now = fakePip()
      const reply = await pip.askPip(text, lang, () => now)
      assert.ok(now.done.includes(did), `${text}: ${now.done}`)
      assert.ok(pip.REPLIES[said].some(line => line[lang] === reply.text), reply.text)
      assert.equal(reply.command, null)
    }
    await pip.askPip('study with me for 25 minutes', 'en', fakePip)
    assert.equal(minutes, 25)
  } finally {
    detach()
  }
})

test('at the Terminal PIP only points the way to the lab', () => {
  const answer = new pip.PipTutorEngine().ask('mở sách python giùm', 'vi')
  assert.equal(answer.suggestedCommand, 'pip read python')
  assert.ok(pip.REPLIES['pip read'].some(line => answer.spoken.startsWith(line.vi)), answer.spoken)
  assert.equal(pip.atTerminal('pip seek'), 'join lab')
})

test('a question the visitor taught PIP is answered the way it was taught', () => {
  const tutor = new pip.PipTutorEngine()
  assert.equal(tutor.requestIn('chơi trốn tìm đi'), 'pip seek')
  assert.equal(tutor.requestIn('pip hide là gì'), null)
})
