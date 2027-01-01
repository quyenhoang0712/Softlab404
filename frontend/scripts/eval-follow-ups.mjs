// Grades PIP on what is said right after something else: 'bài kế đi', 'ván nữa', 'explain that again'.
// Usage (in frontend/): node scripts/eval-follow-ups.mjs [file.tsv …] [--misses] [--alone]
// --alone: how many graded sentences that stand by themselves are taken to lean on something, after each kind of topic.
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { build } from 'esbuild'

const root = fileURLToPath(new URL('..', import.meta.url))
const here = name => `${root}../pip-ml/tutor/${name}`

export async function loadReader() {
  const { outputFiles } = await build({
    stdin: { contents: "export { followUp } from './src/pip/tutor/followUp'; export { loadFollowModel, loadIntentModel } from './src/pip/tutor/intentClassifier'", resolveDir: root },
    bundle: true, write: false, format: 'esm', splitting: false,
  })
  const pip = await import('data:text/javascript;base64,' + Buffer.from(outputFiles[0].contents).toString('base64'))
  await Promise.all([pip.loadFollowModel(), pip.loadIntentModel()])
  return pip.followUp
}

/** The topics a sentence may lean on, as written in the files. */
export function topicsOf(after) {
  const [kind, book, day] = after.split(' ')
  if (after === '-') return []
  if (kind === 'about') return [{ kind, book, day: Number(day) }]
  return [kind === 'offer' ? { kind, command: after.slice('offer '.length) } : { kind: 'done', command: after }]
}

const nameOf = found => (!found ? '-' : found.kind === 'do' ? found.command : found.kind === 'ask' ? `ask ${found.about}` : found.kind)

/** Of the sentences that lean on `after`: how many are read right, and how many as something else. Of the rest: how many are left alone. */
export function gradeFollowUps(followUp, file) {
  const marks = { leaning: 0, right: 0, mistaken: 0, alone: 0, leftAlone: 0, misses: [] }
  for (const line of readFileSync(file, 'utf8').split('\n')) {
    if (!line.trim() || line.startsWith('#')) continue
    const [after, text, want] = line.split('\t')
    const got = nameOf(followUp(text, topicsOf(after)))
    if (want === '-') marks.alone++
    else marks.leaning++
    if (got === want) marks[want === '-' ? 'leftAlone' : 'right']++
    else {
      if (want !== '-' && got !== '-') marks.mistaken++
      marks.misses.push(`${after} | ${text} → ${got}, not ${want}`)
    }
  }
  return marks
}

/** Every graded sentence that stands by itself, after every kind of topic: the share PIP takes for a follow-up. */
export function falseAlarms(followUp) {
  const texts = ['test', 'mac_studio_test', 'pip_test'].flatMap(name => readFileSync(here(`everyday/${name}.tsv`), 'utf8').split('\n')
    .filter(line => line.trim() && !line.startsWith('#')).map(line => line.split('\t')[2]))
  return ['about cv 24', 'pip read cv 20', 'pip game', 'pip focus 25', 'pip diary', 'pip mute', 'pip hide', 'offer pip quiz'].map(after => ({
    after, all: texts.length, taken: texts.map(text => [text, nameOf(followUp(text, topicsOf(after)))]).filter(([, got]) => got !== '-'),
  }))
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2)
  const files = args.filter(a => !a.startsWith('--'))
  const followUp = await loadReader()
  for (const file of files.length ? files : [here('follow_ups/test.tsv')]) {
    const m = gradeFollowUps(followUp, file)
    console.log(`${file.split('/').pop()}: ${m.right}/${m.leaning} (${Math.round(100 * m.right / m.leaning)}%) understood, ${m.mistaken} taken for something else, ${m.leftAlone}/${m.alone} left alone`)
    if (args.includes('--misses')) for (const miss of m.misses) console.log('  ', miss)
  }
  if (args.includes('--alone')) for (const { after, all, taken } of falseAlarms(followUp)) {
    console.log(`after '${after}': ${taken.length}/${all}`, args.includes('--misses') ? taken.map(t => t.join(' → ')).join(' · ') : '')
  }
}
