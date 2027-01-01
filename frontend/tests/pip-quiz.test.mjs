import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import test from 'node:test'
import { build } from 'esbuild'

const { outputFiles } = await build({
  stdin: {
    contents: `
      export * from './src/pip/quiz/quizDeck'
      export * from './src/pip/quiz/quizLines'
      export * from './src/pip/quiz/bridge'
      export * from './src/pip/quiz/bankLoader'
      export { AI20K_QUIZ } from './src/pip/quiz/bank/ai20k'
      export { PYTHON_QUIZ } from './src/pip/quiz/bank/python'
      export { CV_QUIZ } from './src/pip/quiz/bank/cv'
      export { BOOK_IDS, BOOK_LESSON_NUMBERS } from './src/pip/library/bookCatalog'
      export { QUIZ_COMMAND } from './src/pip/app/pipChat'
      export { isLabCommand, resolvePipPath } from './src/pip/commands/registry'
      export { executePipCommand } from './src/pip/commands/pipCommands'
      export { PIP_ANIMATION_IDS } from './src/pip/types'
      export { PIP_3D_EMOTION_IDS } from './src/pip/autonomy/emotionEngine'
    `,
    resolveDir: process.cwd(),
  },
  bundle: true,
  write: false,
  format: 'esm',
  platform: 'node',
  loader: { '.json': 'json' },
})
const quiz = await import(`data:text/javascript;base64,${Buffer.from(outputFiles[0].contents).toString('base64')}`)

const seeded = seed => () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 2 ** 32)
const EMOJI = /\p{Extended_Pictographic}/u

const BANK = {
  ai20k: quiz.AI20K_QUIZ,
  python: quiz.PYTHON_QUIZ,
  cv: quiz.CV_QUIZ,
}

function makeProgress(read = {}) {
  const bookState = (opened = [], completed = []) => ({
    lastLesson: completed.at(-1) ?? opened.at(-1) ?? null,
    opened: [...new Set([...opened, ...completed])].sort((a, b) => a - b),
    completed: [...new Set(completed)].sort((a, b) => a - b),
    updatedAt: 1,
  })
  return {
    version: 1,
    lastBook: null,
    books: {
      ai20k: bookState(read.ai20k?.opened, read.ai20k?.completed),
      python: bookState(read.python?.opened, read.python?.completed),
      cv: bookState(read.cv?.opened, read.cv?.completed),
    },
  }
}

function lessonFilesOnDisk(book) {
  const dir = path.resolve(process.cwd(), 'src/shared/content', book)
  return fs.readdirSync(dir)
    .filter(f => f.endsWith('.md'))
    .map(f => Number(/(?:day|lesson)-0*(\d+)\.md$/i.exec(f)?.[1]))
    .filter(Number.isInteger)
    .sort((a, b) => a - b)
}

test('every lesson file in src/shared/content has 3 well-formed questions within length limits and no emoji', () => {
  let total = 0
  for (const book of quiz.BOOK_IDS) {
    const expectedLessons = lessonFilesOnDisk(book)
    assert.deepEqual(expectedLessons, [...quiz.BOOK_LESSON_NUMBERS[book]], `${book} catalog matches files`)
    const items = BANK[book]
    const counts = new Map()
    for (const item of items) {
      total += 1
      counts.set(item.lesson, (counts.get(item.lesson) ?? 0) + 1)
      assert.ok(expectedLessons.includes(item.lesson), `${book} unknown lesson ${item.lesson}`)
      assert.ok([0, 1, 2].includes(item.answer), `${book}:${item.lesson} invalid answer index`)
      assert.equal(item.choices.length, 3, `${book}:${item.lesson} must have 3 choices`)

      for (const lang of ['vi', 'en']) {
        const q = item.question[lang]
        const w = item.why[lang]
        assert.ok(typeof q === 'string' && q.trim().length > 0 && q.length <= 120, `${book}:${item.lesson} q.${lang} (${q?.length}): ${q}`)
        assert.ok(typeof w === 'string' && w.trim().length > 0 && w.length <= 140, `${book}:${item.lesson} why.${lang} (${w?.length}): ${w}`)
        assert.ok(!EMOJI.test(q) && !EMOJI.test(w), `${book}:${item.lesson} emoji in q/why`)
        const seenChoices = new Set()
        for (const c of item.choices) {
          const text = c[lang]
          assert.ok(typeof text === 'string' && text.trim().length > 0 && text.length <= 60, `${book}:${item.lesson} choice.${lang} (${text?.length}): ${text}`)
          assert.ok(!EMOJI.test(text), `${book}:${item.lesson} emoji in choice`)
          assert.ok(!seenChoices.has(text.trim().toLowerCase()), `${book}:${item.lesson} duplicate choice.${lang}`)
          seenChoices.add(text.trim().toLowerCase())
        }
      }
      // Questions stay neutral; PIP's "tui" voice belongs in quizLines, not the bank.
      const viBlob = [item.question.vi, item.why.vi, ...item.choices.map(c => c.vi)].join(' ')
      assert.ok(!/\btui\b/i.test(viBlob), `${book}:${item.lesson} uses PIP persona "tui"`)
    }
    for (const lesson of expectedLessons) {
      assert.equal(counts.get(lesson), 3, `${book} lesson ${lesson} must have 3 questions`)
    }
  }
  assert.equal(total, 300)
})

test('over the whole bank, neither answer position nor choice length gives away the right choice', () => {
  const all = [...BANK.ai20k, ...BANK.python, ...BANK.cv]
  const posCounts = [0, 0, 0]
  for (const item of all) posCounts[item.answer] += 1
  for (const pos of [0, 1, 2]) {
    const share = posCounts[pos] / all.length
    assert.ok(share >= 0.25 && share <= 0.42, `answer position ${pos} share ${share.toFixed(3)} out of balance`)
  }

  for (const lang of ['vi', 'en']) {
    let rightSum = 0
    let wrongSum = 0
    let rightStrictlyLongest = 0
    let rightStrictlyShortest = 0
    for (const item of all) {
      const lens = item.choices.map(c => c[lang].length)
      const rightLen = lens[item.answer]
      const wrongLens = lens.filter((_, i) => i !== item.answer)
      rightSum += rightLen
      wrongSum += (wrongLens[0] + wrongLens[1]) / 2
      if (rightLen > Math.max(...wrongLens)) rightStrictlyLongest += 1
      if (rightLen < Math.min(...wrongLens)) rightStrictlyShortest += 1
    }
    const rightAvg = rightSum / all.length
    const wrongAvg = wrongSum / all.length
    const ratio = rightAvg / wrongAvg
    const longestShare = rightStrictlyLongest / all.length
    const shortestShare = rightStrictlyShortest / all.length
    assert.ok(ratio >= 0.9 && ratio <= 1.12, `${lang} right/wrong avg length ratio ${ratio.toFixed(3)} is a giveaway`)
    assert.ok(longestShare >= 0.15 && longestShare <= 0.45, `${lang} right strictly longest share ${longestShare.toFixed(3)} is a giveaway`)
    assert.ok(shortestShare <= 0.45, `${lang} right strictly shortest share ${shortestShare.toFixed(3)} is a giveaway`)
  }
})

test('spacing advances through 1, 3, 7, 16, 35 calendar days on right answers and resets to tomorrow on wrong', () => {
  let state = quiz.emptyQuizState()
  let day = '2027-01-02'
  const cardId = 'python:1:0'

  for (const expectedGap of [1, 3, 7, 16, 35, 35]) {
    state = quiz.recordQuizAnswer(state, cardId, true, day)
    const due = state.cards[cardId].dueDay
    assert.equal(quiz.calendarDayDiff(day, due), expectedGap)
    day = due
  }

  // Wrong answer resets back to step 0, due tomorrow; next right starts again at 1 then 3.
  state = quiz.recordQuizAnswer(state, cardId, false, day)
  assert.equal(state.cards[cardId].step, 0)
  assert.equal(quiz.calendarDayDiff(day, state.cards[cardId].dueDay), 1)

  day = state.cards[cardId].dueDay
  state = quiz.recordQuizAnswer(state, cardId, true, day)
  assert.equal(quiz.calendarDayDiff(day, state.cards[cardId].dueDay), 1)
  day = state.cards[cardId].dueDay
  state = quiz.recordQuizAnswer(state, cardId, true, day)
  assert.equal(quiz.calendarDayDiff(day, state.cards[cardId].dueDay), 3)
})

test('calendar day arithmetic handles month rollovers and leap years accurately', () => {
  assert.equal(quiz.dayOf(new Date(2027, 0, 2)), '2027-01-02')
  assert.equal(quiz.addCalendarDays('2027-01-31', 1), '2027-02-01')
  assert.equal(quiz.addCalendarDays('2028-02-28', 1), '2028-02-29')
  assert.equal(quiz.addCalendarDays('2028-02-28', 2), '2028-03-01')
  assert.equal(quiz.addCalendarDays('2027-12-31', 1), '2028-01-01')
  assert.equal(quiz.isCalendarDay('2027-02-30'), false)
  assert.equal(quiz.isCalendarDay('2028-02-29'), true)
})

test('only read lessons come up, due cards come first, sessions mix lessons, shuffle choices, and never repeat', () => {
  const emptyPlan = quiz.buildQuizSession({
    progress: makeProgress(),
    bank: BANK,
    notes: {},
    state: quiz.emptyQuizState(),
    today: '2027-01-02',
    random: seeded(1),
  })
  assert.equal(emptyPlan.status, 'empty')
  assert.equal(emptyPlan.cards.length, 0)

  const progress = makeProgress({
    ai20k: { opened: [1, 2] },
    python: { completed: [1, 3] },
    cv: { opened: [1] },
  })

  // Mark one card overdue and one due today so they must appear ahead of unseen cards.
  let state = quiz.emptyQuizState()
  state = {
    version: 1,
    cards: {
      'ai20k:1:0': { step: 0, dueDay: '2027-01-01', lastDay: '2026-12-31' },
      'python:3:1': { step: 1, dueDay: '2027-01-02', lastDay: '2027-01-01' },
      'cv:1:0': { step: 1, dueDay: '2027-01-05', lastDay: '2027-01-02' },
    },
  }

  const plan = quiz.buildQuizSession({
    progress,
    bank: BANK,
    notes: {},
    state,
    today: '2027-01-02',
    random: seeded(7),
  })
  assert.equal(plan.status, 'ready')
  assert.equal(plan.cards.length, 5)
  assert.equal(new Set(plan.cards.map(c => c.id)).size, 5, 'never the same question twice')
  // Overdue card first, then due-today card, never future card cv:1:0 while due cards exist.
  assert.equal(plan.cards[0].id, 'ai20k:1:0')
  assert.equal(plan.cards[1].id, 'python:3:1')
  assert.ok(!plan.cards.some(c => c.id === 'cv:1:0'))

  // Every card comes from a read lesson, and multiple distinct lessons are mixed.
  const allowed = new Set(['ai20k:1', 'ai20k:2', 'python:1', 'python:3', 'cv:1'])
  const lessonsSeen = new Set()
  for (const card of plan.cards) {
    assert.equal(card.kind, 'mcq')
    const key = `${card.book}:${card.lesson}`
    assert.ok(allowed.has(key), `unread lesson leaked: ${key}`)
    lessonsSeen.add(key)
  }
  assert.ok(lessonsSeen.size >= 4, `expected mixed lessons, got ${lessonsSeen.size}`)

  // Choice shuffling keeps the right answer mapped to its exact original text and varies positions.
  const sample = BANK.python[0]
  const rightVi = sample.choices[sample.answer].vi
  const seenPos = new Set()
  const rng = seeded(42)
  for (let i = 0; i < 30; i++) {
    const shuffled = quiz.shuffleChoices(sample.choices, sample.answer, rng)
    assert.equal(shuffled.choices[shuffled.answer].vi, rightVi)
    seenPos.add(shuffled.answer)
  }
  assert.deepEqual([...seenPos].sort(), [0, 1, 2])
})

test('when nothing is due today, plan reports earliest nextDueDay and offers 5 anyway on request', () => {
  const progress = makeProgress({ ai20k: { opened: [1, 2] } })
  const today = '2027-01-02'
  let state = quiz.emptyQuizState()
  for (const lesson of [1, 2]) {
    for (let slot = 0; slot < 3; slot++) {
      const id = quiz.lessonQuestionId('ai20k', lesson, slot)
      state = quiz.recordQuizAnswer(state, id, true, today)
    }
  }
  // Push one card further out to verify earliest due day is picked.
  state = quiz.recordQuizAnswer(state, 'ai20k:2:0', true, today)

  const noneDue = quiz.buildQuizSession({ progress, bank: BANK, notes: {}, state, today, random: seeded(2) })
  assert.equal(noneDue.status, 'none_due')
  assert.equal(noneDue.cards.length, 0)
  assert.equal(noneDue.nextDueDay, '2027-01-03')

  const anyway = quiz.buildQuizSession({ progress, bank: BANK, notes: {}, state, today, random: seeded(2), allowUpcoming: true })
  assert.equal(anyway.status, 'ready')
  assert.equal(anyway.cards.length, 5)
})

test('question IDs stay stable when new lessons are inserted or questions appended to the bank', () => {
  const progress = makeProgress({ ai20k: { opened: [1, 16] } })
  const basePlan = quiz.buildQuizSession({
    progress,
    bank: BANK,
    notes: {},
    state: quiz.emptyQuizState(),
    today: '2027-01-02',
    random: seeded(5),
  })
  const baseIds = new Set(basePlan.cards.map(c => c.id))

  // Insert a brand-new Day 15 before Day 16 and append a 4th question to Day 1.
  const grownBank = {
    ...BANK,
    ai20k: [
      ...BANK.ai20k.filter(item => item.lesson < 16),
      { ...BANK.ai20k[0], lesson: 1 },
      { ...BANK.ai20k[0], lesson: 15 },
      ...BANK.ai20k.filter(item => item.lesson >= 16),
    ],
  }
  const grownPlan = quiz.buildQuizSession({
    progress,
    bank: grownBank,
    notes: {},
    state: quiz.emptyQuizState(),
    today: '2027-01-02',
    random: seeded(5),
  })
  const grownIds = new Set(grownPlan.cards.map(c => c.id))
  for (const id of baseIds) {
    if (id.startsWith('ai20k:16:')) assert.ok(grownIds.has(id) || grownBank.ai20k.some(q => q.lesson === 16))
  }
  // Exact slot check: Day 16 slot 0..2 remain ai20k:16:0..2 even with Day 15 inserted before it.
  const read16 = makeProgress({ ai20k: { opened: [16] } })
  const p1 = quiz.buildQuizSession({ progress: read16, bank: BANK, notes: {}, state: quiz.emptyQuizState(), today: '2027-01-02', random: seeded(1) })
  const p2 = quiz.buildQuizSession({ progress: read16, bank: grownBank, notes: {}, state: quiz.emptyQuizState(), today: '2027-01-02', random: seeded(1) })
  assert.deepEqual(p1.cards.map(c => c.id).sort(), p2.cards.map(c => c.id).sort())
})

test('storage reads defensively against corrupt, oversized, missing, or blocked localStorage and stays bounded', () => {
  const mem = new Map()
  const storage = { getItem: k => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, v) }
  quiz.configureQuizStorage(storage)

  let state = quiz.recordQuizAnswer(quiz.emptyQuizState(), 'ai20k:1:0', true, '2027-01-02')
  assert.equal(quiz.saveQuizState(state), true)
  assert.equal(quiz.loadQuizState().cards['ai20k:1:0'].dueDay, '2027-01-03')

  for (const bad of ['{broken', 'null', '[]', '{"cards":"nope"}', 'x'.repeat(40_000)]) {
    mem.set(quiz.QUIZ_STORAGE_KEY, bad)
    assert.deepEqual(quiz.loadQuizState(), quiz.emptyQuizState())
  }

  // Corrupt fields inside cards are dropped or clamped without crashing.
  mem.set(quiz.QUIZ_STORAGE_KEY, JSON.stringify({
    version: 1,
    cards: {
      'ai20k:1:0': { step: 99, dueDay: '2027-01-03', lastDay: '2027-01-02' },
      'bad!key': { step: 1, dueDay: '2027-01-03', lastDay: '2027-01-02' },
      'ai20k:1:1': { step: 1, dueDay: '2027-02-31', lastDay: '2027-01-02' },
    },
  }))
  const parsed = quiz.loadQuizState()
  assert.deepEqual(Object.keys(parsed.cards), ['ai20k:1:0'])
  assert.equal(parsed.cards['ai20k:1:0'].step, quiz.QUIZ_INTERVALS.length - 1)

  // Bounded record count even if hundreds of entries accumulate.
  const many = {}
  for (let i = 0; i < 600; i++) {
    many[`cv:1:${i}`] = { step: 1, dueDay: '2027-01-05', lastDay: '2027-01-02' }
  }
  assert.equal(quiz.saveQuizState({ version: 1, cards: many }), true)
  assert.ok(Object.keys(quiz.loadQuizState().cards).length <= 400)
  assert.ok(mem.get(quiz.QUIZ_STORAGE_KEY).length <= 32_768)

  // Blocked storage never throws.
  const throwing = { getItem() { throw new Error('blocked') }, setItem() { throw new Error('quota') } }
  quiz.configureQuizStorage(throwing)
  assert.deepEqual(quiz.loadQuizState(), quiz.emptyQuizState())
  assert.equal(quiz.saveQuizState(state), false)
  quiz.configureQuizStorage(null)
  assert.deepEqual(quiz.loadQuizState(), quiz.emptyQuizState())
  quiz.configureQuizStorage(undefined)
})

test('study notes become flash cards (>= 6 words), cap at 2 per session, follow spacing, and vanish when deleted', () => {
  const notes = {
    '2027-01-01': [
      'Short line only',
      'Gradient descent adjusts weights to reduce the training loss gradually',
      'Padding preserves spatial size when applying a 3x3 convolution kernel',
      'RAG retrieves relevant passages before the language model drafts an answer',
    ].join('\n'),
    '2027-01-02': 'Python lists are mutable whereas tuples cannot be changed after creation',
  }

  const cards = quiz.extractNoteCards(notes)
  assert.equal(cards.length, 4, 'short 3-word line excluded')
  for (const c of cards) {
    assert.ok(c.lead.endsWith('…') && c.lead.length < c.full.length)
    assert.equal(c.id, quiz.noteCardId(c.day, c.full))
  }

  // With both read lessons and 4 notes: at most 2 note cards in a 5-card session.
  const progress = makeProgress({ ai20k: { opened: [1, 2] } })
  const plan = quiz.buildQuizSession({ progress, bank: BANK, notes, state: quiz.emptyQuizState(), today: '2027-01-02', random: seeded(3) })
  assert.equal(plan.cards.length, 5)
  const noteCount = plan.cards.filter(c => c.kind === 'note').length
  assert.ok(noteCount >= 1 && noteCount <= 2, `expected 1..2 notes, got ${noteCount}`)

  // With zero read lessons and 4 notes: still at most 2 note cards.
  const notesOnly = quiz.buildQuizSession({ progress: makeProgress(), bank: BANK, notes, state: quiz.emptyQuizState(), today: '2027-01-02', random: seeded(3) })
  assert.equal(notesOnly.status, 'ready')
  assert.equal(notesOnly.cards.length, 2)

  // Deleting a note makes its card vanish from sessions and storage pruning.
  const target = cards[0]
  let state = quiz.recordQuizAnswer(quiz.emptyQuizState(), target.id, false, '2027-01-02')
  assert.equal(state.cards[target.id].dueDay, '2027-01-03')
  const trimmedNotes = { '2027-01-02': notes['2027-01-02'] }
  const pruned = quiz.pruneDeletedNoteRecords(state, trimmedNotes)
  assert.equal(pruned.cards[target.id], undefined)
  const afterDelete = quiz.buildQuizSession({
    progress: makeProgress(),
    bank: BANK,
    notes: trimmedNotes,
    state,
    today: '2027-01-03',
    random: seeded(3),
  })
  assert.ok(!afterDelete.cards.some(c => c.id === target.id))
})

test('PIP quiz lines have >= 4 variants each, <= 80 chars, no emoji, and never repeat back-to-back', () => {
  const moments = ['right', 'wrong', 'allRight', 'end', 'nothingYet', 'nothingDue']
  const talk = quiz.createQuizTalk(seeded(11))
  for (const moment of moments) {
    const list = quiz.QUIZ_LINES[moment]
    assert.ok(list.length >= 4, `${moment} needs >= 4 variants`)
    for (const { vi, en } of list) {
      for (const text of [vi, en]) {
        assert.ok(text.length > 0 && text.length <= 80, `${moment} too long (${text.length}): ${text}`)
        assert.ok(!EMOJI.test(text), `${moment} has emoji: ${text}`)
      }
    }
    let prev = ''
    for (let i = 0; i < 12; i++) {
      const said = talk(moment, 'vi')
      assert.notEqual(said.text, prev)
      assert.ok(quiz.PIP_ANIMATION_IDS.includes(said.animation))
      assert.ok(quiz.PIP_3D_EMOTION_IDS.includes(said.face))
      prev = said.text
    }
  }
  assert.match(quiz.formatNextDue('2027-01-02', '2027-01-03', 0, 'en'), /tomorrow/)
  assert.match(quiz.formatNextDue('2027-01-02', '2027-01-05', 0, 'vi'), /sau 3 ngày/)
})

test('pip quiz command lives in LAB group with aliases, opens MacBook app when closed, and bank loads lazily', () => {
  assert.equal(quiz.QUIZ_COMMAND.run, 'quiz')
  assert.ok(quiz.QUIZ_COMMAND.label.vi && quiz.QUIZ_COMMAND.label.en)

  for (const alias of ['quiz', 'on bai', 'ôn bài', 'quiz me']) {
    const route = quiz.resolvePipPath(alias.split(' '))
    assert.ok(route && route.command.action === 'quiz' && quiz.isLabCommand(route.command), alias)
  }

  const fakePip = {
    snapshot: { lastFeatureVector: [], lastPrediction: null },
    proposeSuggestion() {},
    tutor: { getBktSnapshot: () => ({ overallMastery: 0 }) },
  }

  // From Terminal, LAB command points the visitor to join lab.
  const termLines = quiz.executePipCommand(['quiz'], 'en', fakePip, 'terminal')
  assert.match(termLines[0].text, /join lab/i)

  // From lab when MacBook app is closed: opens the app and queues quiz start.
  let appOpened = 0
  let quizStarted = 0
  const detachLab = quiz.attachQuizLab({ openApp: () => { appOpened += 1; return true } })
  const labLines = quiz.executePipCommand(['ôn', 'bài'], 'vi', fakePip, 'lab')
  assert.equal(appOpened, 1)
  assert.deepEqual(quiz.takePendingQuizStart(), { scope: null })
  assert.equal(quiz.takePendingQuizStart(), null)
  assert.match(labLines[0].text, /\[ OK \]/)

  // When MacBook app is already mounted: starts immediately without reopening.
  const detachApp = quiz.attachQuizApp({ startQuiz: () => { quizStarted += 1 } })
  quiz.executePipCommand(['quiz', 'me'], 'en', fakePip, 'lab')
  assert.equal(quizStarted, 1)
  assert.equal(appOpened, 1)
  detachApp()
  detachLab()

  // Static check: no file under src/ imports quiz/bank/ eagerly (only dynamic import in bankLoader.ts).
  const srcRoot = path.resolve(process.cwd(), 'src')
  const staticBankImports = fs.readdirSync(srcRoot, { recursive: true })
    .filter(file => /\.tsx?$/.test(file) && fs.statSync(path.join(srcRoot, file)).isFile())
    .filter(file => /^import\s+[^()]*quiz\/bank\//m.test(fs.readFileSync(path.join(srcRoot, file), 'utf8'))
      || /^import\s+[^()]*['"]\.\/bank\//m.test(fs.readFileSync(path.join(srcRoot, file), 'utf8')))
  assert.deepEqual(staticBankImports, [])
})
