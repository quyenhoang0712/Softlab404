import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import test from 'node:test'
import { build } from 'esbuild'

const { outputFiles } = await build({
  stdin: {
    contents: `
      export * from './src/shared/config/shelfBooks';
      export * from './src/shared/content/lessons';
      export * from './src/pip/library/types';
      export * from './src/pip/library/bookCatalog';
      export * from './src/pip/library/passages';
      export * from './src/pip/library/synonyms';
      export * from './src/pip/library/search';
      export * from './src/pip/library/booksData';
      export * from './src/pip/library/libraryRuntime';
      export * from './src/pip/library/libraryLoader';
      export * from './src/pip/library/bookReplies';
      export * from './src/pip/library/readingProgress';
      export * from './src/pip/library/bookChannel';
      export * from './src/pip/tutor/intentClassifier';
      export * from './src/pip/tutor/errorCorrector';
      export * from './src/pip/tutor/tutorEngine';
      export * from './src/pip/tutor/replies';
      export * from './src/pip/commands/pipCommands';
      export { resolvePipPath, PIP_SUBCOMMANDS, buildPipHelpLines } from './src/pip/commands/registry';
      export { PipBanditModel } from './src/pip/ml/banditModel';
      export { PipAnimationStateMachine } from './src/pip/animation/stateMachine';
    `,
    resolveDir: process.cwd(),
  },
  bundle: true,
  write: false,
  format: 'esm',
  splitting: false,
})

const mod = await import(
  'data:text/javascript;base64,' + Buffer.from(outputFiles[0].contents).toString('base64'),
)

function loadAllBookFiles() {
  const files = {}
  for (const bookId of ['ai20k', 'python', 'cv']) {
    const dir = path.resolve(process.cwd(), 'src/shared/content', bookId)
    for (const file of fs.readdirSync(dir).sort()) {
      if (!file.endsWith('.md')) continue
      files[`/src/shared/content/${bookId}/${file}`] = fs.readFileSync(path.join(dir, file), 'utf8')
    }
  }
  return files
}

const allFiles = loadAllBookFiles()
const runtime = mod.seedLibraryRuntime(allFiles)
mod.setLoadedBookLibrary(runtime)
await mod.loadIntentModel()

function makeMockStorage() {
  const store = new Map()
  return {
    store,
    getItem: key => (store.has(key) ? store.get(key) : null),
    setItem: (key, val) => { store.set(key, String(val)) },
  }
}

function makeMockPip() {
  const model = new mod.PipBanditModel(1_760_000_000_000)
  let currentAnimation = 'idle'
  return {
    get currentAnimation() { return currentAnimation },
    visible: true,
    asleep: false,
    muted: false,
    autoMode: true,
    paused: false,
    reducedMotion: false,
    dashboardOpen: false,
    spatialDebugOverlay: false,
    followMode: false,
    theme: 'night',
    snapshot: model.getSnapshot(1_760_000_000_000, 'memory'),
    activeSuggestion: null,
    speechBubble: null,
    statusNote: null,
    machine: new mod.PipAnimationStateMachine('idle', false),
    tutor: new mod.PipTutorEngine(),
    playAnimation: id => { currentAnimation = id },
    setExpression: () => {},
    proposeSuggestion: () => {},
    moveToAndSpeak: () => {},
    recordSmallTalk: () => null,
    observeTerminalResult: () => [],
  }
}

test('bookCatalog lesson numbers match all Markdown files on disk', () => {
  for (const bookId of ['ai20k', 'python', 'cv']) {
    const dir = path.resolve(process.cwd(), 'src/shared/content', bookId)
    const files = Object.fromEntries(
      fs.readdirSync(dir)
        .filter(f => f.endsWith('.md'))
        .map(f => [`/src/shared/content/${bookId}/${f}`, fs.readFileSync(path.join(dir, f), 'utf8')]),
    )
    const lessons = mod.lessonsOf(files)
    assert.deepEqual(
      lessons.map(l => l.day),
      [...mod.BOOK_LESSON_NUMBERS[bookId]],
      `${bookId} catalog matches disk`,
    )
  }
  assert.deepEqual(mod.nearestLessons('ai20k', 15), [14, 16])
  assert.deepEqual(mod.nearestLessons('ai20k', 25), [24, 27])
  assert.deepEqual(mod.nearestLessons('python', 99), [26])
  assert.deepEqual(mod.nearestLessons('cv', 99), [50])
})

test('passages split at ## headings, omit fenced code from prose, keep code identifiers searchable, and avoid string literals', () => {
  const py16 = mod.getBookLessons('python').find(l => l.day === 16)
  const pyBook = mod.getBookMeta('python')
  const passages = mod.splitLessonIntoPassages(pyBook, py16)
  assert.ok(passages.length >= 6)
  for (const p of passages) {
    assert.ok(!p.prose.includes('def cosine('), 'fenced code must not appear in prose')
    assert.ok(!p.prose.includes('```'), 'no code fences in prose')
  }
  const softmax = passages.find(p => p.heading.includes('Softmax'))
  assert.ok(softmax)
  assert.ok(softmax.codeIdentifiers.includes('softmax'), 'code identifiers are extracted')
  assert.ok(!softmax.codeIdentifiers.includes('phở') && !softmax.codeIdentifiers.includes('pho'), 'string literals are stripped from code identifiers')
})

test('search matches diacritics higher than accent-stripped, prefers explanatory sections over Dễ nhầm/Nhớ nhanh, and abstains cleanly', () => {
  const withAcc = runtime.search('tích vô hướng là gì')
  const withoutAcc = runtime.search('tich vo huong la gi')
  assert.equal(withAcc.hit?.passage.bookId, 'python')
  assert.equal(withAcc.hit?.passage.day, 16)
  assert.equal(withoutAcc.hit?.passage.bookId, 'python')
  assert.equal(withoutAcc.hit?.passage.day, 16)
  assert.ok(
    withAcc.hit.rawScore > withoutAcc.hit.rawScore,
    `accented score (${withAcc.hit.rawScore}) must beat accentless (${withoutAcc.hit.rawScore})`,
  )

  // Definition queries avoid picking Dễ nhầm / Nhớ nhanh when a real explanatory passage exists.
  for (const q of ['dict là gì', 'set là gì', 'cosine similarity để làm gì', 'what is overfitting', 'iou tính sao']) {
    const res = runtime.search(q)
    assert.ok(res.hit, q)
    assert.notEqual(res.hit.passage.sectionKind, 'pitfalls', `${q} should not quote Dễ nhầm`)
    assert.notEqual(res.hit.passage.sectionKind, 'summary', `${q} should not quote Nhớ nhanh`)
    assert.ok(res.hit.excerpt.length > 15 && res.hit.excerpt.length <= mod.MAX_EXCERPT_CHARS, `${q} excerpt length`)
    assert.ok(!/\*\*|`/.test(res.hit.excerpt), `${q} excerpt must have Markdown removed`)
  }

  // Known out-of-domain queries must abstain.
  for (const ood of ['kubernetes là gì', 'nấu phở sao cho ngon', 'react hook là gì', 'thời tiết hôm nay']) {
    assert.equal(runtime.search(ood).hit, null, `${ood} must find nothing`)
  }
})

test('dev set (>= 150 questions, >= 50 non-book): >= 90% right lesson first, >= 95% top-3, <= 5% wrongly answered', () => {
  const devPath = path.resolve(process.cwd(), 'tests/fixtures/pip-books-dev.json')
  const dev = JSON.parse(fs.readFileSync(devPath, 'utf8'))
  const bookQs = dev.filter(item => item.category === 'book')
  const nonBookQs = dev.filter(item => item.category !== 'book')
  const oodQs = dev.filter(item => item.category === 'out_of_domain')

  assert.ok(dev.length >= 150, `dev set has ${dev.length} questions (need >= 150)`)
  assert.ok(nonBookQs.length >= 50, `non-book set has ${nonBookQs.length} questions (need >= 50)`)

  let searchTop1 = 0
  let searchTop3 = 0
  for (const item of bookQs) {
    const res = runtime.search(item.q)
    const hitId = res.hit ? `${res.hit.passage.bookId}:${res.hit.passage.day}` : null
    const topIds = res.topLessons.map(h => `${h.passage.bookId}:${h.passage.day}`)
    if (hitId && item.expected.includes(hitId)) searchTop1++
    if (topIds.some(id => item.expected.includes(id))) searchTop3++
  }

  let oodWrong = 0
  for (const item of oodQs) {
    if (runtime.search(item.q).hit !== null) oodWrong++
  }

  const tutor = new mod.PipTutorEngine()
  let routedTop1 = 0
  let bareTop1 = 0
  let routedWrong = 0
  let bareWrong = 0

  for (const item of bookQs) {
    const res = tutor.ask(item.q, 'vi')
    const match = res.suggestedCommand?.match(/^pip read (ai20k|python|cv) (\d+)$/)
    const got = match ? `${match[1]}:${match[2]}` : null
    if (got && item.expected.includes(got)) routedTop1++

    const bare = mod.analyzeAndCorrectCommand(item.q)
    const bMatch = bare.suggestedCommand?.match(/^pip read (ai20k|python|cv) (\d+)$/)
    const bGot = bMatch ? `${bMatch[1]}:${bMatch[2]}` : null
    if (bGot && item.expected.includes(bGot)) bareTop1++
  }

  for (const item of nonBookQs) {
    const res = tutor.ask(item.q, 'vi')
    if (res.suggestedCommand?.startsWith('pip read ')) routedWrong++
    const bare = mod.analyzeAndCorrectCommand(item.q)
    if (bare.suggestedCommand?.startsWith('pip read ')) bareWrong++
  }

  const searchTop1Rate = searchTop1 / bookQs.length
  const searchTop3Rate = searchTop3 / bookQs.length
  const oodWrongRate = oodWrong / oodQs.length
  const routedTop1Rate = routedTop1 / bookQs.length
  const bareTop1Rate = bareTop1 / bookQs.length
  const routedWrongRate = routedWrong / nonBookQs.length
  const bareWrongRate = bareWrong / nonBookQs.length

  assert.ok(searchTop1Rate >= 0.9, `search top-1 ${(searchTop1Rate * 100).toFixed(1)}% < 90%`)
  assert.ok(searchTop3Rate >= 0.95, `search top-3 ${(searchTop3Rate * 100).toFixed(1)}% < 95%`)
  assert.ok(oodWrongRate <= 0.05, `search OOD false positive ${(oodWrongRate * 100).toFixed(1)}% > 5%`)
  assert.ok(routedTop1Rate >= 0.9, `pip ask top-1 ${(routedTop1Rate * 100).toFixed(1)}% < 90%`)
  assert.ok(bareTop1Rate >= 0.9, `bare prompt top-1 ${(bareTop1Rate * 100).toFixed(1)}% < 90%`)
  assert.ok(routedWrongRate <= 0.05, `pip ask wrongly answered ${(routedWrongRate * 100).toFixed(1)}% > 5%`)
  assert.ok(bareWrongRate <= 0.05, `bare prompt wrongly answered ${(bareWrongRate * 100).toFixed(1)}% > 5%`)
})

test('the Computer Vision book answers its own questions: >= 85% right lesson first, and no wrong lesson for the rest', () => {
  const rows = JSON.parse(fs.readFileSync(path.resolve(process.cwd(), 'tests/fixtures/pip-books-vision.json'), 'utf8'))
  assert.ok(rows.length >= 50)
  const lessonOf = hit => hit && `${hit.passage.bookId}:${hit.passage.day}`
  const answers = rows.map(row => ({ ...row, got: lessonOf(runtime.search(row.q).hit) }))
  const right = answers.filter(row => row.expected.includes(row.got))
  assert.ok(right.length / rows.length >= 0.85, `${right.length} of ${rows.length}`)
  assert.deepEqual(answers.filter(row => row.got && !row.expected.includes(row.got)).map(row => row.q), [])
})

test('PIP Terminal book answers follow voice, verbatim excerpt, plain source, English notice, and non-repeating openings', () => {
  const tutor = new mod.PipTutorEngine()

  const viRes = tutor.ask('dict là gì', 'vi')
  assert.equal(viRes.suggestedCommand, 'pip read python 4')
  const viText = viRes.lines.map(l => l.text).join('\n')
  assert.ok(!viText.includes('📖'), 'source line must be plain text without book emoji')
  assert.ok(viText.includes('Python · Bài 4 · Dict và set: tra cứu tức thì'))
  assert.ok(viText.includes('pip read python 4'))
  assert.ok(viRes.spoken && viRes.spoken.length <= 125)

  const enRes = tutor.ask('what is overfitting', 'en')
  assert.equal(enRes.suggestedCommand, 'pip read python 18')
  assert.match(enRes.lines[0].text, /Vietnamese/i, 'English answer must plainly say books are in Vietnamese')
  assert.ok(enRes.lines.some(l => l.text.includes('Python · Lesson 18')))
  assert.ok(enRes.lines.some(l => l.text.includes('pip read python 18')))
  assert.match(enRes.spoken, /Vietnamese/i)

  // Bare prompt formats the same book answer prefixed with PIP: and does not penalize BKT error mastery.
  const bktBefore = tutor.bkt.getSnapshot().skills.error_recovery.errorCount
  const obs = tutor.observeTerminalExecution('with open nghĩa là gì', true, 'vi')
  assert.ok(obs.feedbackLines[0].text.startsWith('PIP: '))
  assert.ok(obs.feedbackLines.some(l => /pip read python (8|13)/.test(l.text)))
  assert.equal(tutor.bkt.getSnapshot().skills.error_recovery.errorCount, bktBefore)

  // Openings never repeat twice in a row.
  let prev = null
  for (let i = 0; i < 8; i++) {
    const opening = tutor.ask('iou tính sao', 'vi').lines[0].text
    assert.notEqual(opening, prev)
    prev = opening
  }
})

test('pip read (and its aliases doc / đọc), bookChannel TTL, and help work cleanly', () => {
  const storage = makeMockStorage()
  mod.configureReadingStorage(storage)
  mod.clearPendingBookRequest()
  const pip = makeMockPip()

  // The Terminal's guide has 'pip read'.
  assert.ok(mod.buildPipHelpLines('vi', 'ask').some(l => l.text.includes('pip read')))
  assert.ok(mod.buildPipHelpLines('en', 'all').some(l => l.text.includes('pip read')))
  assert.equal(mod.resolvePipPath(['doc'])?.command.action, 'read')
  assert.equal(mod.resolvePipPath(['đọc'])?.command.action, 'read')

  // Bare 'pip read' with no bookmark lists every book and queues nothing.
  const emptyList = mod.executePipCommand(['read'], 'vi', pip).map(l => l.text).join('\n')
  assert.ok(['AI20K', 'Python', 'Computer Vision'].every(name => emptyList.includes(name)))
  assert.equal(mod.peekPendingBookRequest(), null)

  // Missing lesson suggests nearest existing lessons (AI20K has gap at 15).
  const missing = mod.executePipCommand(['read', 'ai20k', '15'], 'vi', pip).map(l => l.text).join('\n')
  assert.ok(missing.includes('14') && missing.includes('16'))
  assert.equal(mod.peekPendingBookRequest(), null)

  // Outside room: 'pip read python 4' queues request, consumed once, expires after 60s.
  const queued = mod.executePipCommand(['read', 'python', '4'], 'vi', pip).map(l => l.text).join('\n')
  assert.ok(queued.includes('01 / lab'))
  assert.deepEqual(mod.peekPendingBookRequest(), { bookId: 'python', day: 4 })
  assert.deepEqual(mod.takePendingBookRequest(), { bookId: 'python', day: 4 })
  assert.equal(mod.takePendingBookRequest(), null, 'pending request is consumed once')

  // Deterministic TTL expiry check without real clock.
  assert.equal(mod.requestOpenBook({ bookId: 'ai20k', day: 12 }, 1000), 'queued')
  assert.deepEqual(mod.peekPendingBookRequest(1000 + mod.BOOK_REQUEST_TTL_MS), { bookId: 'ai20k', day: 12 })
  assert.equal(mod.takePendingBookRequest(1000 + mod.BOOK_REQUEST_TTL_MS + 1), null, 'expired past 1 minute')

  // Attached room receives openBook immediately without queuing.
  const opened = []
  const detach = mod.attachBookRoom({ openBook: req => opened.push(req) })
  try {
    mod.executePipCommand(['đọc', 'ai20k', '12'], 'vi', pip)
    assert.deepEqual(opened, [{ bookId: 'ai20k', day: 12 }])
    assert.equal(mod.peekPendingBookRequest(), null)

    // With a bookmark saved, bare 'pip read' resumes where the visitor left off.
    mod.markLessonOpened('python', 7, 5000)
    mod.executePipCommand(['read'], 'en', pip)
    assert.deepEqual(opened.at(-1), { bookId: 'python', day: 7 })

    // 'pip read ai20k' with no bookmark opens contents (day: null).
    mod.executePipCommand(['doc', 'ai20k'], 'en', pip)
    assert.deepEqual(opened.at(-1), { bookId: 'ai20k', day: null })
  } finally {
    detach()
    mod.configureReadingStorage(undefined)
  }
})

test('readingProgress validates untrusted data, survives missing/full storage, keeps older shapes, and notifies subscribers', () => {
  const storage = makeMockStorage()
  mod.configureReadingStorage(storage)

  let notifications = 0
  const unsub = mod.subscribeReadingProgress(() => { notifications++ })
  try {
    mod.markLessonOpened('python', 4, 1000)
    assert.equal(mod.getBookBookmark('python'), 4)
    assert.deepEqual(mod.getLastBookmark(), { bookId: 'python', day: 4 })
    assert.equal(notifications, 1)

    mod.markLessonCompleted('python', 4, 2000)
    assert.deepEqual(mod.getReadingProgress().books.python.completed, [4])
    assert.equal(notifications, 2)

    // Duplicate mark is a no-op (no unnecessary re-renders).
    mod.markLessonCompleted('python', 4, 3000)
    assert.equal(notifications, 2)

    // Corrupted JSON & oversized payload fall back cleanly.
    storage.setItem(mod.READING_PROGRESS_KEY, '{broken json')
    assert.equal(mod.configureReadingStorage(storage).lastBook, null)

    storage.setItem(mod.READING_PROGRESS_KEY, 'x'.repeat(20_000))
    assert.equal(mod.configureReadingStorage(storage).lastBook, null)

    // Older flat shape + mixed invalid fields are sanitized without losing valid lessons.
    storage.setItem(mod.READING_PROGRESS_KEY, JSON.stringify({
      ai20k: { bookmark: 12, visited: [2, 12, -5, 'bad', 9999], finished: [2], typedSecret: 'never-keep' },
    }))
    const restored = mod.configureReadingStorage(storage)
    assert.equal(restored.lastBook, 'ai20k')
    assert.equal(restored.books.ai20k.lastLesson, 12)
    assert.deepEqual(restored.books.ai20k.opened, [2, 12])
    assert.deepEqual(restored.books.ai20k.completed, [2])
    assert.equal('typedSecret' in restored.books.ai20k, false)

    // Full / throwing storage still works in memory without crashing.
    const throwingStorage = {
      getItem: () => { throw new Error('denied') },
      setItem: () => { throw new Error('quota exceeded') },
    }
    mod.configureReadingStorage(throwingStorage)
    mod.markLessonOpened('ai20k', 3, 4000)
    assert.equal(mod.getBookBookmark('ai20k'), 3)
  } finally {
    unsub()
    mod.configureReadingStorage(undefined)
  }
})

test('everyday talk is never answered by a lesson that happens to share its words', () => {
  const tutor = new mod.PipTutorEngine()
  const everyday = [
    'trời mưa hay nắng', 'troi mua hay nang', 'hom nay troi mua hay nang', 'có sương mù không', 'bao giờ hết mưa', 'thời tiết thế nào', 'dự báo thời tiết',
    'quán cà phê nào gần đây', 'ai là tổng thống mỹ', 'người yêu cũ nhắn tin thì sao', 'mặt trời cách trái đất bao xa', 'mua điện thoại nào',
    'học tiếng anh bao lâu thì giỏi', 'gửi tin nhắn cho bạn t', '5 nhân 7 bằng mấy', 'what is the weather today', 'is it raining or sunny',
  ]
  for (const q of everyday) {
    assert.equal(runtime.search(q).hit, null, q)
    for (const lang of ['vi', 'en']) assert.ok(!tutor.ask(q, lang).suggestedCommand?.startsWith('pip read '), q)
  }
  // One word in common with a term is chance too ('world model'), and PIP says so without guessing at a lesson instead.
  for (const q of ['hom nay troi mua hay nang vay', 'ai vo dich world cup', 'ai la tong thong my', 'quan an ngon gan day', 'will it rain today']) {
    const answer = tutor.ask(q, 'vi')
    assert.equal(answer.suggestedCommand, null, q)
    assert.equal(tutor.asked, null, q)
  }
  assert.equal(tutor.ask('world model là gì', 'vi').meaning, 'lesson:ai20k:17')
  // The same words about what the books teach still find their lesson.
  for (const q of ['lidar trời mưa có chạy không', 'sương mù ảnh hưởng lidar sao', 'mô phỏng trời mưa để làm gì', 'enumerate và zip dùng để làm gì', 'ngưỡng otsu là gì', 'overfiting la gi']) {
    assert.ok(runtime.search(q).hit, q)
  }
})
