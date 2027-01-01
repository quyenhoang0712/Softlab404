import assert from 'node:assert/strict'
import fs from 'node:fs'
import test from 'node:test'
import { build } from 'esbuild'
import { falseAlarms, gradeFollowUps, loadReader } from '../scripts/eval-follow-ups.mjs'

// What is said right after something else: 'bài kế đi', 'ván nữa', 'giải thích lại coi'.
const followUp = await loadReader()
const FOLLOW_UPS = '../pip-ml/tutor/follow_ups'
const read = { kind: 'done', command: 'pip read python 4' }

test('most sentences that lean on the one before are read with it, and hardly one is taken for something else', () => {
  const graded = gradeFollowUps(followUp, `${FOLLOW_UPS}/test.tsv`)
  assert.ok(graded.right / graded.leaning >= 0.88, graded.misses.join('\n'))
  assert.ok(graded.mistaken <= 3, graded.misses.join('\n'))
  assert.ok(graded.leftAlone / graded.alone >= 0.9, graded.misses.join('\n'))
  const known = gradeFollowUps(followUp, `${FOLLOW_UPS}/dev.tsv`)
  assert.ok(known.right / known.leaning >= 0.92, known.misses.join('\n'))
})

test('a question of its own is rarely taken for a follow-up, whatever was done before', () => {
  for (const { after, all, taken } of falseAlarms(followUp)) assert.ok(taken.length / all <= 0.08, `after '${after}': ${taken.map(t => t.join(' → ')).join('\n')}`)
})

test('the lessons of a book have gaps and ends', () => {
  const after = (text, command) => followUp(text, [{ kind: 'done', command }])
  assert.deepEqual(after('bài kế đi', 'pip read ai20k 14'), { kind: 'do', command: 'pip read ai20k 16' })
  assert.equal(after('bài kế đi', 'pip read python 26'), null)
  assert.equal(after('bài trước', 'pip read python 1'), null)
  assert.equal(after('bài 15 đi', 'pip read ai20k'), null)
})

test('books spoken of after a game are the ones read last, and with nothing said before only a request counts', () => {
  const game = { kind: 'done', command: 'pip game' }
  assert.deepEqual(followUp('bài kế đi', [game], read), { kind: 'do', command: 'pip read python 5' })
  assert.deepEqual(followUp('ván nữa', [game], read), { kind: 'do', command: 'pip game' })
  assert.deepEqual(followUp('tiếp đi', [], read), { kind: 'do', command: 'pip read python 5' })
  assert.equal(followUp('tiếp đi', []), null)
})

test('a study session with a lesson offered: yes opens it, a length changes the clock', () => {
  const topics = [{ kind: 'offer', command: 'pip read python 5' }, { kind: 'done', command: 'pip focus 25' }]
  for (const [text, want] of [
    ['ừ', { kind: 'do', command: 'pip read python 5' }],
    ['mở đi', { kind: 'do', command: 'pip read python 5' }],
    ['50 phút đi', { kind: 'do', command: 'pip focus 50' }],
    ['bài 3 đi', { kind: 'do', command: 'pip read python 3' }],
    ['thôi khỏi', { kind: 'drop' }],
  ]) assert.deepEqual(followUp(text, topics), want, text)
})

// --- the whole conversation, as PIP's app holds it
const { outputFiles } = await build({
  stdin: {
    contents: `
      export { askPip } from './src/pip/app/pipChat';
      export { PipTutorEngine } from './src/pip/tutor/tutorEngine';
      export { loadIntentModel, loadFollowModel } from './src/pip/tutor/intentClassifier';
      export { REPLIES } from './src/pip/tutor/replies';
      export { setLoadedBookLibrary } from './src/pip/library/libraryLoader';
      export { seedLibraryRuntime } from './src/pip/library/libraryRuntime';
      export { attachBookRoom } from './src/pip/library/bookChannel';
      export { attachStudyTimer, setStudying } from './src/pip/room/studySession';
      export { configureReadingStorage, markLessonOpened, markLessonCompleted } from './src/pip/library/readingProgress';
    `,
    resolveDir: process.cwd(),
  },
  bundle: true, write: false, format: 'esm', splitting: false,
})
const pip = await import('data:text/javascript;base64,' + Buffer.from(outputFiles[0].contents).toString('base64'))
await Promise.all([pip.loadIntentModel(), pip.loadFollowModel()])
const CONTENT = 'src/shared/content'
pip.setLoadedBookLibrary(pip.seedLibraryRuntime(Object.fromEntries(['ai20k', 'python', 'cv'].flatMap(book =>
  fs.readdirSync(`${CONTENT}/${book}`).filter(file => file.endsWith('.md')).map(file => [`/${CONTENT}/${book}/${file}`, fs.readFileSync(`${CONTENT}/${book}/${file}`, 'utf8')])))))

const talker = () => {
  const now = {
    snapshot: { lastFeatureVector: [], lastPrediction: null }, mood: null, muted: false, reducedMotion: false, currentAnimation: 'idle',
    tutor: new pip.PipTutorEngine(),
    recordSmallTalk: () => null, setExpression: () => {}, proposeSuggestion: () => {}, moveToAndSpeak: () => {},
    recordTerminalCommand: () => {}, observeTerminalResult: () => {}, showPip: () => {}, playAnimation: () => {}, setMuted: () => {},
  }
  return (text, offered) => pip.askPip(text, 'vi', () => now, offered)
}

test('a conversation about books goes on where it was, and where they have read to since', async () => {
  pip.configureReadingStorage(null)
  const opened = []
  const detach = pip.attachBookRoom({ openBook: ({ bookId, day }) => opened.push(`${bookId} ${day}`) })
  try {
    const say = talker()
    await say('mở sách python')
    await say('bài 3 đi')
    await say('bài kế đi')
    // They read on to lesson 6 in the book.
    pip.markLessonOpened('python', 6, Date.now() + 5)
    await say('bài kế đi')
    await say('đổi qua cuốn cv đi')
    assert.deepEqual(opened, ['python null', 'python 3', 'python 4', 'python 7', 'cv null'])
  } finally {
    detach()
    pip.configureReadingStorage(undefined)
  }
})

test('asked to say it again, or to explain, PIP stays on the same subject', async () => {
  const say = talker()
  const first = await say('generator trong python là gì')
  assert.match(first.command, /^pip read python \d+$/)
  const again = await say('nhắc lại coi')
  assert.equal(again.text, first.text)
  const more = await say('giải thích rõ hơn đi')
  assert.notEqual(more.text, first.text)
  assert.equal(more.command, first.command)
  assert.ok(pip.REPLIES['book:more'].some(line => more.text.startsWith(line.vi)), more.text)
  const third = await say('vẫn chưa hiểu')
  assert.notEqual(third.text.split('\n')[1], more.text.split('\n')[1])
  const other = await say('còn decorator thì sao')
  assert.notEqual(other.text, first.text)
})

test('what PIP offers on the screen takes a plain yes or no', async () => {
  const no = await talker()('thôi', 'pip game')
  assert.ok(pip.REPLIES['say:dropped'].some(line => line.vi === no.text), no.text)
  const nothing = await talker()('ừ')
  assert.ok(!pip.REPLIES['say:dropped'].some(line => line.vi === nothing.text))
})

test('study with me: the clock starts, the lesson left unfinished is offered, and another length changes the clock', async () => {
  pip.configureReadingStorage(null)
  const clock = []
  let minutes = 25
  const detach = pip.attachStudyTimer({ start: n => { clock.push(n); minutes = n; pip.setStudying(true) }, stop: () => { clock.push('stop'); pip.setStudying(false) }, minutes: () => minutes })
  const opened = []
  const detachRoom = pip.attachBookRoom({ openBook: ({ bookId, day }) => opened.push(`${bookId} ${day}`) })
  try {
    pip.markLessonOpened('cv', 9)
    pip.markLessonCompleted('cv', 9)
    const say = talker()
    const started = await say('học với tui 25 phút đi')
    assert.equal(started.command, 'pip read cv 10')
    assert.match(started.text, /bài 10/)
    await say('đổi thành 50 phút đi')
    await say('bài 12 đi')
    assert.deepEqual(opened, ['cv 12'])
    await say('pip focus 50')
    await say('thôi nghỉ đi')
    assert.deepEqual(clock, [25, 50, 'stop'])
  } finally {
    pip.setStudying(false)
    detach()
    detachRoom()
    pip.configureReadingStorage(undefined)
  }
})
