import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import test from 'node:test'
import { build } from 'esbuild'

const { outputFiles } = await build({
  stdin: {
    contents: `
      export * from './src/pip/notes/noteQuestion';
      export * from './src/pip/notes/noteSearch';
      export * from './src/pip/notes/noteAnswer';
      export * from './src/pip/tutor/tutorEngine';
      export * from './src/pip/tutor/replies';
      export * from './src/pip/tutor/intentClassifier';
      export * from './src/pip/room/howToRouting';
      export * from './src/pip/library/libraryRuntime';
      export * from './src/pip/library/libraryLoader';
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

const {
  parseNoteQuestion,
  searchNotes,
  answerNoteQuestion,
  answerFromNotes,
  shortenQuote,
  PipTutorEngine,
  REPLIES,
  pickReply,
  loadIntentModel,
  isIntentModelReady,
  seedLibraryRuntime,
  setLoadedBookLibrary,
} = mod

const EMOJI = /\p{Extended_Pictographic}/u
const SAT_JAN_2_2027 = new Date(2027, 0, 2, 14, 30)

function makeStorage(initial = {}) {
  const store = new Map(Object.entries(initial))
  let writes = 0
  return {
    store,
    get writes() { return writes },
    localStorage: {
      getItem: key => (store.has(key) ? store.get(key) : null),
      setItem: (key, val) => { writes++; store.set(key, String(val)) },
      removeItem: key => { writes++; store.delete(key) },
    },
  }
}

function sentencesOf(text) {
  return text.split(/(?<=[.!?])\s+/).map(s => s.trim()).filter(Boolean)
}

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

// 1. Over 60 real-world positive phrasings across all 4 kinds (VI with marks, without marks, Southern casual, EN).
const POSITIVE_CASES = [
  // --- Kind 1: A day / week range / latest (fixed now = Saturday 2027-01-02) ---
  ['hôm qua mình học gì', { kind: 'day', day: '2027-01-01' }],
  ['hom qua minh hoc gi', { kind: 'day', day: '2027-01-01' }],
  ['hom nay tui ghi gi', { kind: 'day', day: '2027-01-02' }],
  ['hôm nay mình ghi gì?', { kind: 'day', day: '2027-01-02' }],
  ['nay t ghi gi', { kind: 'day', day: '2027-01-02' }],
  ['bữa nay tui học được gì', { kind: 'day', day: '2027-01-02' }],
  ['bữa qua tớ ghi gì', { kind: 'day', day: '2027-01-01' }],
  ['hôm kia mình học gì', { kind: 'day', day: '2026-12-31' }],
  ['hom kia tui ghi gi', { kind: 'day', day: '2026-12-31' }],
  ['3 ngày trước mình ghi gì', { kind: 'day', day: '2026-12-30' }],
  ['thứ hai tuần trước mình học gì', { kind: 'day', day: '2026-12-21' }],
  ['thu 2 tuan truoc tui hoc gi', { kind: 'day', day: '2026-12-21' }],
  ['t2 tuan truoc t ghi gi', { kind: 'day', day: '2026-12-21' }],
  ['thứ hai mình học gì', { kind: 'day', day: '2026-12-28' }],
  ['chủ nhật mình ghi gì', { kind: 'day', day: '2026-12-27' }],
  ['chủ nhật tuần trước mình ghi gì', { kind: 'day', day: '2026-12-27' }],
  ['ngày 28/12 mình ghi gì', { kind: 'day', day: '2026-12-28' }],
  ['ngay 28/12 tui ghi gi', { kind: 'day', day: '2026-12-28' }],
  ['28/12 tớ học gì', { kind: 'day', day: '2026-12-28' }],
  ['ngày 28 tháng 12 mình học gì', { kind: 'day', day: '2026-12-28' }],
  ['ngay 1 thang 1 minh ghi gi', { kind: 'day', day: '2027-01-01' }],
  ['2026-12-30 mình ghi gì', { kind: 'day', day: '2026-12-30' }],
  ['tuần này mình học được gì', { kind: 'range', from: '2026-12-28', to: '2027-01-03', period: 'this_week' }],
  ['tuan nay tui ghi duoc gi', { kind: 'range', from: '2026-12-28', to: '2027-01-03', period: 'this_week' }],
  ['tuần trước mình học gì', { kind: 'range', from: '2026-12-21', to: '2026-12-27', period: 'last_week' }],
  ['tuan truoc t ghi gi', { kind: 'range', from: '2026-12-21', to: '2026-12-27', period: 'last_week' }],
  ['lần gần nhất mình ghi gì', { kind: 'latest' }],
  ['lan gan nhat tui ghi gi', { kind: 'latest' }],
  ['bữa gần nhất tớ học gì', { kind: 'latest' }],
  ['ghi chú gần nhất của mình', { kind: 'latest' }],
  ['hôm nay học được gì', { kind: 'day', day: '2027-01-02' }],
  ['pip ơi hôm qua mình học gì', { kind: 'day', day: '2027-01-01' }],
  ['what did I learn yesterday', { kind: 'day', day: '2027-01-01' }],
  ['what did I write on 28 December', { kind: 'day', day: '2026-12-28' }],
  ['what did I write on December 28', { kind: 'day', day: '2026-12-28' }],
  ['what did I note on Monday', { kind: 'day', day: '2026-12-28' }],
  ['what did I study Monday last week', { kind: 'day', day: '2026-12-21' }],
  ["this week's notes", { kind: 'range', from: '2026-12-28', to: '2027-01-03', period: 'this_week' }],
  ["last week's notes", { kind: 'range', from: '2026-12-21', to: '2026-12-27', period: 'last_week' }],
  ['notes from yesterday', { kind: 'day', day: '2027-01-01' }],
  ['my latest note', { kind: 'latest' }],
  ['what did I write last', { kind: 'latest' }],
  ['3 days ago what did I write', { kind: 'day', day: '2026-12-30' }],

  // --- Kind 2: A subject ---
  ['mình ghi gì về convolution', { kind: 'subject', subject: 'convolution', asksWhen: false }],
  ['mình ghi gì về bản đồ nhiệt', { kind: 'subject', subject: 'bản đồ nhiệt', asksWhen: false }],
  ['minh ghi gi ve convolution', { kind: 'subject', subject: 'convolution', asksWhen: false }],
  ['tui ghi gì về docker?', { kind: 'subject', subject: 'docker', asksWhen: false }],
  ['t note gi ve attention', { kind: 'subject', subject: 'attention', asksWhen: false }],
  ['hôm nào mình học về docker', { kind: 'subject', subject: 'docker', asksWhen: true }],
  ['hom nao tui hoc ve docker', { kind: 'subject', subject: 'docker', asksWhen: true }],
  ['ngày nào mình ghi về đạo hàm', { kind: 'subject', subject: 'đạo hàm', asksWhen: true }],
  ['mình học overfitting hôm nào', { kind: 'subject', subject: 'overfitting', asksWhen: true }],
  ['trong sổ có gì về git không', { kind: 'subject', subject: 'git', asksWhen: false }],
  ['trong so co gi ve git ko', { kind: 'subject', subject: 'git', asksWhen: false }],
  ['trong sổ tay có ghi python không', { kind: 'subject', subject: 'python', asksWhen: false }],
  ['tìm trong ghi chú chữ overfitting', { kind: 'subject', subject: 'overfitting', asksWhen: false }],
  ['tim trong ghi chu chu overfitting', { kind: 'subject', subject: 'overfitting', asksWhen: false }],
  ['tìm trong ghi chú về github', { kind: 'subject', subject: 'github', asksWhen: false }],
  ['xem lại ghi chú về attention', { kind: 'subject', subject: 'attention', asksWhen: false }],
  ['what did I note about attention', { kind: 'subject', subject: 'attention', asksWhen: false }],
  ['when did I learn docker', { kind: 'subject', subject: 'docker', asksWhen: true }],
  ['what day did I write about git', { kind: 'subject', subject: 'git', asksWhen: true }],
  ['search my notes for overfitting', { kind: 'subject', subject: 'overfitting', asksWhen: false }],
  ['find gradient descent in my notes', { kind: 'subject', subject: 'gradient descent', asksWhen: false }],
  ["what's in my notebook about convolution", { kind: 'subject', subject: 'convolution', asksWhen: false }],
  ['did I write anything about docker', { kind: 'subject', subject: 'docker', asksWhen: false }],

  // --- Kind 3: Tasks ---
  ['còn việc gì chưa làm', { kind: 'tasks', filter: 'todo' }],
  ['con viec gi chua lam', { kind: 'tasks', filter: 'todo' }],
  ['tui còn việc nào chưa xong không', { kind: 'tasks', filter: 'todo' }],
  ['việc cần làm của mình', { kind: 'tasks', filter: 'todo' }],
  ['viec can lam cua tui', { kind: 'tasks', filter: 'todo' }],
  ['xem việc cần làm của mình', { kind: 'tasks', filter: 'todo' }],
  ['mình xong việc gì rồi', { kind: 'tasks', filter: 'done' }],
  ['minh xong viec gi roi', { kind: 'tasks', filter: 'done' }],
  ['tui làm xong việc nào rồi', { kind: 'tasks', filter: 'done' }],
  ['danh sách việc của mình', { kind: 'tasks', filter: 'all' }],
  ['bảng việc của tui', { kind: 'tasks', filter: 'all' }],
  ['what is left to do', { kind: 'tasks', filter: 'todo' }],
  ["what's left to do?", { kind: 'tasks', filter: 'todo' }],
  ['what tasks are left', { kind: 'tasks', filter: 'todo' }],
  ['my tasks', { kind: 'tasks', filter: 'all' }],
  ['what are my tasks', { kind: 'tasks', filter: 'all' }],
  ['show my tasks', { kind: 'tasks', filter: 'all' }],
  ['what tasks have I finished', { kind: 'tasks', filter: 'done' }],
  ['what have I completed', { kind: 'tasks', filter: 'done' }],

  // --- Kind 4: Notebook as a whole ---
  ['mình ghi được mấy ngày rồi', { kind: 'summary' }],
  ['minh ghi duoc may ngay roi', { kind: 'summary' }],
  ['tui ghi được bao nhiêu ngày rồi', { kind: 'summary' }],
  ['trong sổ có mấy ngày rồi', { kind: 'summary' }],
  ['how many days have I written', { kind: 'summary' }],
  ['how many days of notes do I have', { kind: 'summary' }],
  ['how many notes have I written', { kind: 'summary' }],
]

// 2. Over 40 phrasings that MUST NOT be taken by the notebook module.
const NEGATIVE_CASES = [
  // Lesson / concept questions
  'convolution là gì',
  'overfitting là gì',
  'docker là gì',
  'git là gì',
  'what is attention',
  'what is overfitting',
  'what is convolution',
  'cho mình hỏi overfitting là gì',
  'mình không hiểu convolution là gì',
  'giải thích giúp mình attention',
  'notebook jupyter là gì',

  // Room how-to about the notebook & other objects
  'sổ ghi chú ở đâu',
  'cuốn sổ dùng sao',
  'how do I use the notebook',
  'sổ tay dùng để làm gì',
  'so tay ghi viec can lam sao',
  'don viec da xong trong so tay sao',
  'trang hom nay trong so hoc lat sao',
  'how do I add a task in the notebook',
  'sổ tay có tự lưu không',
  'bảng việc ở đâu',
  'where is my notebook',
  'cách xóa việc trong sổ tay',
  'sổ tay có gì',
  'kệ sách có những sách gì và mở sao',
  'mở sách python ở đâu',
  'đọc sách ai20k sao',

  // Guestbook & hidden archive
  'sổ lưu bút ký sao',
  'how do I sign the guestbook',
  'hidden archive ở đâu',

  // Small talk & 2nd-person (about PIP)
  'hôm nay bạn học gì',
  'hôm nay ban hoc gi',
  'bạn làm được gì',
  'hôm nay thế nào',
  'what did you do yesterday',
  'what did you learn today',
  'what are your tasks',
  'hôm qua bạn làm gì',
  'hôm nay bạn sao rồi',
  'chào pip',
  'cảm ơn bạn nhiều',
  'thời tiết hôm nay sao',
  'mấy giờ rồi',
  'hôm nay là thứ mấy',
  'what day is it today',

  // PIP's own diary & memory
  'nhật ký của pip',
  "read pip's diary",
  'pip diary',
  'hôm qua pip ghi gì',
  'pip nhớ gì về căn phòng',

  // Terminal commands
  'join lab là gì',
  'lệnh help làm gì',
  'lệnh history dùng sao',
  'pip help',
  'what does date do',

  // Advice / future / casual statements (not asking notes)
  'hôm nay nên học gì',
  'what should I learn today',
  'tui muốn học docker',
  'hôm qua mình đi chơi vui lắm',
  'I learned a lot yesterday',
  'I love taking notes today',
  'mình mệt quá hôm nay',
  'mình có nhiều việc quá trời',
  'hôm nay học gì giờ',

  // Review regression negatives (must NEVER be taken)
  'bạn học gì hôm qua',
  'sổ học ở đâu',
  'mình nên học gì tiếp',
  'ghi chú là gì',
  'hôm nay học gì đây',
  'học máy là gì',
  'tháng 12 có gì vui',
  'lần trước bạn nói gì',
  'hôm nay phải làm sao để vào lab',
  'ghi chú về docker ở đâu trong sách',
  'việc làm AI lương bao nhiêu',
  // Extra tricky near-misses across families
  'hom nay hoc gi day',
  'thang 12 co gi vui',
  'lan truoc ban noi gi',
  'ban hoc gi hom qua',
  'so hoc o dau',
  'minh nen hoc gi tiep',
  'ghi chu la gi',
  'hoc may la gi',
  'hom nay phai lam sao de vao lab',
  'ghi chu ve docker o dau trong sach',
  'viec lam AI luong bao nhieu',
  'bạn ghi gì tuần trước',
  'cậu học gì tháng 12',
  'what did you say last time',
  'what happened in December',
  'tháng 12 có lễ gì',
  'gần đây bạn sao rồi',
  'dạo này thời tiết sao',
  'gần đây mình mệt quá',
  'lately I feel tired',
  'hôm nay phải làm sao để mở sách',
  'việc làm data engineer có khó không',
  'lương ngành AI bao nhiêu',
  'mình nên học gì tiếp theo nhỉ',
  'bữa nay học gì ta',
  'tuần sau mình nên học gì',
  'where is docker explained in the book',
  'notes on docker in the python book',
  'sách trên kệ có nói về git không',
  'how do I take notes on git',
  'hôm nay học gì nữa đây',
]

test('parseNoteQuestion recognizes >= 60 real phrasings across all 4 kinds (VI with/without marks, casual, EN)', () => {
  assert.ok(POSITIVE_CASES.length >= 60, `need >= 60 positive phrasings, got ${POSITIVE_CASES.length}`)
  for (const [query, expected] of POSITIVE_CASES) {
    assert.deepEqual(parseNoteQuestion(query, SAT_JAN_2_2027), expected, `query: "${query}"`)
  }
})

test('parseNoteQuestion rejects >= 40 non-note phrasings (lessons, how-to, commands, small talk, PIP diary)', () => {
  assert.ok(NEGATIVE_CASES.length >= 40, `need >= 40 negative phrasings, got ${NEGATIVE_CASES.length}`)
  for (const query of NEGATIVE_CASES) {
    assert.equal(parseNoteQuestion(query, SAT_JAN_2_2027), null, `must NOT take: "${query}"`)
  }
})

test('fixed-date calendar math across year borders, month borders, Sundays, and leap years', () => {
  // Saturday 2027-01-02 (year border)
  const satJan2 = new Date(2027, 0, 2, 10, 0)
  assert.deepEqual(parseNoteQuestion('ngày 3/1 mình ghi gì', satJan2), { kind: 'day', day: '2026-01-03' })
  assert.deepEqual(parseNoteQuestion('ngày 2/1 mình ghi gì', satJan2), { kind: 'day', day: '2027-01-02' })
  assert.deepEqual(parseNoteQuestion('thứ bảy mình ghi gì', satJan2), { kind: 'day', day: '2027-01-02' })
  assert.deepEqual(parseNoteQuestion('thứ bảy tuần trước mình ghi gì', satJan2), { kind: 'day', day: '2026-12-26' })

  // Sunday 2026-03-01 (Sunday + Feb/Mar non-leap month border)
  const sunMar1 = new Date(2026, 2, 1, 9, 0)
  assert.deepEqual(parseNoteQuestion('hôm qua mình học gì', sunMar1), { kind: 'day', day: '2026-02-28' })
  assert.deepEqual(parseNoteQuestion('thứ hai mình học gì', sunMar1), { kind: 'day', day: '2026-02-23' })
  assert.deepEqual(parseNoteQuestion('chủ nhật mình ghi gì', sunMar1), { kind: 'day', day: '2026-03-01' })
  assert.deepEqual(parseNoteQuestion('chủ nhật tuần trước mình ghi gì', sunMar1), { kind: 'day', day: '2026-02-22' })
  assert.deepEqual(parseNoteQuestion('tuần này mình học được gì', sunMar1), {
    kind: 'range', from: '2026-02-23', to: '2026-03-01', period: 'this_week',
  })
  assert.deepEqual(parseNoteQuestion('tuần trước mình học gì', sunMar1), {
    kind: 'range', from: '2026-02-16', to: '2026-02-22', period: 'last_week',
  })
  assert.deepEqual(parseNoteQuestion('ngày 29/2 mình ghi gì', sunMar1), { kind: 'day', day: '2024-02-29' })

  // Monday 2027-01-04 (start of week crossing year border for last week)
  const monJan4 = new Date(2027, 0, 4, 8, 0)
  assert.deepEqual(parseNoteQuestion('thứ hai mình học gì', monJan4), { kind: 'day', day: '2027-01-04' })
  assert.deepEqual(parseNoteQuestion('chủ nhật mình học gì', monJan4), { kind: 'day', day: '2027-01-03' })
  assert.deepEqual(parseNoteQuestion('thứ hai tuần trước mình học gì', monJan4), { kind: 'day', day: '2026-12-28' })
  assert.deepEqual(parseNoteQuestion('tuần trước mình học gì', monJan4), {
    kind: 'range', from: '2026-12-28', to: '2027-01-03', period: 'last_week',
  })

  // Leap day itself: 2028-02-29
  const leapDay = new Date(2028, 1, 29, 12, 0)
  assert.deepEqual(parseNoteQuestion('ngày 29/2 mình ghi gì', leapDay), { kind: 'day', day: '2028-02-29' })
  assert.deepEqual(parseNoteQuestion('what did I write on 1 March', leapDay), { kind: 'day', day: '2027-03-01' })

  // Invalid calendar date must not silently roll over to March
  assert.equal(parseNoteQuestion('ngày 31/2 mình ghi gì', sunMar1), null)
})

test('searchNotes ranks rare words above common ones, tolerates missing marks and long typos, and breaks ties newest first', () => {
  const notes = {
    '2026-12-20': [
      'học bài về docker container và image',
      'học bài về git branch và rebase',
      'ôn lại model cơ bản',
    ].join('\n'),
    '2026-12-25': [
      'học bài về convolution và stride cho CNN',
      'ghi chú về overfitting khi train model',
      'thử thêm model mới',
    ].join('\n'),
    '2026-12-28': [
      'self-attention dùng Q K V tính trọng số',
      'ôn lại đạo hàm riêng và gradient descent',
      'thử chạy model nhỏ',
    ].join('\n'),
    '2027-01-01': [
      'học bài về docker compose và network',
      'ma trận chuyển vị trong đại số',
      'mã hóa chuỗi utf8 trong python',
    ].join('\n'),
  }

  // Tie-break: two equally good docker lines -> newest day (2027-01-01) comes first
  const dockerHits = searchNotes(notes, 'docker')
  assert.equal(dockerHits.length, 2)
  assert.equal(dockerHits[0].day, '2027-01-01')
  assert.equal(dockerHits[1].day, '2026-12-20')

  // Missing Vietnamese marks match accented note
  const markless = searchNotes(notes, 'dao ham')
  assert.equal(markless[0]?.day, '2026-12-28')
  assert.match(markless[0]?.line, /đạo hàm/)

  // Accented query prefers exact diacritic match over folded collision
  const accented = searchNotes(notes, 'mã')
  assert.equal(accented[0]?.line, 'mã hóa chuỗi utf8 trong python')

  // Typo tolerance on longer words (>= 5 chars)
  assert.equal(searchNotes(notes, 'convolusion')[0]?.day, '2026-12-25')
  assert.equal(searchNotes(notes, 'overfiting')[0]?.day, '2026-12-25')
  assert.equal(searchNotes(notes, 'atention')[0]?.day, '2026-12-28')
  assert.equal(searchNotes(notes, 'doker')[0]?.day, '2027-01-01')

  // Short words do not fuzzy-collide
  assert.equal(searchNotes(notes, 'got').length, 0)

  // Rare word outranks common word: "overfitting" appears once, "model" appears 4 times
  const rareVsCommon = searchNotes(notes, 'model overfitting')
  assert.equal(rareVsCommon[0]?.line, 'ghi chú về overfitting khi train model')
  const rareOnly = searchNotes(
    {
      '2026-12-20': 'model alpha\nmodel beta\nmodel gamma',
      '2026-12-21': 'quaternion rotation',
      '2027-01-01': 'model delta',
    },
    'model quaternion',
  )
  assert.equal(rareOnly[0]?.line, 'quaternion rotation', 'rare word must outrank common word even on an older day')

  // Framing words ignored so "học bài về git" does not pull unrelated "học bài" lines
  const framed = searchNotes(notes, 'học bài về git')
  assert.equal(framed.length, 1)
  assert.match(framed[0].line, /git branch/)
})

test('PIP voice: every notes:* reply pool has >= 3 variants, <= 80 chars, no emoji, and pickReply never repeats twice in a row', () => {
  const noteKeys = Object.keys(REPLIES).filter(k => k.startsWith('notes:'))
  assert.ok(noteKeys.length >= 12)
  for (const key of noteKeys) {
    const pool = REPLIES[key]
    assert.ok(pool.length >= 3, `${key} needs >= 3 variants, got ${pool.length}`)
    for (const item of pool) {
      assert.ok(item.vi.length > 0 && item.vi.length <= 80, `${key} vi (${item.vi.length}): ${item.vi}`)
      assert.ok(item.en.length > 0 && item.en.length <= 80, `${key} en (${item.en.length}): ${item.en}`)
      assert.notEqual(item.vi, item.en, `${key} vi equals en`)
      assert.ok(!EMOJI.test(item.vi) && !EMOJI.test(item.en), `${key} contains emoji`)
    }
    let prev = null
    for (let i = 0; i < 8; i++) {
      const picked = pickReply(key).vi
      assert.notEqual(picked, prev, `${key} repeated back-to-back`)
      prev = picked
    }
  }
})

test('answerNoteQuestion handles empty notebook, missing day with nearest note, long notes, word-boundary truncation, tasks, and spoken bubble', () => {
  // 1. Empty notebook (both languages)
  for (const lang of ['vi', 'en']) {
    const res = answerNoteQuestion({ kind: 'day', day: '2027-01-01' }, {}, [], lang)
    assert.equal(res.suggestedCommand, 'join lab')
    assert.ok(res.spoken && !EMOJI.test(res.spoken))
    for (const s of sentencesOf(res.spoken)) assert.ok(s.length <= 80, `spoken sentence > 80 (${lang}): ${s}`)
    assert.match(res.lines.map(l => l.text).join('\n'), /01 \/ lab/)
  }

  // 2. Day with no note -> says so plainly + quotes latest day that has one; suggestedCommand is null
  const sampleNotes = {
    '2026-12-28': 'học convolution và pooling\nviết thử kernel 3x3',
    '2027-01-01': 'ôn lại docker compose',
  }
  for (const lang of ['vi', 'en']) {
    const miss = answerNoteQuestion({ kind: 'day', day: '2026-12-30' }, sampleNotes, [], lang)
    assert.equal(miss.suggestedCommand, null)
    const text = miss.lines.map(l => l.text).join('\n')
    assert.ok(text.includes('ôn lại docker compose'), 'quotes nearest (latest) day verbatim')
    assert.ok(miss.spoken && !EMOJI.test(miss.spoken))
    for (const s of sentencesOf(miss.spoken)) assert.ok(s.length <= 80, `miss spoken > 80 (${lang}): ${s}`)
  }

  // 3. Long note (> 6 lines, plus a very long line) -> max 6 quoted lines + footer with remaining count + 'join lab'
  const longLine = 'đây là một dòng ghi chú rất dài về mạng tích chập và cách tính kích thước đầu ra sau mỗi lớp conv2d với stride và padding khác nhau'
  const tenLines = [longLine, ...Array.from({ length: 9 }, (_, i) => `ghi chú số ${i + 2}`)].join('\n')
  for (const lang of ['vi', 'en']) {
    const res = answerNoteQuestion({ kind: 'day', day: '2027-01-02' }, { '2027-01-02': tenLines }, [], lang)
    assert.equal(res.suggestedCommand, 'join lab')
    // 1 opening + 1 day heading + 6 quoted lines + 1 footer = 9 lines
    assert.equal(res.lines.length, 9)
    const firstQuoted = res.lines[2].text.trim()
    assert.ok(firstQuoted.endsWith('…'), 'long line shortened with ellipsis')
    assert.ok(longLine.startsWith(firstQuoted.slice(0, -1)), 'quoted verbatim prefix, never rephrased')
    // Word boundary check: next char in original after the kept prefix must be whitespace
    assert.equal(longLine[firstQuoted.length - 1], ' ', `must cut at word boundary: "${firstQuoted}"`)
    const footer = res.lines.at(-1).text
    assert.match(footer, /4/)
    assert.match(footer, /lab/i)
    assert.ok(footer.trim().length <= 80, `footer > 80: ${footer}`)
  }

  // 4. Short note (<= 6 lines) -> no truncation footer, suggestedCommand is null
  const shortRes = answerNoteQuestion({ kind: 'day', day: '2027-01-01' }, sampleNotes, [], 'vi')
  assert.equal(shortRes.suggestedCommand, null)
  assert.ok(shortRes.lines.some(l => l.text.includes('ôn lại docker compose')))

  // 5. Tasks: todo, done, all, all_done, none_done, empty, > 6 truncation
  const tasks = [
    { id: '1', text: 'làm bài tập CNN', done: false },
    { id: '2', text: 'đọc chương 4 Python', done: true },
    { id: '3', text: 'cài docker trên máy', done: false },
  ]
  const todoRes = answerNoteQuestion({ kind: 'tasks', filter: 'todo' }, {}, tasks, 'vi')
  assert.equal(todoRes.suggestedCommand, null)
  assert.ok(todoRes.lines.some(l => l.text.includes('[ ] làm bài tập CNN')))
  assert.ok(!todoRes.lines.some(l => l.text.includes('đọc chương 4 Python')))

  const doneRes = answerNoteQuestion({ kind: 'tasks', filter: 'done' }, {}, tasks, 'en')
  assert.equal(doneRes.suggestedCommand, null)
  assert.ok(doneRes.lines.some(l => l.text.includes('[x] đọc chương 4 Python')))
  assert.ok(!doneRes.lines.some(l => l.text.includes('làm bài tập CNN')))

  const allDoneRes = answerNoteQuestion(
    { kind: 'tasks', filter: 'todo' },
    {},
    [{ id: '1', text: 'xong bài 1', done: true }],
    'vi',
  )
  assert.equal(allDoneRes.suggestedCommand, null)
  assert.equal(allDoneRes.tutorState, 'encouraging')

  const emptyTasksRes = answerNoteQuestion({ kind: 'tasks', filter: 'all' }, {}, [], 'en')
  assert.equal(emptyTasksRes.suggestedCommand, 'join lab')

  const manyTasks = Array.from({ length: 8 }, (_, i) => ({ id: String(i), text: `task ${i + 1}`, done: false }))
  const manyTasksRes = answerNoteQuestion({ kind: 'tasks', filter: 'todo' }, {}, manyTasks, 'en')
  assert.equal(manyTasksRes.suggestedCommand, 'join lab')
  assert.match(manyTasksRes.lines.at(-1).text, /2 more tasks/)

  // 6. Summary
  const sumRes = answerNoteQuestion({ kind: 'summary' }, sampleNotes, tasks, 'en')
  assert.equal(sumRes.suggestedCommand, null)
  assert.match(sumRes.lines.map(l => l.text).join('\n'), /2 days/)

  // 7. shortenQuote edge case: unbroken long token still truncates cleanly with ellipsis
  assert.equal(shortenQuote('a'.repeat(120), 20).length, 20)
  assert.ok(shortenQuote('a'.repeat(120), 20).endsWith('…'))
})

test('strange or broken storage never throws and falls back cleanly to empty notebook', t => {
  const prevWindow = globalThis.window
  t.after(() => { globalThis.window = prevWindow })

  // Missing window
  globalThis.window = undefined
  const noWin = answerFromNotes('hôm qua mình học gì', 'vi', SAT_JAN_2_2027)
  assert.equal(noWin?.suggestedCommand, 'join lab')

  // Broken JSON & wrong shapes in localStorage
  for (const broken of ['{broken', '[]', 'null', '123', '{"bad":"day","2027-01-01":42,"2027-01-02":"   "}']) {
    const mock = makeStorage({ 'softlab.room.study.v1': broken, 'softlab.room.tasks.v1': broken })
    globalThis.window = { localStorage: mock.localStorage }
    const dayRes = answerFromNotes('hôm qua mình học gì', 'vi', SAT_JAN_2_2027)
    assert.equal(dayRes?.suggestedCommand, 'join lab', `broken study JSON: ${broken}`)
    const taskRes = answerFromNotes('my tasks', 'en', SAT_JAN_2_2027)
    assert.equal(taskRes?.suggestedCommand, 'join lab', `broken tasks JSON: ${broken}`)
    assert.equal(mock.writes, 0, 'never writes back to storage')
  }

  // Throwing storage (private browsing)
  globalThis.window = { get localStorage() { throw new Error('blocked') } }
  const priv = answerFromNotes('mình ghi được mấy ngày rồi', 'vi', SAT_JAN_2_2027)
  assert.equal(priv?.suggestedCommand, 'join lab')
})

test('full path through PipTutorEngine.ask works before AND after intent model loads, avoids how-to hijack, and keeps privacy intact', async t => {
  const prevWindow = globalThis.window
  t.after(() => { globalThis.window = prevWindow })

  const mock = makeStorage({
    'softlab.room.study.v1': JSON.stringify({
      '2026-12-28': 'học convolution và kernel size\nôn git rebase ở github',
      '2027-01-01': 'đọc tài liệu docker compose\nthử nghiệm attention mechanism',
      '2027-01-02': 'học bài mới về transformer',
    }),
    'softlab.room.tasks.v1': JSON.stringify([
      { id: 't1', text: 'luyện bài CNN', done: false },
      { id: 't2', text: 'đẩy code lên repo', done: true },
    ]),
  })
  globalThis.window = { localStorage: mock.localStorage }

  const tutor = new PipTutorEngine()

  // Before intent model loads (!modelReady), notebook questions MUST still answer cleanly!
  assert.equal(isIntentModelReady(), false)
  const beforeLoad = tutor.ask('hôm qua mình học gì', 'vi', 0.2, 0.1, undefined, undefined, SAT_JAN_2_2027)
  assert.ok(beforeLoad.lines.some(l => l.text.includes('đọc tài liệu docker compose')))
  assert.equal(beforeLoad.suggestedCommand, null)

  // Now load intent model + books and test the full routing stack
  await loadIntentModel()
  setLoadedBookLibrary(seedLibraryRuntime(loadAllBookFiles()))

  let smallTalkCalls = 0
  const bktBefore = JSON.stringify(tutor.bkt.exportState())
  const teachingBefore = JSON.stringify(tutor.teaching.exportState())

  // 1. Personal notes/tasks questions that room/howToRouting.ts would otherwise swallow
  const gitRes = tutor.ask('trong sổ tay có gì về git không', 'vi', 0.2, 0.1, undefined, () => { smallTalkCalls++; return undefined }, SAT_JAN_2_2027)
  assert.ok(gitRes.lines.some(l => l.text.includes('ôn git rebase ở github')), 'not swallowed by how-to')

  const githubRes = tutor.ask('tìm trong ghi chú về github', 'vi', 0.2, 0.1, undefined, () => { smallTalkCalls++; return undefined }, SAT_JAN_2_2027)
  assert.ok(githubRes.lines.some(l => l.text.includes('ôn git rebase ở github')), 'github note search not swallowed by compute_node how-to')

  const taskRes = tutor.ask('xem việc cần làm của mình', 'vi', 0.2, 0.1, undefined, () => { smallTalkCalls++; return undefined }, SAT_JAN_2_2027)
  assert.ok(taskRes.lines.some(l => l.text.includes('[ ] luyện bài CNN')), 'tasks not swallowed by notebook how-to')

  const enTaskRes = tutor.ask('what are my tasks', 'en', 0.2, 0.1, undefined, () => { smallTalkCalls++; return undefined }, SAT_JAN_2_2027)
  assert.ok(enTaskRes.lines.some(l => l.text.includes('luyện bài CNN')))

  const todayLearned = tutor.ask('hôm nay học được gì', 'vi', 0.2, 0.1, undefined, () => { smallTalkCalls++; return undefined }, SAT_JAN_2_2027)
  assert.ok(todayLearned.lines.some(l => l.text.includes('học bài mới về transformer')))

  // Privacy: notes answers never write storage, never trigger small talk, never mutate BKT or teaching state
  assert.equal(mock.writes, 0)
  assert.equal(smallTalkCalls, 0)
  assert.equal(JSON.stringify(tutor.bkt.exportState()), bktBefore)
  assert.equal(JSON.stringify(tutor.teaching.exportState()), teachingBefore)

  // 2. How-to about the notebook STILL works as before
  const howToUse = tutor.ask('how do I use the notebook', 'en', 0.2, 0.1, undefined, undefined, SAT_JAN_2_2027)
  assert.equal(howToUse.suggestedCommand, 'join lab')
  assert.ok(!howToUse.lines.some(l => l.text.includes('docker compose')))

  const howToAdd = tutor.ask('how do I add a task in the notebook', 'en', 0.2, 0.1, undefined, undefined, SAT_JAN_2_2027)
  assert.equal(howToAdd.suggestedCommand, 'join lab')
  assert.ok(!howToAdd.lines.some(l => l.text.includes('luyện bài CNN')))

  // 3. Shelf books STILL answer conceptual lesson questions
  const bookQ = tutor.ask('overfitting là gì', 'vi', 0.2, 0.1, undefined, undefined, SAT_JAN_2_2027)
  assert.match(bookQ.suggestedCommand ?? '', /^pip read /)

  // 4. Small talk / 2nd-person STILL goes to the old path (not notes!)
  const smallTalk = tutor.ask('bạn làm được gì', 'vi', 0.2, 0.1, undefined, undefined, SAT_JAN_2_2027)
  assert.ok(!smallTalk.lines.some(l => l.text.includes('luyện bài CNN')))
  assert.ok(!smallTalk.lines.some(l => l.text.includes('docker compose')))

  // 5. End-to-end checks for new review scenarios through PipTutorEngine.ask
  const notFoundApple = tutor.ask('trong sổ có gì về quả táo không', 'vi', 0.2, 0.1, undefined, undefined, SAT_JAN_2_2027)
  assert.ok(!notFoundApple.lines.some(l => l.text.includes('transformer')))
  const lastTimeRes = tutor.ask('lần trước mình học gì', 'vi', 0.2, 0.1, undefined, undefined, SAT_JAN_2_2027)
  assert.ok(lastTimeRes.lines.some(l => l.text.includes('đọc tài liệu docker compose')), 'lần trước skips today (2027-01-02) to 2027-01-01')
  assert.ok(!lastTimeRes.lines.some(l => l.text.includes('transformer')))
  const scopedElsewhere = tutor.ask('hôm qua mình ghi gì về git', 'vi', 0.2, 0.1, undefined, undefined, SAT_JAN_2_2027)
  assert.ok(scopedElsewhere.lines.some(l => l.text.includes('ôn git rebase ở github')), 'quotes where git IS elsewhere')
  assert.ok(scopedElsewhere.lines.some(l => l.text.includes('không thấy')))
  const todayTodo = tutor.ask('hôm nay phải làm gì', 'vi', 0.2, 0.1, undefined, undefined, SAT_JAN_2_2027)
  assert.ok(todayTodo.lines.some(l => l.text.includes('[ ] luyện bài CNN')))
  const howToEnter = tutor.ask('hôm nay phải làm sao để vào lab', 'vi', 0.2, 0.1, undefined, undefined, SAT_JAN_2_2027)
  assert.ok(!howToEnter.lines.some(l => l.text.includes('luyện bài CNN')))
})

// =============================================================================
// Review regression suites: 6 problem families, >= 40 further phrasings each
// (VI with marks, without marks, Northern/Southern casual, English).
// =============================================================================

const FAMILY1_FALSE_CLAIM_AND_OR = [
  // Exact review case + 20+ false-claim queries (none may match unrelated common-word lines)
  { query: 'trong sổ có gì về quả táo không', subject: 'quả táo', expectHit: false },
  { query: 'trong so co gi ve qua tao khong', subject: 'qua tao', expectHit: false },
  { query: 'mình có ghi gì về quả táo không', subject: 'quả táo', expectHit: false },
  { query: 'tui ghi gì về quả lê không', subject: 'quả lê', expectHit: false },
  { query: 'trong sổ có ghi quả xoài ko', subject: 'quả xoài', expectHit: false },
  { query: 'tớ có note gì về quả nho không', subject: 'quả nho', expectHit: false },
  { query: 'ghi chú của mình về quả dứa', subject: 'quả dứa', expectHit: false },
  { query: 'cho xem ghi chú về quả mận', subject: 'quả mận', expectHit: false },
  { query: 'trong sổ có gì về con mèo không', subject: 'con mèo', expectHit: false },
  { query: 'trong so co gi ve con meo ko', subject: 'con meo', expectHit: false },
  { query: 'mình ghi gì về mạng lượng tử', subject: 'mạng lượng tử', expectHit: false },
  { query: 'tìm trong ghi chú học tăng cường', subject: 'học tăng cường', expectHit: false },
  { query: 'tui note gì về học sâu chưa', subject: 'học sâu', expectHit: false },
  { query: 'trong sổ có gì về đạo hàm bậc ba không', subject: 'đạo hàm bậc ba', expectHit: false },
  { query: 'notes about red apple', subject: 'red apple', expectHit: false },
  { query: 'any notes on green banana?', subject: 'green banana', expectHit: false },
  { query: 'did I write anything about linear algebra', subject: 'linear algebra', expectHit: false },
  { query: 'search my notes for docker swarm', subject: 'docker swarm', expectHit: false },
  { query: 'what did I note about git cherrypick', subject: 'git cherrypick', expectHit: false },
  { query: 'any notes on deep reinforcement?', subject: 'deep reinforcement', expectHit: false },
  { query: 'ghi chú về nước cam ép', subject: 'nước cam ép', expectHit: false },
  // 22+ multi-subject OR phrasings joined by với / và / hoặc / hay / and / or (lines on either count)
  { query: 'trong sổ có gì về git với docker không', subject: 'git với docker', expectHit: true, want: ['git', 'docker'] },
  { query: 'trong so co gi ve git voi docker ko', subject: 'git voi docker', expectHit: true, want: ['git', 'docker'] },
  { query: 'mình ghi gì về git và docker', subject: 'git và docker', expectHit: true, want: ['git', 'docker'] },
  { query: 'minh ghi gi ve git va docker', subject: 'git va docker', expectHit: true, want: ['git', 'docker'] },
  { query: 'tui ghi gì về git hoặc docker', subject: 'git hoặc docker', expectHit: true, want: ['git', 'docker'] },
  { query: 'tui ghi gi ve git hoac docker', subject: 'git hoac docker', expectHit: true, want: ['git', 'docker'] },
  { query: 'tớ có ghi về git hay docker không', subject: 'git hay docker', expectHit: true, want: ['git', 'docker'] },
  { query: 't note gi ve git hay docker', subject: 'git hay docker', expectHit: true, want: ['git', 'docker'] },
  { query: 'notes about git and docker', subject: 'git and docker', expectHit: true, want: ['git', 'docker'] },
  { query: 'any notes on git or docker?', subject: 'git or docker', expectHit: true, want: ['git', 'docker'] },
  { query: 'what did I write about git and docker', subject: 'git and docker', expectHit: true, want: ['git', 'docker'] },
  { query: 'search my notes for git or docker', subject: 'git or docker', expectHit: true, want: ['git', 'docker'] },
  { query: 'ghi chú của mình về python với docker', subject: 'python với docker', expectHit: true, want: ['python', 'docker'] },
  { query: 'cho xem ghi chú về python và git', subject: 'python và git', expectHit: true, want: ['python', 'git'] },
  { query: 'trong sổ có gì về quả táo hay quả cam không', subject: 'quả táo hay quả cam', expectHit: true, want: ['cam'] },
  { query: 'trong sổ có ghi quả táo hoặc quả cam ko', subject: 'quả táo hoặc quả cam', expectHit: true, want: ['cam'] },
  { query: 'mình ghi gì về quả cam với docker', subject: 'quả cam với docker', expectHit: true, want: ['cam', 'docker'] },
  { query: 'tui học gì về convolution và attention', subject: 'convolution và attention', expectHit: true, want: ['convolution', 'attention'] },
  { query: 'tìm trong ghi chú convolution hay attention', subject: 'convolution hay attention', expectHit: true, want: ['convolution', 'attention'] },
  { query: 'did I note anything about convolution or docker', subject: 'convolution or docker', expectHit: true, want: ['convolution', 'docker'] },
  { query: 'notes on học máy và docker', subject: 'học máy và docker', expectHit: true, want: ['học máy', 'docker'] },
  { query: 'any notes on red apple or red orange?', subject: 'red apple or red orange', expectHit: true, want: ['orange'] },
]

test('Family 1: IDF coverage blocks false claims (quả táo != quả cam) and conjunction OR matches either subject (>= 40 phrasings)', () => {
  assert.ok(FAMILY1_FALSE_CLAIM_AND_OR.length >= 42)
  const notes = {
    '2026-12-20': 'mua quả cam cho mẹ\nchơi với con chó ngoài sân\nbought red orange at market',
    '2026-12-24': 'học bài về git branch và rebase\nôn tập linear regression cơ bản',
    '2026-12-28': 'học bài về docker compose và network\ntạo file mới trong python',
    '2026-12-30': 'mạng máy tính tầng TCP\nôn tập học máy tuần 3\nhọc convolution cho CNN',
    '2027-01-01': 'self-attention tính Q K V\nđạo hàm cơ bản trong giải tích',
  }

  for (const item of FAMILY1_FALSE_CLAIM_AND_OR) {
    const parsed = parseNoteQuestion(item.query, SAT_JAN_2_2027)
    assert.equal(parsed?.kind, 'subject', `parse failed for "${item.query}"`)
    assert.equal(parsed.subject.toLowerCase(), item.subject.toLowerCase(), `subject mismatch for "${item.query}"`)
    const hits = searchNotes(notes, parsed.subject)
    if (!item.expectHit) {
      assert.equal(hits.length, 0, `FALSE CLAIM for "${item.query}" -> quoted "${hits[0]?.line}"`)
      const reply = answerNoteQuestion(parsed, notes, [], 'vi')
      assert.ok(!reply.lines.some(l => l.text.includes('quả cam')), `must not quote quả cam for "${item.query}"`)
    } else {
      assert.ok(hits.length > 0, `expected hits for "${item.query}"`)
      const combined = hits.map(h => h.line.toLowerCase()).join('\n')
      for (const kw of item.want) {
        assert.ok(combined.includes(kw), `expected "${kw}" in hits for "${item.query}", got:\n${combined}`)
      }
    }
  }
})

// Family 2: Latest & "lần trước"/"last time" (before today when today has a page) — 48 phrasings
const FAMILY2_LATEST = [
  // Exact 8 review phrasings
  ['lần trước mình học gì', true],
  ['bữa trước tui học cái gì', true],
  ['hôm bữa mình ghi gì', true],
  ['dạo này mình học gì', false],
  ['gần đây', false],
  ['mình đang học tới đâu rồi', false],
  ['lately', false],
  ['where did I leave off', false],
  // 40+ further phrasings (VI marks, markless, Northern/Southern, English)
  ['lan truoc minh hoc gi', true],
  ['lần trước tui ghi gì', true],
  ['lan truoc tui ghi gi', true],
  ['lần trước tớ học cái gì', true],
  ['lần trước t học gì', true],
  ['lần trước em ghi gì', true],
  ['lần trước học gì', true],
  ['lần trước ghi gì', true],
  ['bữa trước mình ghi gì', true],
  ['bua truoc tui hoc cai gi', true],
  ['bữa trước tớ học gì', true],
  ['bữa trước học gì', true],
  ['bua truoc ghi gi', true],
  ['hôm bữa tui học gì', true],
  ['hom bua minh ghi gi', true],
  ['hôm bữa tớ ghi cái gì', true],
  ['hôm bữa học gì', true],
  ['hôm trước mình học gì', true],
  ['hom truoc tui ghi gi', true],
  ['hôm trước tớ ghi cái gì', true],
  ['trang trước mình ghi gì', true],
  ['what did I learn last time', true],
  ['what did I write last time', true],
  ['what did I study last time', true],
  ['last time I studied', true],
  ['last time I wrote', true],
  ['my previous note', true],
  ['previous page in my notebook', true],
  ['dao nay minh hoc gi', false],
  ['dạo này tui ghi gì', false],
  ['dạo này tớ học được gì', false],
  ['dạo này học gì', false],
  ['dạo này', false],
  ['gan day', false],
  ['gần đây mình học gì', false],
  ['gan day tui ghi gi', false],
  ['gần đây tớ ghi được gì', false],
  ['mình học tới đâu rồi', false],
  ['minh dang hoc toi dau roi', false],
  ['tui đang học tới đâu rồi', false],
  ['tớ đang học đến đâu rồi', false],
  ['đang học tới đâu rồi', false],
  ['học đến đâu rồi', false],
  ['mình ghi tới đâu rồi', false],
  ['recently', false],
  ['what did I learn lately', false],
  ['what have I studied lately', false],
  ['what did I note recently', false],
  ['where did I leave off?', false],
  ['where did I stop', false],
  ['where was I in my notes', false],
]

test('Family 2: latest & before-today ("lần trước"/"last time") across >= 48 real phrasings', () => {
  assert.ok(FAMILY2_LATEST.length >= 48)
  for (const [query, expectBefore] of FAMILY2_LATEST) {
    const parsed = parseNoteQuestion(query, SAT_JAN_2_2027)
    assert.deepEqual(
      parsed,
      expectBefore ? { kind: 'latest', before: '2027-01-02' } : { kind: 'latest' },
      `Family 2 mismatch for "${query}"`,
    )
  }

  // Answer check: today (2027-01-02) has a page AND yesterday (2027-01-01) has a page
  const notesWithToday = {
    '2026-12-28': 'học convolution',
    '2027-01-01': 'ôn docker compose',
    '2027-01-02': 'ghi chú hôm nay về transformer',
  }
  const lastTimeReply = answerNoteQuestion(parseNoteQuestion('lần trước mình học gì', SAT_JAN_2_2027), notesWithToday, [], 'vi')
  assert.ok(lastTimeReply.lines.some(l => l.text.includes('ôn docker compose')), 'lần trước quotes day before today')
  assert.ok(!lastTimeReply.lines.some(l => l.text.includes('transformer')), 'lần trước skips today')

  const latelyReply = answerNoteQuestion(parseNoteQuestion('dạo này mình học gì', SAT_JAN_2_2027), notesWithToday, [], 'vi')
  assert.ok(latelyReply.lines.some(l => l.text.includes('transformer')), 'dạo này includes today')

  // When today has NO page, "lần trước" still picks the latest existing page (2027-01-01)
  const notesWithoutToday = { '2026-12-28': 'học convolution', '2027-01-01': 'ôn docker compose' }
  const noTodayReply = answerNoteQuestion(parseNoteQuestion('what did I learn last time', SAT_JAN_2_2027), notesWithoutToday, [], 'en')
  assert.ok(noTodayReply.lines.some(l => l.text.includes('ôn docker compose')))
})

// Family 3: Day, week, or month AND subject — 44 phrasings
const YESTERDAY_SCOPE = { kind: 'day', day: '2027-01-01' }
const TODAY_SCOPE = { kind: 'day', day: '2027-01-02' }
const DEC28_SCOPE = { kind: 'day', day: '2026-12-28' }
const THIS_WEEK_SCOPE = { kind: 'range', from: '2026-12-28', to: '2027-01-03', period: 'this_week' }
const LAST_WEEK_SCOPE = { kind: 'range', from: '2026-12-21', to: '2026-12-27', period: 'last_week' }
const DEC_SCOPE = { kind: 'range', from: '2026-12-01', to: '2026-12-31', period: 'month' }
const LAST_MONTH_SCOPE = { kind: 'range', from: '2026-12-01', to: '2026-12-31', period: 'last_month' }
const THIS_MONTH_SCOPE = { kind: 'range', from: '2027-01-01', to: '2027-01-31', period: 'this_month' }

const FAMILY3_SCOPED_SUBJECT = [
  // Exact 2 review phrasings
  ['hôm qua mình ghi gì về docker', 'docker', YESTERDAY_SCOPE],
  ['tuần này có ghi gì về git không', 'git', THIS_WEEK_SCOPE],
  // 42 further phrasings across day, weekday, date, week, month + subject (all orders, VI/EN/markless)
  ['hom qua minh ghi gi ve docker', 'docker', YESTERDAY_SCOPE],
  ['hôm qua tui học gì về docker', 'docker', YESTERDAY_SCOPE],
  ['bữa qua tớ ghi gì về git', 'git', YESTERDAY_SCOPE],
  ['hôm qua có ghi gì về python không', 'python', YESTERDAY_SCOPE],
  ['hôm qua có học gì về convolution không', 'convolution', YESTERDAY_SCOPE],
  ['hôm qua có ghi docker không', 'docker', YESTERDAY_SCOPE],
  ['hôm nay mình ghi gì về attention', 'attention', TODAY_SCOPE],
  ['hom nay tui note gi ve git', 'git', TODAY_SCOPE],
  ['hôm nay trong sổ có gì về docker không', 'docker', TODAY_SCOPE],
  ['ngày 28/12 mình ghi gì về convolution', 'convolution', DEC28_SCOPE],
  ['ngay 28/12 tui co ghi ve git khong', 'git', DEC28_SCOPE],
  ['thứ hai mình học gì về docker', 'docker', DEC28_SCOPE],
  ['thu 2 minh ghi gi ve git', 'git', DEC28_SCOPE],
  ['mình ghi gì về docker hôm qua', 'docker', YESTERDAY_SCOPE],
  ['tui học gì về git hôm qua', 'git', YESTERDAY_SCOPE],
  ['docker hôm qua mình ghi gì', 'docker', YESTERDAY_SCOPE],
  ['git hôm qua tui note sao nhỉ', 'git', YESTERDAY_SCOPE],
  ['tuần này mình ghi gì về git', 'git', THIS_WEEK_SCOPE],
  ['tuan nay co ghi gi ve git ko', 'git', THIS_WEEK_SCOPE],
  ['tuần này tui học gì về docker', 'docker', THIS_WEEK_SCOPE],
  ['tuần này trong sổ có gì về python không', 'python', THIS_WEEK_SCOPE],
  ['trong sổ tuần này có gì về git không', 'git', THIS_WEEK_SCOPE],
  ['tuần trước mình ghi gì về convolution', 'convolution', LAST_WEEK_SCOPE],
  ['tuan truoc tui hoc gi ve docker', 'docker', LAST_WEEK_SCOPE],
  ['tuần trước có ghi gì về git không', 'git', LAST_WEEK_SCOPE],
  ['tháng 12 mình ghi gì về docker', 'docker', DEC_SCOPE],
  ['thang 12 minh hoc gi ve python', 'python', DEC_SCOPE],
  ['tháng 12 có ghi gì về git không', 'git', DEC_SCOPE],
  ['tháng trước mình học gì về convolution', 'convolution', LAST_MONTH_SCOPE],
  ['thang truoc tui ghi gi ve docker', 'docker', LAST_MONTH_SCOPE],
  ['tháng này có ghi gì về attention không', 'attention', THIS_MONTH_SCOPE],
  ['thang nay minh ghi gi ve git', 'git', THIS_MONTH_SCOPE],
  ['what did I write about docker yesterday', 'docker', YESTERDAY_SCOPE],
  ['what did I note about git this week', 'git', THIS_WEEK_SCOPE],
  ['did I write anything about git this week', 'git', THIS_WEEK_SCOPE],
  ['did I learn anything about docker last week', 'docker', LAST_WEEK_SCOPE],
  ['what did I learn about python in December', 'python', DEC_SCOPE],
  ['did I write about convolution last month', 'convolution', LAST_MONTH_SCOPE],
  ['any notes on git this week?', 'git', THIS_WEEK_SCOPE],
  ['notes about docker from yesterday', 'docker', YESTERDAY_SCOPE],
  ["this week's notes on git", 'git', THIS_WEEK_SCOPE],
  ['yesterday what did I note about docker', 'docker', YESTERDAY_SCOPE],
]

test('Family 3: day/week/month + subject searches only in that time and quotes elsewhere on miss (>= 44 phrasings)', () => {
  assert.ok(FAMILY3_SCOPED_SUBJECT.length >= 44)
  for (const [query, subject, within] of FAMILY3_SCOPED_SUBJECT) {
    assert.deepEqual(
      parseNoteQuestion(query, SAT_JAN_2_2027),
      { kind: 'subject', subject, asksWhen: false, within },
      `Family 3 parse mismatch for "${query}"`,
    )
  }

  const notes = {
    '2026-12-20': 'học git branch cơ bản',
    '2026-12-28': 'ôn docker compose trên server',
    '2027-01-01': 'đọc tài liệu docker network',
  }

  // 1. Found in that time -> quotes ONLY yesterday's docker line, not Dec 28
  const inTime = answerNoteQuestion(parseNoteQuestion('hôm qua mình ghi gì về docker', SAT_JAN_2_2027), notes, [], 'vi')
  assert.ok(inTime.lines.some(l => l.text.includes('docker network')))
  assert.ok(!inTime.lines.some(l => l.text.includes('docker compose')))

  // 2. Not in that time (this week has no git), IS elsewhere (Dec 20) -> says so and quotes Dec 20
  for (const [lang, q] of [['vi', 'tuần này có ghi gì về git không'], ['en', 'did I write anything about git this week']]) {
    const elsewhere = answerNoteQuestion(parseNoteQuestion(q, SAT_JAN_2_2027), notes, [], lang)
    const full = elsewhere.lines.map(l => l.text).join('\n')
    assert.ok(full.includes('học git branch cơ bản'), `must quote elsewhere match (${lang})`)
    assert.ok(full.includes('20/12/2026') || full.includes('20 Dec 2026'), `must show elsewhere date (${lang})`)
    assert.ok(elsewhere.spoken && !EMOJI.test(elsewhere.spoken))
    for (const s of sentencesOf(elsewhere.spoken)) assert.ok(s.length <= 80, `spoken > 80 (${lang}): ${s}`)
  }

  // 3. Not in that time AND not anywhere -> plain miss
  const nowhere = answerNoteQuestion(parseNoteQuestion('hôm qua mình ghi gì về rust', SAT_JAN_2_2027), notes, [], 'en')
  assert.ok(!nowhere.lines.some(l => l.text.includes('docker')))
})

// Family 4: Months — 46 phrasings
const JAN2027_SCOPE = { kind: 'range', from: '2027-01-01', to: '2027-01-31', period: 'month' }
const NOV2026_SCOPE = { kind: 'range', from: '2026-11-01', to: '2026-11-30', period: 'month' }
const DEC2025_SCOPE = { kind: 'range', from: '2025-12-01', to: '2025-12-31', period: 'month' }
const MAY2026_SCOPE = { kind: 'range', from: '2026-05-01', to: '2026-05-31', period: 'month' }
const FEB2026_SCOPE = { kind: 'range', from: '2026-02-01', to: '2026-02-28', period: 'month' }

const FAMILY4_MONTHS = [
  // Exact 5 review phrasings
  ['tháng 12 mình học gì', DEC_SCOPE],
  ['tháng trước', LAST_MONTH_SCOPE],
  ['tháng này', THIS_MONTH_SCOPE],
  ['in December', DEC_SCOPE],
  ['last month', LAST_MONTH_SCOPE],
  // 41 further phrasings (VI marks, markless, Northern/Southern, spelled months, years, English)
  ['thang 12 minh hoc gi', DEC_SCOPE],
  ['tháng 12 tui ghi gì', DEC_SCOPE],
  ['thang 12 tui ghi gi', DEC_SCOPE],
  ['tháng 12 tớ học được gì', DEC_SCOPE],
  ['tháng 12 em ghi gì', DEC_SCOPE],
  ['tháng 12 học gì', DEC_SCOPE],
  ['tháng 12 ghi gì', DEC_SCOPE],
  ['tháng 12', DEC_SCOPE],
  ['thang 12', DEC_SCOPE],
  ['tháng mười hai mình học gì', DEC_SCOPE],
  ['tháng chạp tui ghi gì', DEC_SCOPE],
  ['tháng 1 mình ghi gì', JAN2027_SCOPE],
  ['tháng giêng mình học gì', JAN2027_SCOPE],
  ['tháng một tui ghi gì', JAN2027_SCOPE],
  ['tháng 11 mình học gì', NOV2026_SCOPE],
  ['thang 11 tui ghi gi', NOV2026_SCOPE],
  ['tháng 2 mình ghi gì', FEB2026_SCOPE],
  ['tháng 5 tui học gì', MAY2026_SCOPE],
  ['tháng 12 năm 2025 mình học gì', DEC2025_SCOPE],
  ['thang 12/2025 tui ghi gi', DEC2025_SCOPE],
  ['tháng trước mình học gì', LAST_MONTH_SCOPE],
  ['thang truoc minh hoc gi', LAST_MONTH_SCOPE],
  ['tháng trước tui ghi gì', LAST_MONTH_SCOPE],
  ['tháng rồi mình học gì', LAST_MONTH_SCOPE],
  ['thang roi tui ghi gi', LAST_MONTH_SCOPE],
  ['thang truoc', LAST_MONTH_SCOPE],
  ['tháng này mình học được gì', THIS_MONTH_SCOPE],
  ['thang nay tui ghi gi', THIS_MONTH_SCOPE],
  ['tháng này tớ ghi gì', THIS_MONTH_SCOPE],
  ['thang nay', THIS_MONTH_SCOPE],
  ['ghi chú tháng 12 của mình', DEC_SCOPE],
  ['ghi chú tháng trước', LAST_MONTH_SCOPE],
  ['this month', THIS_MONTH_SCOPE],
  ["this month's notes", THIS_MONTH_SCOPE],
  ["last month's notes", LAST_MONTH_SCOPE],
  ['what did I learn in December', DEC_SCOPE],
  ['what did I write last month', LAST_MONTH_SCOPE],
  ['what did I study this month', THIS_MONTH_SCOPE],
  ['notes from November', NOV2026_SCOPE],
  ['December notes', DEC_SCOPE],
  ['in May', MAY2026_SCOPE],
  ['notes from December 2025', DEC2025_SCOPE],
]

test('Family 4: months work like week ranges, including misses and year boundaries (>= 46 phrasings)', () => {
  assert.ok(FAMILY4_MONTHS.length >= 46)
  for (const [query, expected] of FAMILY4_MONTHS) {
    assert.deepEqual(parseNoteQuestion(query, SAT_JAN_2_2027), expected, `Family 4 mismatch for "${query}"`)
  }

  const notes = {
    '2026-12-10': 'học git cơ bản',
    '2026-12-28': 'học convolution',
    '2027-01-01': 'học docker compose',
  }
  const decHit = answerNoteQuestion(parseNoteQuestion('tháng 12 mình học gì', SAT_JAN_2_2027), notes, [], 'vi')
  const decText = decHit.lines.map(l => l.text).join('\n')
  assert.ok(decText.includes('học convolution') && decText.includes('học git cơ bản'))
  assert.ok(!decText.includes('docker compose'))

  // Month miss uses the shared nearest-entry miss handler
  for (const [lang, q] of [['vi', 'tháng 11 mình học gì'], ['en', 'notes from November']]) {
    const miss = answerNoteQuestion(parseNoteQuestion(q, SAT_JAN_2_2027), notes, [], lang)
    assert.equal(miss.suggestedCommand, null)
    assert.ok(miss.lines.some(l => l.text.includes('học docker compose')), `month miss must quote nearest (${lang})`)
    for (const s of sentencesOf(miss.spoken)) assert.ok(s.length <= 80, `month miss spoken > 80 (${lang}): ${s}`)
  }
})

// Family 5: Subject first or other orders — 47 phrasings
const FAMILY5_ORDERS = [
  // Exact 7 review phrasings
  ['ghi chú của mình về học máy', { kind: 'subject', subject: 'học máy', asksWhen: false }],
  ['git với docker mình ghi ngày nào', { kind: 'subject', subject: 'git với docker', asksWhen: true }],
  ['convolution mình ghi sao nhỉ', { kind: 'subject', subject: 'convolution', asksWhen: false }],
  ['any notes on overfiting?', { kind: 'subject', subject: 'overfiting', asksWhen: false }],
  ['notes about git', { kind: 'subject', subject: 'git', asksWhen: false }],
  ['docker mình học hôm nào', { kind: 'subject', subject: 'docker', asksWhen: true }],
  ['cho xem ghi chú về docker', { kind: 'subject', subject: 'docker', asksWhen: false }],
  // 40 further phrasings across all alternate orders (VI marks, markless, Northern/Southern, EN)
  ['ghi chu cua minh ve hoc may', { kind: 'subject', subject: 'hoc may', asksWhen: false }],
  ['ghi chú của tui về docker', { kind: 'subject', subject: 'docker', asksWhen: false }],
  ['ghi chú của tớ về đạo hàm', { kind: 'subject', subject: 'đạo hàm', asksWhen: false }],
  ['ghi chú về học máy', { kind: 'subject', subject: 'học máy', asksWhen: false }],
  ['ghi chu ve git', { kind: 'subject', subject: 'git', asksWhen: false }],
  ['những ghi chú của mình về python', { kind: 'subject', subject: 'python', asksWhen: false }],
  ['các ghi chú về attention', { kind: 'subject', subject: 'attention', asksWhen: false }],
  ['sổ học của mình về docker', { kind: 'subject', subject: 'docker', asksWhen: false }],
  ['cho mình xem ghi chú về docker', { kind: 'subject', subject: 'docker', asksWhen: false }],
  ['cho tui coi ghi chú về git', { kind: 'subject', subject: 'git', asksWhen: false }],
  ['cho t xem ghi chu ve python', { kind: 'subject', subject: 'python', asksWhen: false }],
  ['cho xem ghi chú của mình về học máy', { kind: 'subject', subject: 'học máy', asksWhen: false }],
  ['coi ghi chú về overfitting', { kind: 'subject', subject: 'overfitting', asksWhen: false }],
  ['đọc lại ghi chú về convolution', { kind: 'subject', subject: 'convolution', asksWhen: false }],
  ['mở ghi chú về docker', { kind: 'subject', subject: 'docker', asksWhen: false }],
  ['git với docker tui học hôm nào', { kind: 'subject', subject: 'git với docker', asksWhen: true }],
  ['git va docker minh ghi ngay nao', { kind: 'subject', subject: 'git va docker', asksWhen: true }],
  ['docker tui học bữa nào', { kind: 'subject', subject: 'docker', asksWhen: true }],
  ['docker t hoc hom nao', { kind: 'subject', subject: 'docker', asksWhen: true }],
  ['học máy tớ ghi ngày nào', { kind: 'subject', subject: 'học máy', asksWhen: true }],
  ['overfitting mình học hôm nào nhỉ', { kind: 'subject', subject: 'overfitting', asksWhen: true }],
  ['attention tui note bữa nào', { kind: 'subject', subject: 'attention', asksWhen: true }],
  ['python em học ngày nào', { kind: 'subject', subject: 'python', asksWhen: true }],
  ['convolution tui ghi sao', { kind: 'subject', subject: 'convolution', asksWhen: false }],
  ['convolution minh ghi sao nhi', { kind: 'subject', subject: 'convolution', asksWhen: false }],
  ['docker tui note thế nào nhỉ', { kind: 'subject', subject: 'docker', asksWhen: false }],
  ['git mình viết gì', { kind: 'subject', subject: 'git', asksWhen: false }],
  ['học máy tui ghi cái gì', { kind: 'subject', subject: 'học máy', asksWhen: false }],
  ['overfitting tớ ghi thế nào', { kind: 'subject', subject: 'overfitting', asksWhen: false }],
  ['attention mình ghi những gì', { kind: 'subject', subject: 'attention', asksWhen: false }],
  ['python tui viết sao rồi', { kind: 'subject', subject: 'python', asksWhen: false }],
  ['any notes on docker?', { kind: 'subject', subject: 'docker', asksWhen: false }],
  ['any notes about git', { kind: 'subject', subject: 'git', asksWhen: false }],
  ['got any notes on attention?', { kind: 'subject', subject: 'attention', asksWhen: false }],
  ['have any notes about python', { kind: 'subject', subject: 'python', asksWhen: false }],
  ['notes on convolution', { kind: 'subject', subject: 'convolution', asksWhen: false }],
  ['notes for overfitting', { kind: 'subject', subject: 'overfitting', asksWhen: false }],
  ['study notes on docker', { kind: 'subject', subject: 'docker', asksWhen: false }],
  ['show notes about git', { kind: 'subject', subject: 'git', asksWhen: false }],
  ['show me notes on machine learning', { kind: 'subject', subject: 'machine learning', asksWhen: false }],
]

test('Family 5: subject-first and alternate note/when word orders (>= 47 phrasings)', () => {
  assert.ok(FAMILY5_ORDERS.length >= 47)
  for (const [query, expected] of FAMILY5_ORDERS) {
    assert.deepEqual(parseNoteQuestion(query, SAT_JAN_2_2027), expected, `Family 5 mismatch for "${query}"`)
  }
})

// Family 6: Today/owed tasks to do + weekly/monthly recap — 46 phrasings
const FAMILY6_TASKS_AND_RECAP = [
  // Exact 5 review phrasings
  ['hôm nay phải làm gì', { kind: 'tasks', filter: 'todo' }],
  ['mình còn nợ việc gì', { kind: 'tasks', filter: 'todo' }],
  ['việc hôm nay', { kind: 'tasks', filter: 'todo' }],
  ['tổng kết tuần này cho mình', THIS_WEEK_SCOPE],
  ['recap this week', THIS_WEEK_SCOPE],
  // 21 further tasks-to-do phrasings
  ['hom nay phai lam gi', { kind: 'tasks', filter: 'todo' }],
  ['hôm nay cần làm gì', { kind: 'tasks', filter: 'todo' }],
  ['hom nay can lam gi', { kind: 'tasks', filter: 'todo' }],
  ['hôm nay mình phải làm gì', { kind: 'tasks', filter: 'todo' }],
  ['hôm nay tui cần làm gì', { kind: 'tasks', filter: 'todo' }],
  ['bữa nay phải làm gì', { kind: 'tasks', filter: 'todo' }],
  ['nay t phải làm gì', { kind: 'tasks', filter: 'todo' }],
  ['minh con no viec gi', { kind: 'tasks', filter: 'todo' }],
  ['tui còn nợ việc gì không', { kind: 'tasks', filter: 'todo' }],
  ['còn nợ việc gì', { kind: 'tasks', filter: 'todo' }],
  ['còn nợ task nào không', { kind: 'tasks', filter: 'todo' }],
  ['tớ còn tồn việc gì không', { kind: 'tasks', filter: 'todo' }],
  ['còn đọng việc gì chưa làm', { kind: 'tasks', filter: 'todo' }],
  ['viec hom nay', { kind: 'tasks', filter: 'todo' }],
  ['công việc hôm nay', { kind: 'tasks', filter: 'todo' }],
  ['việc của hôm nay', { kind: 'tasks', filter: 'todo' }],
  ['việc bữa nay', { kind: 'tasks', filter: 'todo' }],
  ['còn việc gì hôm nay không', { kind: 'tasks', filter: 'todo' }],
  ["today's tasks", { kind: 'tasks', filter: 'todo' }],
  ['tasks for today', { kind: 'tasks', filter: 'todo' }],
  ['what do I have to do today', { kind: 'tasks', filter: 'todo' }],
  // 20 further recap phrasings
  ['tong ket tuan nay cho minh', THIS_WEEK_SCOPE],
  ['tổng kết tuần này', THIS_WEEK_SCOPE],
  ['tổng kết tuần trước cho tui', LAST_WEEK_SCOPE],
  ['tong ket tuan truoc', LAST_WEEK_SCOPE],
  ['tổng kết tháng này cho mình', THIS_MONTH_SCOPE],
  ['tổng kết tháng trước', LAST_MONTH_SCOPE],
  ['tổng kết tháng 12 cho tớ', DEC_SCOPE],
  ['tóm tắt tuần này cho mình', THIS_WEEK_SCOPE],
  ['tom tat tuan truoc', LAST_WEEK_SCOPE],
  ['tóm tắt tháng 12', DEC_SCOPE],
  ['điểm lại tuần này', THIS_WEEK_SCOPE],
  ['xem lại tuần này cho tui', THIS_WEEK_SCOPE],
  ['coi lại tháng trước', LAST_MONTH_SCOPE],
  ['ôn lại tuần này', THIS_WEEK_SCOPE],
  ['recap last week', LAST_WEEK_SCOPE],
  ['recap this month', THIS_MONTH_SCOPE],
  ['recap last month', LAST_MONTH_SCOPE],
  ['recap December', DEC_SCOPE],
  ['summarize this week', THIS_WEEK_SCOPE],
  ['summary of last week', LAST_WEEK_SCOPE],
  ['weekly recap', THIS_WEEK_SCOPE],
  ['monthly recap', THIS_MONTH_SCOPE],
]

test('Family 6: today/owed tasks and weekly/monthly recap (>= 46 phrasings)', () => {
  assert.ok(FAMILY6_TASKS_AND_RECAP.length >= 46)
  for (const [query, expected] of FAMILY6_TASKS_AND_RECAP) {
    assert.deepEqual(parseNoteQuestion(query, SAT_JAN_2_2027), expected, `Family 6 mismatch for "${query}"`)
  }
})

test('chat spelling and the words of other regions mean the same, and other words that look like them are left alone', () => {
  const same = (said, plain) => assert.deepEqual(parseNoteQuestion(said, SAT_JAN_2_2027), parseNoteQuestion(plain, SAT_JAN_2_2027), said)
  for (const [said, plain] of [
    ['hqua mình học gì', 'hôm qua mình học gì'], ['hôm qua tui học cái chi rứa', 'hôm qua tui học cái gì'],
    ['bữa hổm tui ghi cái chi', 'hôm bữa tui ghi cái gì'], ['tháng 12 vừa rồi mình ghi những gì', 'tháng 12 mình ghi những gì'],
    ['tuần vừa rồi mình học gì', 'tuần trước mình học gì'], ['tháng vừa qua mình học gì', 'tháng trước mình học gì'],
    ['sum up my december', 'recap my december'],
  ]) {
    assert.ok(parseNoteQuestion(plain, SAT_JAN_2_2027), plain)
    same(said, plain)
  }
  assert.equal(parseNoteQuestion('mình có ghi về chi phí không', SAT_JAN_2_2027)?.subject, 'chi phí')
  assert.equal(parseNoteQuestion('có note nào nhắc tới dropout không', SAT_JAN_2_2027)?.subject, 'dropout')
  assert.deepEqual(parseNoteQuestion("what's left on my to-do", SAT_JAN_2_2027), { kind: 'tasks', filter: 'todo' })
  assert.equal(parseNoteQuestion('what was I studying last time', SAT_JAN_2_2027)?.kind, 'latest')
})

test('a day by its number alone, the last few days, and what is done', () => {
  const ask = query => parseNoteQuestion(query, SAT_JAN_2_2027)
  assert.deepEqual(ask('ngày 28 mình ghi gì'), { kind: 'day', day: '2026-12-28' })
  assert.deepEqual(ask('ngày 2 mình học gì'), { kind: 'day', day: '2027-01-02' })
  assert.equal(ask('mấy bữa nay mình học gì')?.kind, 'latest')
  assert.equal(ask('mở lại ghi chú mới nhất đi')?.kind, 'latest')
  assert.deepEqual(ask('mình đã làm xong những gì rồi'), { kind: 'tasks', filter: 'done' })
})
