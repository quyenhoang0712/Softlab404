#!/usr/bin/env node
// Warns when PIP's training data (pip-ml/tutor/data) and the commands the Terminal has (shared/commandNames.mjs and
// the PIP registry) have drifted apart: commands the model was never taught, and commands it was taught that no
// longer exist. It only reads pip-ml/tutor; to refresh the data, run pip-ml/tutor/run_pipeline.sh.
// Usage: node scripts/command-drift.mjs [--strict]   (--strict exits 1 on drift; without it the exit is always 0)
import { readFile } from 'node:fs/promises'
import { fileURLToPath, pathToFileURL } from 'node:url'

const root = new URL('../../', import.meta.url)
const DATA = new URL('pip-ml/tutor/data/', root)

const firstWord = command => command.trim().split(/\s+/)[0]
const pipSub = command => command.trim().split(/\s+/).slice(1).join(' ')
const missingFrom = (list, from) => [...new Set(list)].filter(item => !from.has(item)).sort()

/**
 * Compares the Terminal's commands with what PIP was trained on.
 * @param {{ top: string[], pip: string[], knowledge: { public_top_level_commands: string[], pip_subcommands: string[] }, targets: string[] }} input
 *   top: top-level command words today; pip: PIP subcommands today; knowledge: pip-ml/tutor/data/terminal_knowledge.json;
 *   targets: every target_command in the training data.
 */
export function commandDrift({ top, pip, knowledge, targets }) {
  const topNow = new Set(top)
  const pipNow = new Set(pip)
  const topKnown = new Set(knowledge.public_top_level_commands)
  const pipKnown = new Set(knowledge.pip_subcommands)
  const taught = new Set(targets.map(firstWord))
  const pipTaught = new Set(targets.filter(t => firstWord(t) === 'pip' && pipSub(t)).map(pipSub))
  const report = {
    // In the Terminal, not in what the model knows: it will not suggest them.
    newCommands: missingFrom(top, topKnown),
    newPipSubcommands: missingFrom(pip, pipKnown),
    // In what the model knows, no longer in the Terminal: it may suggest a command that fails.
    removedCommands: missingFrom(knowledge.public_top_level_commands, topNow),
    removedPipSubcommands: missingFrom(knowledge.pip_subcommands, pipNow),
    // Training examples whose answer is a command the Terminal no longer has.
    staleTargets: [...new Set(targets)].filter(t => !topNow.has(firstWord(t)) || (firstWord(t) === 'pip' && pipSub(t) && !pipNow.has(pipSub(t)))).sort(),
    // Known commands that no training example answers with.
    untaughtCommands: missingFrom(top, taught),
    untaughtPipSubcommands: missingFrom(pip, pipTaught),
  }
  return { ...report, drift: Object.values(report).some(list => list.length > 0) }
}

/** Reads today's commands and the training data from the repository. */
export async function loadCommandDriftInput() {
  const { TOP_LEVEL_COMMANDS } = await import(new URL('shared/commandNames.mjs', root).href)
  const { build } = await import('esbuild')
  const { outputFiles } = await build({
    entryPoints: [fileURLToPath(new URL('frontend/src/pip/commands/registry.ts', root))],
    bundle: true, write: false, format: 'esm', platform: 'neutral', logLevel: 'silent',
  })
  const { PIP_SUBCOMMANDS } = await import(`data:text/javascript;base64,${Buffer.from(outputFiles[0].contents).toString('base64')}`)
  const knowledge = JSON.parse(await readFile(new URL('terminal_knowledge.json', DATA), 'utf8'))
  const targets = (await readFile(new URL('dataset_all.jsonl', DATA), 'utf8'))
    .split('\n').filter(Boolean).map(line => JSON.parse(line).target_command).filter(Boolean)
  // 'secret' is counted for analytics but is not a command anyone is taught.
  return { top: TOP_LEVEL_COMMANDS.filter(c => c !== 'secret'), pip: PIP_SUBCOMMANDS, knowledge, targets }
}

const LABELS = {
  newCommands: 'Commands PIP was not trained on',
  newPipSubcommands: 'pip subcommands PIP was not trained on',
  removedCommands: 'Commands PIP knows that the Terminal no longer has',
  removedPipSubcommands: 'pip subcommands PIP knows that no longer exist',
  staleTargets: 'Training answers that name a missing command',
  untaughtCommands: 'Commands no training example answers with',
  untaughtPipSubcommands: 'pip subcommands no training example answers with',
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const report = commandDrift(await loadCommandDriftInput())
  if (!report.drift) {
    console.log('command drift: none. pip-ml/tutor/data matches shared/commandNames.mjs and the PIP registry.')
  } else {
    const ci = process.env.GITHUB_ACTIONS === 'true'
    console.log('command drift: pip-ml/tutor/data differs from shared/commandNames.mjs and the PIP registry.')
    for (const [key, label] of Object.entries(LABELS)) {
      if (!report[key].length) continue
      console.log(`  ${label} (${report[key].length}): ${report[key].join(', ')}`)
      if (ci) console.log(`::warning title=PIP command drift::${label}: ${report[key].join(', ')}`)
    }
    console.log('  To refresh the data: pip-ml/tutor/run_pipeline.sh (extracts the commands, regenerates and retrains).')
    if (process.argv.includes('--strict')) process.exitCode = 1
  }
}
