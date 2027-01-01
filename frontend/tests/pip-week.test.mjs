import assert from 'node:assert/strict'
import test from 'node:test'
import { build } from 'esbuild'

// What PIP brings up by itself about studying: three questions after a session, what has come due, and how the week went.
const { outputFiles } = await build({
  stdin: {
    contents: `
      export * from './src/pip/diary/week';
      export * from './src/pip/room/reviewInvite';
      export * from './src/pip/room/studyEnd';
      export { buildQuizSession, countDue, emptyQuizState, lessonStandings, recordQuizAnswer } from './src/pip/quiz/quizDeck';
      export { loadQuizBank } from './src/pip/quiz/bankLoader';
      export { configureReadingStorage, getReadingProgress, lessonToRead, markLessonCompleted, markLessonOpened } from './src/pip/library/readingProgress';
    `,
    resolveDir: process.cwd(),
  },
  bundle: true, write: false, format: 'esm', splitting: false,
})
const stored = new Map()
globalThis.localStorage = { getItem: key => stored.get(key) ?? null, setItem: (key, value) => stored.set(key, value) }
globalThis.window = { localStorage: globalThis.localStorage }
const pip = await import('data:text/javascript;base64,' + Buffer.from(outputFiles[0].contents).toString('base64'))
const MIN = 60_000
const day = (date, minutes, lessons) => ({ day: date, nth: 1, away: 0, counts: {}, minutes, lessons, stage: null, end: 'happy' })
const card = (step, dueDay, lastDay) => ({ step, dueDay, lastDay })

test('a session ends with questions on the lessons read in it, and no others', () => {
  pip.configureReadingStorage(null)
  const now = Date.now()
  pip.markLessonOpened('python', 1, now - 90 * MIN)
  assert.equal(pip.studiedScope(25, now), null)
  // Opened a little before the clock was started.
  pip.markLessonOpened('python', 4, now - 30 * MIN)
  pip.markLessonOpened('python', 5, now - 5 * MIN)
  assert.deepEqual(pip.studiedScope(25, now), { lessons: [{ book: 'python', lesson: 5 }, { book: 'python', lesson: 4 }], count: 3, studied: true })
  for (const lang of ['vi', 'en']) for (let i = 0; i < 4; i++) {
    const line = pip.askAfterStudy([{ book: 'python', lesson: 5 }, { book: 'python', lesson: 4 }], lang, () => i / 4)
    assert.match(line, lang === 'vi' ? /Python bài 5 và 1 bài nữa/ : /Python lesson 5 and 1 more/)
    assert.ok(line.length <= 100, line)
  }
})

test('the three questions are on those lessons, however often they were asked before, and never on the notes', async () => {
  const bank = await pip.loadQuizBank()
  let state = pip.emptyQuizState()
  for (let slot = 0; slot < 10; slot++) state = pip.recordQuizAnswer(state, `python:5:${slot}`, true, '2027-01-02')
  const plan = pip.buildQuizSession({
    progress: pip.getReadingProgress(), bank, notes: { '2027-01-01': 'một dòng ghi chú đủ dài để hỏi lại' }, state, today: '2027-01-02',
    allowUpcoming: true, only: [{ book: 'python', lesson: 5 }, { book: 'cv', lesson: 9 }], limit: 3,
  })
  assert.equal(plan.cards.length, 3)
  for (const one of plan.cards) assert.ok(['python:5', 'cv:9'].includes(`${one.book}:${one.lesson}`), one.id)
})

test('the lesson to go on with is the one left open, or the next one not finished', () => {
  pip.configureReadingStorage(null)
  assert.equal(pip.lessonToRead(), null)
  pip.markLessonOpened('ai20k', 14)
  assert.deepEqual(pip.lessonToRead(), { book: 'ai20k', lesson: 14 })
  pip.markLessonCompleted('ai20k', 14)
  assert.deepEqual(pip.lessonToRead(), { book: 'ai20k', lesson: 16 })
})

test('a week runs from Monday to Sunday and is told on its Sunday, or on the days after', () => {
  assert.equal(pip.mondayOf('2027-01-02'), '2026-12-28')
  assert.equal(pip.mondayOf('2027-01-03'), '2026-12-28')
  assert.equal(pip.mondayOf('2027-01-04'), '2027-01-04')
  assert.equal(pip.weekToTell('2027-01-03'), '2026-12-28')
  assert.equal(pip.weekToTell('2027-01-02'), '2026-12-21')
  assert.equal(pip.weekToTell('2027-01-04'), '2026-12-28')
})

test('the week adds up the minutes and the lessons, and says which are firm and which are shaky', () => {
  const quiz = { version: 1, cards: {
    'python:4:0': card(2, '2027-01-09', '2027-01-02'), 'python:4:1': card(3, '2027-01-18', '2027-01-02'),
    'python:5:0': card(0, '2027-01-03', '2027-01-02'), 'python:5:1': card(1, '2027-01-03', '2027-01-02'),
    'cv:9:0': card(0, '2026-12-11', '2026-12-10'),
    'note:2027-01-01:aa': card(0, '2027-01-02', '2027-01-01'),
  } }
  const week = pip.studyWeek([day('2026-12-27', 50, ['cv:9']), day('2026-12-28', 25, ['python:4']), day('2027-01-02', 15, ['python:4', 'python:5'])], quiz, '2026-12-28')
  assert.equal(week.minutes, 40)
  assert.deepEqual(week.lessons, [{ book: 'python', lesson: 4 }, { book: 'python', lesson: 5 }])
  assert.deepEqual(week.firm, [{ book: 'python', lesson: 4 }])
  assert.deepEqual(week.shaky, [{ book: 'python', lesson: 5 }])
  for (const lang of ['vi', 'en']) for (let i = 0; i < 3; i++) {
    const lines = pip.weekWords(week, '2027-01-03', lang, () => i / 3)
    assert.equal(lines.length, 2)
    for (const line of lines) assert.ok(line.length <= 90 && !/[{}]/.test(line), line)
    assert.match(lines[1], lang === 'vi' ? /Python bài 5/ : /Python lesson 5/)
  }
  assert.equal(pip.countDue(quiz, '2027-01-02'), 2)
  assert.ok(pip.isIdle(pip.studyWeek([], pip.emptyQuizState(), '2026-12-28')))
})

test('what has come due is brought up once a day, and not while there is nothing', () => {
  const now = 1_000_000
  pip.reviewInviter.arrive(now)
  assert.equal(pip.reviewInviter.due(now), false)
  assert.equal(pip.reviewInviter.due(now + MIN), false)
  stored.set('softlab.pip.quiz.v1', JSON.stringify({ version: 1, cards: { 'python:4:0': card(1, '2026-01-02', '2026-01-01'), 'python:4:1': card(1, '2026-01-02', '2026-01-01') } }))
  // It looks once a minute.
  assert.equal(pip.reviewInviter.due(now + MIN + 1000), false)
  assert.equal(pip.reviewInviter.due(now + 3 * MIN), true)
  assert.match(pip.reviewInviter.lines('vi')[0], /2 câu/)
  assert.match(pip.reviewInviter.lines('en')[0], /2 questions/)
  pip.reviewInviter.asked(now + 3 * MIN)
  assert.equal(pip.reviewInviter.due(now + 60 * MIN), false)
  // What is kept is the day, not what was asked.
  assert.deepEqual(Object.keys(JSON.parse(stored.get('softlab.pip.review.v1'))), ['asked'])
  stored.set('softlab.pip.review.v1', 'not json')
  assert.equal(pip.reviewInviter.due(now + 90 * MIN), true)
})
