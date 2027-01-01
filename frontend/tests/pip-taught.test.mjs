import assert from 'node:assert/strict'
import fs from 'node:fs'
import test from 'node:test'
import { build } from 'esbuild'

const store = new Map()
globalThis.window = {
  localStorage: { getItem: k => store.get(k) ?? null, setItem: (k, v) => store.set(k, v), removeItem: k => store.delete(k) },
  setTimeout, clearTimeout, setInterval, clearInterval, addEventListener() {}, removeEventListener() {},
}

const { outputFiles } = await build({
  stdin: {
    contents: `
      export * from './src/pip/tutor/taughtQuestions';
      export * from './src/pip/tutor/meanings';
      export * from './src/pip/app/pipChat';
      export { PipTutorEngine } from './src/pip/tutor/tutorEngine';
      export { REPLIES } from './src/pip/tutor/replies';
      export { HOW_TO } from './src/pip/room/howToData';
      export { seedLibraryRuntime } from './src/pip/library/libraryRuntime';
      export { setLoadedBookLibrary } from './src/pip/library/libraryLoader';
      export { loadIntentModel } from './src/pip/tutor/intentClassifier';
    `,
    resolveDir: process.cwd(),
  },
  bundle: true, write: false, format: 'esm', platform: 'node', loader: { '.json': 'json' },
})
const pip = await import(`data:text/javascript;base64,${Buffer.from(outputFiles[0].contents).toString('base64')}`)

const files = {}
for (const book of ['ai20k', 'python', 'cv']) {
  for (const file of fs.readdirSync(`src/shared/content/${book}`).filter(f => f.endsWith('.md'))) {
    files[`/src/shared/content/${book}/${file}`] = fs.readFileSync(`src/shared/content/${book}/${file}`, 'utf8')
  }
}
pip.setLoadedBookLibrary(pip.seedLibraryRuntime(files))
await pip.loadIntentModel()

const visitor = tutor => ({
  snapshot: { lastFeatureVector: [], lastPrediction: null }, mood: null, muted: false,
  tutor, recordSmallTalk: () => null, setExpression() {}, recordTerminalCommand() {}, observeTerminalResult() {},
})
const meaningOf = (tutor, question) => tutor.ask(question, 'vi').meaning

test('the same question is known again however it is typed, and another one is not taken for it', () => {
  const alike = [
    ['cục đen đen trên bàn là gì', 'cuc den den tren ban la cai gi vay'],
    ['cục đen đen trên bàn là gì', 'PIP ơi cho tui hỏi cục đen đen trên bàn dùng sao?'],
    ['làm sao để web hết ồn', 'web ồn quá làm sao hết'],
    ['how do I make it stop blinking', 'can you make it stop blinking please'],
    ['mình muốn học kubernetes', 'muon hoc kubernets'],
  ]
  for (const [one, other] of alike) assert.ok(pip.likeness(one, other) >= 0.7, `${one} / ${other}: ${pip.likeness(one, other)}`)
  const apart = [
    ['bật đèn trong phòng', 'tắt đèn trong phòng'],
    ['turn the big light on', 'turn the big light off'],
    ['bài 12 nói về gì', 'bài 13 nói về gì'],
    ['cái bàn màu gì', 'bạn màu gì'],
    ['cục đen đen trên bàn là gì', 'cục trắng trắng trên kệ là gì'],
    ['mình muốn học kubernetes', 'mình muốn học guitar'],
    ['thêm nhạc vô đâu', 'xoá nhạc ở đâu'],
  ]
  for (const [one, other] of apart) assert.ok(pip.likeness(one, other) < 0.7, `${one} / ${other}: ${pip.likeness(one, other)}`)
})

test('PIP told what was meant answers that, the same question and one like it, and says it was taught', () => {
  const tutor = new pip.PipTutorEngine()
  const question = 'cục đen đen phát ra tiếng là gì'
  assert.notEqual(meaningOf(tutor, question), 'thing:speakers')
  tutor.taught.teach(question, 'thing:speakers', tutor.asked?.meaning ?? null)
  for (const again of [question, 'cuc den den phat ra tieng la gi', 'PIP ơi cục đen đen phát ra tiếng dùng sao']) {
    const answer = tutor.ask(again, 'vi')
    assert.equal(answer.meaning, 'thing:speakers', again)
    assert.ok(pip.REPLIES['taught:recall'].some(line => line.vi === answer.lines[0].text), answer.lines[0].text)
    assert.equal(answer.lines[1].text, pip.HOW_TO.speakers.what[0])
  }
  // What it was not taught, it answers as before.
  const fresh = new pip.PipTutorEngine()
  for (const other of ['RAG là gì?', 'Luyện gõ 10 ngón ở đâu?', 'cái loa dùng sao', 'làm sao vào phòng 01', 'mâm đĩa than dùng sao']) {
    assert.equal(meaningOf(tutor, other), meaningOf(fresh, other), other)
  }
})

test('a question that names a thing in the room is about that thing, unless PIP was told it is not', () => {
  const tutor = new pip.PipTutorEngine()
  tutor.taught.teach('đèn bàn màu vàng bật sao', 'thing:bench-lamp', 'thing:clock')
  assert.match(meaningOf(tutor, 'đèn bàn màu vàng bật sao nè'), /^thing:bench-lamp/)
  assert.match(meaningOf(tutor, 'đèn bàn nhỏ màu vàng bật sao'), /^thing:lighting_lamp/)
  const first = meaningOf(new pip.PipTutorEngine(), 'đèn bàn nhỏ màu vàng bật sao')
  tutor.taught.teach('đèn bàn màu vàng bật sao', 'thing:bench-lamp', first)
  tutor.taught.forget('đèn bàn màu vàng bật sao')
  tutor.taught.teach('đèn bàn màu vàng bật sao', 'thing:bench-lamp', first)
  assert.equal(meaningOf(tutor, 'đèn bàn nhỏ màu vàng bật sao'), 'thing:bench-lamp')
})

test('told that it was wrong, and not what was meant, PIP does not give the same answer again', () => {
  const tutor = new pip.PipTutorEngine()
  const first = meaningOf(tutor, 'mâm đĩa than dùng sao')
  assert.equal(first, 'thing:turntable')
  tutor.taught.teach('mâm đĩa than dùng sao', null, first)
  assert.equal(meaningOf(tutor, 'mâm đĩa than dùng sao'), null)
  tutor.taught.forget('mâm đĩa than dùng sao')
  assert.equal(meaningOf(tutor, 'mâm đĩa than dùng sao'), first)
})

test('every meaning can be read back, named and answered in both languages', () => {
  const tutor = new pip.PipTutorEngine()
  const all = [...Object.keys(pip.HOW_TO).map(id => `thing:${id}`), 'thing:turntable:0', 'lesson:ai20k:1', 'lesson:python:1', 'lesson:cv:1', 'command:join lab', 'command:lang en']
  for (const meaning of all) {
    for (const lang of ['vi', 'en']) {
      assert.ok(pip.nameMeaning(meaning, lang), meaning)
      assert.ok(tutor.answerMeaning(meaning, 'cái này là gì', lang).lines.length > 0, meaning)
    }
  }
  for (const gone of ['thing:hidden_archive', 'thing:nothing', 'thing:turntable:99', 'thing:constructor', 'lesson:ai20k:999', 'lesson:novel:1', 'command:rm', 'command:say', 'say:love', '']) {
    assert.equal(pip.readMeaning(gone), null, gone)
  }
})

test('PIP’s guesses hold what was meant', () => {
  const tutor = new pip.PipTutorEngine()
  const meant = [
    ['chỗ nào nghe spotify được', 'thing:turntable'],
    ['cái robot có mấy khớp kia kìa', 'thing:robot-arm'],
    ['mỏi mắt quá, chỉnh độ sáng ở đâu', 'thing:lighting_lamp'],
    ['đổi sang tiếng anh', 'command:lang en'],
    ['where is the vinyl', 'thing:turntable'],
  ]
  for (const [question, meaning] of meant) assert.ok(tutor.guess(question, null).includes(meaning), `${question}: ${tutor.guess(question, null)}`)
  for (const [question, meaning] of meant) assert.ok(!tutor.guess(question, meaning).includes(meaning))
  assert.deepEqual(tutor.guess('asdf qwer', null), [])
  // A word it was taught counts from then on.
  assert.ok(!tutor.guess('cái hũ kêu rè rè', null).includes('thing:speakers'))
  tutor.taught.teach('hũ kêu rè rè để làm gì', 'thing:speakers', null)
  assert.equal(tutor.guess('cái hũ kêu rè rè', null)[0], 'thing:speakers')
})

test('the talk: not quite, which one, got it; and then it knows', async () => {
  const tutor = new pip.PipTutorEngine()
  const me = visitor(tutor)
  const first = await pip.askPip('mâm đĩa than dùng sao', 'vi', () => me)
  assert.deepEqual(first.asks, { kind: 'right', asked: { question: 'mâm đĩa than dùng sao', meaning: 'thing:turntable' } })
  assert.equal(pip.answerWasRight(first.asks.asked, 'vi', me).asks, null)
  assert.deepEqual(tutor.taught.list(), [], 'a right answer leaves nothing to remember')

  const wrong = pip.answerWasWrong(first.asks.asked, 'vi', me)
  assert.equal(wrong.asks.kind, 'which')
  assert.ok(wrong.asks.guesses.length > 0 && wrong.asks.guesses.every(({ name, meaning }) => name && meaning !== 'thing:turntable'))
  const learned = pip.teachPip(wrong.asks.asked, 'thing:speakers', 'vi', me)
  assert.ok(learned.text.includes(pip.HOW_TO.speakers.what[0]), learned.text)
  assert.equal((await pip.askPip('mam dia than dung sao', 'vi', () => me)).asks.asked.meaning, 'thing:speakers')

  const book = pip.teachPip({ question: 'dạy tui cái vụ cắt khúc', meaning: null }, 'lesson:ai20k:1', 'vi', me)
  assert.equal(book.command, 'pip read ai20k 1')
  assert.ok(!book.text.includes('pip read'), book.text)
  // Small talk, commands and moves ask for nothing back.
  for (const other of ['chào PIP', 'hôm nay PIP thế nào', 'cảm ơn nha', 'pip status', 'pip play dance']) assert.equal((await pip.askPip(other, 'vi', () => me).catch(() => ({ asks: null }))).asks, null, other)
})

test('a question put another way teaches PIP the first one too, once, and only when told so', async () => {
  const tutor = new pip.PipTutorEngine()
  const me = visitor(tutor)
  const missed = 'làm sao cho web hết ồn'
  const first = await pip.askPip(missed, 'vi', () => me)
  assert.equal(first.asks.asked.meaning, 'say:contact', 'small talk it is not')
  const which = pip.answerWasWrong(first.asks.asked, 'vi', me)
  assert.ok(which.asks?.guesses.every(({ meaning }) => pip.readMeaning(meaning)))
  pip.teachPip(first.asks.asked, null, 'vi', me)
  assert.equal(meaningOf(tutor, missed), null)
  const { asks } = await pip.askPip('cái loa dùng sao', 'vi', () => me)
  const back = pip.answerWasRight(asks.asked, 'vi', me)
  assert.deepEqual(back.asks, { kind: 'same', missed, meaning: 'thing:speakers' })
  assert.ok(back.text.includes(missed))
  assert.equal(tutor.taught.list()[0].meaning, null)
  pip.teachPipSame(missed, 'thing:speakers', 'vi', me)
  assert.equal(meaningOf(tutor, missed), 'thing:speakers')
  assert.equal(pip.answerWasRight(asks.asked, 'vi', me).asks, null)
  // Long after, the next question is another matter.
  tutor.taught.noteMissed('abc', 0)
  assert.equal(tutor.taught.takeMissed('def', 6 * 60_000), null)
})

test('what PIP was taught is saved, and read back without what is broken or gone', () => {
  const tutor = new pip.PipTutorEngine()
  tutor.taught.teach('cục đen đen', 'thing:speakers', null, 5)
  tutor.taught.teach('cái gì kia', null, 'thing:clock', 6)
  const saved = JSON.parse(JSON.stringify(tutor.exportState()))
  const back = new pip.PipTutorEngine()
  back.importState(saved)
  assert.deepEqual(back.taught.list(), tutor.taught.list())
  back.importState({ ...saved, taught: [null, 3, { question: '' }, { question: 'a', meaning: 'thing:gone', at: 1 }, { question: 'b', meaning: 'thing:clock' }, { question: 'c', meaning: 'thing:clock', not: 7, at: 2 }] })
  assert.deepEqual(back.taught.list(), [{ question: 'c', meaning: 'thing:clock', not: null, at: 2 }])
  // Saved before PIP could be taught.
  new pip.PipTutorEngine().importState({ ...saved, taught: undefined })
  back.reset()
  assert.deepEqual(back.taught.list(), [])
  for (let i = 0; i < 260; i++) tutor.taught.teach(`câu số ${i}`, 'thing:clock', null, i)
  assert.equal(tutor.taught.list().length, 200)
  assert.equal(tutor.taught.list()[0].question, 'câu số 259')
})

test('everything PIP says while it learns fits its box, in both languages', () => {
  for (const [key, lines] of Object.entries(pip.REPLIES).filter(([key]) => key.startsWith('taught:'))) {
    assert.ok(lines.length >= 3, key)
    for (const line of lines) for (const text of [line.vi, line.en]) assert.ok(text && text.length <= 80, `${key}: ${text}`)
  }
})
