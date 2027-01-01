import assert from 'node:assert/strict'
import test from 'node:test'
import { build } from 'esbuild'

const { outputFiles } = await build({
  stdin: {
    contents: `
      export * from './src/pip/diary/diaryModel';
      export * from './src/pip/diary/diaryStore';
      export * from './src/pip/diary/diaryLines';
      export { createPipBondStore } from './src/pip/bond/bondStore';
      export * from './src/pip/library/readAlong';
      export * from './src/pip/library/bookCatalog';
    `,
    resolveDir: process.cwd(),
  },
  bundle: true, write: false, format: 'esm',
})
const mod = await import('data:text/javascript;base64,' + Buffer.from(outputFiles[0].contents).toString('base64'))

const DAY = 86_400_000
const NOON = new Date(2026, 11, 1, 12).getTime()
const shelf = () => {
  const kept = new Map()
  return { kept, getItem: k => kept.get(k) ?? null, setItem: (k, v) => kept.set(k, v), removeItem: k => kept.delete(k) }
}
const bondIn = storage => mod.createPipBondStore({ read: () => storage.getItem('bond'), write: v => storage.setItem('bond', v), remove: () => storage.removeItem('bond') })

test('a day is written down as it happens, and reads the same after a reload', () => {
  const storage = shelf()
  const bond = bondIn(storage)
  const diary = mod.createPipDiary(bond, storage)
  bond.startOrResumeVisit(NOON)
  bond.recordEvent('head_pat', NOON + 1000)
  bond.recordEvent('head_pat', NOON + 2000)
  bond.recordEvent('music_play', NOON + 3000)
  diary.count('rpsPip', NOON + 4000)
  diary.studied(25, NOON + 5000)
  diary.lesson('python:4', NOON + 6000)
  diary.lesson('python:4', NOON + 7000)
  diary.feeling('sleepy', NOON + 8000)
  const [today] = diary.days()
  assert.deepEqual([today.nth, today.away, today.minutes, today.lessons, today.end], [1, 0, 25, ['python:4'], 'sleepy'])
  assert.deepEqual(today.counts, { pats: 2, music: 1, rpsPip: 1, studied: 1 })

  const again = mod.createPipDiary(bondIn(storage), storage)
  assert.deepEqual(again.days(), diary.days())
  for (const lang of ['vi', 'en']) {
    const said = mod.diaryEntry(today, lang)
    assert.deepEqual(said, mod.diaryEntry(again.days()[0], lang))
    assert.ok(said.length >= 3 && said.length <= 2 + mod.DIARY_TELLS)
    assert.match(said.join(' '), lang === 'vi' ? /Python bài 4/ : /Python lesson 4/)
  }
})

test('the next page knows how long the visitor was away, and a reset burns the book', () => {
  const storage = shelf()
  const bond = bondIn(storage)
  const diary = mod.createPipDiary(bond, storage)
  bond.startOrResumeVisit(NOON)
  bond.startOrResumeVisit(NOON + 6 * DAY)
  assert.deepEqual(diary.days().map(d => [d.nth, d.away]), [[1, 0], [2, 6]])
  assert.match(mod.diaryEntry(diary.days()[1], 'vi')[0], /\b6 ngày/)
  // A clock set back does not write into the days that are over.
  bond.recordEvent('head_pat', NOON + DAY)
  assert.deepEqual(diary.days().map(d => d.counts), [{}, {}])
  bond.reset()
  assert.equal(diary.days().length, 0)
  assert.equal(storage.getItem(mod.DIARY_KEY), null)
})

test('only so many days are kept, and what was not saved by us is dropped', () => {
  const storage = shelf()
  const bond = bondIn(storage)
  const diary = mod.createPipDiary(bond, storage)
  for (let d = 0; d < 40; d++) bond.startOrResumeVisit(NOON + d * DAY)
  assert.equal(diary.days().length, mod.DIARY_DAYS_KEPT)
  assert.equal(diary.days().at(-1).nth, 40)

  for (const junk of [null, 3, 'x', {}, { days: 'no' }, { days: [null, 4, { day: '<b>' }] }]) assert.deepEqual(mod.readDiary(junk), [])
  const [clean] = mod.readDiary({ days: [{ day: '2026-12-01', nth: -4, counts: { pats: 1e9, evil: 3 }, lessons: ['python:4', '<img>', 7], stage: 99, end: 'evil', note: 'typed' }] })
  assert.deepEqual(clean, { day: '2026-12-01', nth: 1, away: 0, counts: { pats: 999 }, minutes: 0, lessons: ['python:4'], stage: 5, end: 'happy' })
})

test('no entry leaves a gap where a number or a name belongs', () => {
  const base = mod.newDiaryDay('2026-12-01', 3, 0)
  const days = [base, { ...base, nth: 1 }, { ...base, away: 9 }]
  for (const key of mod.DIARY_COUNTS) for (const n of [1, 5]) days.push({ ...base, counts: { [key]: n } })
  days.push({ ...base, counts: { hurt: 1, sorry: 1 } }, { ...base, counts: { rpsPip: 2, rpsYou: 2 } }, { ...base, minutes: 25 }, { ...base, stage: 3 }, { ...base, lessons: ['ai20k:2', 'python:11', 'python:4'] })
  for (const end of ['happy', 'sad', 'sulky', 'excited', 'shy', 'sleepy']) days.push({ ...base, end })
  for (let d = 1; d <= 28; d++) for (const entry of days) for (const lang of ['vi', 'en']) {
    const text = mod.diaryEntry({ ...entry, day: `2026-12-${String(d).padStart(2, '0')}` }, lang).join('\n')
    assert.doesNotMatch(text, /[{}]|undefined|NaN| {2}/, text)
  }
  assert.match(mod.diaryEntry(days.find(d => d.lessons.length === 3), 'vi').join(' '), /AI20K ngày 2 và Python bài 4, 11/)
  // Found in the game is told as the game, not as hiding of its own as well.
  const told = counts => mod.diaryEntry({ ...base, counts }, 'vi').length
  assert.equal(told({ seekYou: 2, found: 2 }), told({ seekYou: 2 }))
  assert.equal(told({ seekYou: 2, found: 3 }), told({ seekYou: 2 }) + 1)
})

test('PIP has something to say of every lesson, seldom, and never twice in a sitting', () => {
  for (const book of mod.BOOK_IDS) for (const day of mod.BOOK_LESSON_NUMBERS[book]) for (const lang of ['vi', 'en']) {
    assert.ok(mod.createReadAlong()({ kind: 'lesson', book, day }, lang, 'warm', 0), `${book} ${day} ${lang}`)
  }
  const say = mod.createReadAlong(() => 0)
  const first = { kind: 'lesson', book: 'python', day: 4 }
  assert.ok(say(first, 'vi', 'warm', 0))
  assert.equal(say({ ...first, day: 5 }, 'vi', 'warm', mod.REMARK_GAP - 1), null, 'too soon')
  assert.ok(say({ kind: 'finished' }, 'vi', 'warm', 1000), 'a finished lesson is always worth a word')
  assert.equal(say(first, 'vi', 'warm', 10 * mod.REMARK_GAP), null, 'said already')
  assert.match(say({ kind: 'open', bookmark: 'bài 4' }, 'vi', 'warm', 20 * mod.REMARK_GAP), /bài 4/)
  assert.equal(say({ ...first, day: 6 }, 'vi', 'huffy', 40 * mod.REMARK_GAP), null, 'no jokes while sulking')
})

test('a lesson is finished by reading it, not by landing across from its last page', () => {
  const page = (day, k, of) => ({ day, k, of })
  // Straight to lesson 5, with the end of lesson 4 on the left.
  assert.deepEqual(mod.lessonsRead([page(4, 5, 6), page(5, 0, 6)], new Set()), { opened: [5], finished: [] })
  assert.deepEqual(mod.lessonsRead([page(4, 5, 6), page(5, 0, 6)], new Set([4])), { opened: [4, 5], finished: [4] })
  assert.deepEqual(mod.lessonsRead([page(4, 0, 2), page(4, 1, 2)], new Set()), { opened: [4], finished: [4] })
  assert.deepEqual(mod.lessonsRead([page(4, 2, 6), page(4, 3, 6)], new Set([4])), { opened: [4], finished: [] })
})
