// Grades PIP on sentences the way visitors type them: is the question understood, and is the right command suggested?
// Usage (in frontend/): node scripts/eval-everyday.mjs [file.tsv] [--misses]
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { build } from 'esbuild'

const root = fileURLToPath(new URL('..', import.meta.url))

/** Rows of an everyday .tsv file: accepted intents, accepted commands (null: any) and the sentence. */
export function readEveryday(path) {
  return readFileSync(path, 'utf8').split('\n').filter(line => line.trim() && !line.startsWith('#')).map(line => {
    const [intents, commands, text] = line.split('\t')
    return { intents: intents.split('|'), commands: commands === '*' ? null : commands === '-' ? [null] : commands.split('|'), text }
  })
}

export async function gradeEveryday(rows, resolveDir = root) {
  const { outputFiles } = await build({
    stdin: { contents: "export * from './src/pip/tutor/intentClassifier'; export * from './src/pip/tutor/tutorEngine'", resolveDir },
    bundle: true, write: false, format: 'esm', splitting: false,
  })
  const pip = await import('data:text/javascript;base64,' + Buffer.from(outputFiles[0].contents).toString('base64'))
  await pip.loadIntentModel()
  return rows.map(row => {
    const lang = /[^ -~]/.test(row.text) ? 'vi' : 'en'
    const answer = new pip.PipTutorEngine().ask(row.text, lang)
    const intent = pip.classifyTutorIntent(row.text)
    return {
      ...row, got: intent.intent, confidence: intent.confidence, command: answer.suggestedCommand,
      intentOk: row.intents.includes(intent.intent),
      commandOk: row.commands === null ? null : row.commands.includes(intent.intent === 'small_talk' ? intent.command : answer.suggestedCommand),
    }
  })
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2)
  const file = args.find(a => !a.startsWith('--')) ?? fileURLToPath(new URL('../../pip-ml/tutor/everyday/test.tsv', import.meta.url))
  const graded = await gradeEveryday(readEveryday(file))
  const share = (list, key) => `${list.filter(r => r[key]).length}/${list.length} (${Math.round(100 * list.filter(r => r[key]).length / list.length)}%)`
  console.log('intent  ', share(graded, 'intentOk'))
  console.log('command ', share(graded.filter(r => r.commandOk !== null), 'commandOk'))
  for (const intent of [...new Set(graded.map(r => r.intents[0]))]) console.log('  ' + intent.padEnd(28), share(graded.filter(r => r.intents[0] === intent), 'intentOk'))
  if (args.includes('--misses')) for (const r of graded.filter(r => !r.intentOk || r.commandOk === false)) console.log(`${r.intentOk ? ' ' : 'I'}${r.commandOk === false ? 'C' : ' '} ${r.text}  → ${r.got} ${r.confidence.toFixed(2)} · ${r.command}`)
}
