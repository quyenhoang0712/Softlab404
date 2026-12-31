import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import test from 'node:test'
import { build } from 'esbuild'
import { gradeEveryday, readEveryday } from '../scripts/eval-everyday.mjs'

const { outputFiles } = await build({
  stdin: {
    contents: `
      export * from './src/pip/tutor/knowledgeBase';
      export * from './src/pip/tutor/intentClassifier';
      export * from './src/pip/tutor/errorCorrector';
      export * from './src/pip/tutor/knowledgeTracing';
      export * from './src/pip/tutor/adaptiveTutor';
      export * from './src/pip/tutor/lessons';
      export * from './src/pip/tutor/tutorEngine';
      export { TOP_LEVEL_COMMANDS } from './src/shared/config/commandNames';
    `,
    resolveDir: process.cwd(),
  },
  bundle: true,
  write: false,
  format: 'esm',
  // Inline the lazily imported intent model so the data: URL module is self-contained.
  splitting: false,
})

const {
  TERMINAL_KNOWLEDGE_BASE,
  getCommandKnowledge,
  classifyTutorIntent,
  getIntentModelMetadata,
  analyzeAndCorrectCommand,
  damerauLevenshteinDistance,
  PipKnowledgeTracer,
  classifySkillFromCommand,
  TOP_LEVEL_COMMANDS,
  AdaptiveTeachingEngine,
  INTERACTIVE_LESSONS,
  PipTutorEngine,
  loadIntentModel,
  isIntentModelReady,
} = await import('data:text/javascript;base64,' + Buffer.from(outputFiles[0].contents).toString('base64'))

// The intent model is now lazy-loaded in the browser; load it before any test runs.
await loadIntentModel()
assert.equal(isIntentModelReady(), true)

test('Python vs Browser TF-IDF Logistic Regression inference matches 100% across all parity cases', () => {
  const parityPath = path.resolve(process.cwd(), '../pip-ml/tutor/data/parity_cases.json')
  const cases = JSON.parse(fs.readFileSync(parityPath, 'utf-8'))
  assert.equal(cases.length, 28)

  for (const item of cases) {
    const actual = classifyTutorIntent(item.input)
    assert.equal(
      actual.intent,
      item.expected.intent,
      `intent mismatch for "${item.input}": browser=${actual.intent} vs python=${item.expected.intent}`,
    )
    assert.equal(actual.rejected, item.expected.rejected)
    assert.equal(actual.command, item.expected.command, `command mismatch for "${item.input}"`)
    assert.ok(
      Math.abs(actual.confidence - item.expected.confidence) < 0.001,
      `confidence drift for "${item.input}": browser=${actual.confidence} vs python=${item.expected.confidence}`,
    )
  }

  const meta = getIntentModelMetadata()
  assert.equal(meta.modelVersion, 'pip-intent-v1.2')
  assert.equal(meta.labelCount, 13)

  // Guard compact format 2 encoding so the model stays well under its former ~1 MB raw size.
  const modelPath = path.resolve(process.cwd(), 'src/pip/tutor/intentModel.json')
  const modelBytes = fs.statSync(modelPath).size
  const rawModel = JSON.parse(fs.readFileSync(modelPath, 'utf-8'))
  assert.equal(rawModel.format, 2)
  assert.ok(modelBytes < 330 * 1024, `intentModel.json grew to ${(modelBytes / 1024).toFixed(1)} KB`)
})

test('Command Error Corrector distinguishes typo, syntax, missing_arg, offline_target, and unsupported without auto-executing', () => {
  assert.equal(damerauLevenshteinDistance('hepl', 'help'), 1)

  const typo1 = analyzeAndCorrectCommand('hepl')
  assert.equal(typo1.kind, 'typo')
  assert.equal(typo1.suggestedCommand, 'help')
  assert.equal(typo1.requiresConfirmation, true)

  const typo2 = analyzeAndCorrectCommand('joinrom 01')
  assert.equal(typo2.kind, 'typo')
  assert.equal(typo2.suggestedCommand, 'joinroom 01')

  const syntax1 = analyzeAndCorrectCommand('joinroom01')
  assert.equal(syntax1.kind, 'syntax')
  assert.equal(syntax1.suggestedCommand, 'join lab')

  // 'join lab' is the taught form, with or without a target; 'enter room' is pointed to it.
  assert.equal(analyzeAndCorrectCommand('join lab').kind, 'valid')
  assert.equal(analyzeAndCorrectCommand('join lab lab').kind, 'valid')
  assert.equal(analyzeAndCorrectCommand('join room').kind, 'valid', "the earlier 'join room' still counts as valid")
  assert.equal(analyzeAndCorrectCommand('join lab 02').suggestedCommand, 'join lab')
  assert.equal(analyzeAndCorrectCommand('enter room 01').suggestedCommand, 'join lab')

  const syntax2 = analyzeAndCorrectCommand('lang vn')
  assert.equal(syntax2.kind, 'syntax')
  assert.equal(syntax2.suggestedCommand, 'lang vi')

  const missing = analyzeAndCorrectCommand('pip feedback')
  assert.equal(missing.kind, 'missing_arg')
  assert.equal(missing.suggestedCommand, 'pip feedback good')

  const offline = analyzeAndCorrectCommand('joinroom 02')
  assert.equal(offline.kind, 'offline_target')
  assert.equal(offline.suggestedCommand, 'join lab')

  const unsupported = analyzeAndCorrectCommand('sudo rm -rf /')
  assert.equal(unsupported.kind, 'unsupported')
  assert.equal(unsupported.suggestedCommand, null)
})

test('Bayesian Knowledge Tracing requires repeated independent successes for mastery and fades adaptive scaffolding', () => {
  const bkt = new PipKnowledgeTracer()
  const initial = bkt.getSkillMastery('basics')
  // Single success must NOT immediately certify mastery
  bkt.observe('basics', true, false)
  assert.ok(bkt.getSkillMastery('basics') > initial)
  assert.equal(bkt.isSkillMastered('basics'), false)
  assert.equal(bkt.getEstimatedLevel(), 'Beginner')

  // Repeated independent executions raise P(L) to mastery
  bkt.observe('basics', true, false)
  bkt.observe('basics', true, false)
  bkt.observe('basics', true, false)
  assert.equal(bkt.isSkillMastered('basics'), true)

  // Adaptive teaching fades scaffolding when skill is mastered and user did not ask explicitly
  const teach = new AdaptiveTeachingEngine()
  const faded = teach.selectAction({
    skillMastery: bkt.getSkillMastery('basics'),
    overallMastery: bkt.getOverallMastery(),
    recentErrorRate: 0,
    interactionRate: 0.4,
    idleRatio: 0.1,
    isTutorialActive: 0,
    explicitHelpAsked: 0,
    independentRatio: 1,
  })
  assert.equal(faded.action, 'do_not_disturb')
  assert.equal(faded.scaffoldingFaded, true)
})

test('9 interactive lessons and bilingual PIP Tutor Engine execute and verify live Terminal tasks', () => {
  assert.equal(INTERACTIVE_LESSONS.length, 9)
  assert.ok(TERMINAL_KNOWLEDGE_BASE.length >= 17)

  const tutor = new PipTutorEngine()

  // Natural language Vietnamese ask
  const viAsk = tutor.ask('làm sao vào phòng 01', 'vi')
  assert.equal(viAsk.intentPrediction.intent, 'room_navigation')
  assert.equal(viAsk.suggestedCommand, 'join lab')

  // Out-of-domain rejection
  const unk = tutor.ask('sudo rm -rf /', 'en')
  assert.equal(unk.intentPrediction.intent, 'unknown_unsupported')
  assert.equal(unk.suggestedCommand, null)

  // Explain real command
  const exp = tutor.explain('joinroom', 'en')
  assert.ok(exp.lines.some(l => l.text.includes('syntax') && l.text.includes('join lab')))

  // Start lesson 1 and verify completion via live command observation
  const l1 = tutor.openLesson('1', 'en')
  assert.ok(l1.lines[0].text.includes('Lesson 1/9'))
  const obs = tutor.observeTerminalExecution('about', false, 'en')
  assert.equal(obs.lessonCompleted?.id, 'intro')
  assert.deepEqual(tutor.getCompletedLessonIds(), ['intro'])

  // Persistence round-trip
  const exported = tutor.exportState()
  const restored = new PipTutorEngine()
  assert.equal(restored.importState(exported), true)
  assert.deepEqual(restored.getCompletedLessonIds(), ['intro'])
})

test('knowledge base covers every Terminal command family and takes room availability from the registry', () => {
  for (const cmd of ['status', 'version', 'config', 'sound', 'api', 'room', 'cls']) {
    const entry = getCommandKnowledge(cmd)
    assert.ok(entry, cmd)
    assert.ok(entry.purpose.en.length > 20 && entry.purpose.vi.length > 20, cmd)
    assert.notEqual(entry.preconditions.en, 'Open the Terminal.', cmd)
  }
  assert.equal(getCommandKnowledge('cls').command, 'clear')

  // No hard-coded room status: offline-room errors are generated per offline registry room.
  const join = getCommandKnowledge('joinroom')
  assert.ok(!/02 \/ personal is offline|01 \/ lab is online/.test(join.preconditions.en))
  assert.ok(join.commonErrors.some(e => e.pattern === 'joinroom 02 / joinroom personal'))
  assert.match(getCommandKnowledge('ls').purpose.en, /currently 01 \/ lab\)/)
})

test('everyday words that are also command names do not hijack room questions', () => {
  const tutor = new PipTutorEngine()
  for (const [q, lang] of [['how do i enter room 01', 'en'], ['which room can I enter?', 'en'], ['làm sao vào phòng 01', 'vi']]) {
    const res = tutor.ask(q, lang)
    assert.ok(!['enter', 'room'].includes(res.suggestedCommand), `${q} → ${res.suggestedCommand}`)
  }
  assert.equal(tutor.ask('how do i enter room 01', 'en').suggestedCommand, 'join lab')
})

test("every way into the lab passes lesson 4, 'join lab' first", () => {
  for (const command of ['join lab', 'Join  LAB', 'join', 'join 01', 'joinroom lab', 'enter', 'enterroom', 'cd lab']) {
    const tutor = new PipTutorEngine()
    tutor.openLesson('4', 'en')
    assert.equal(tutor.observeTerminalExecution(command, false, 'en').lessonCompleted?.id, 'rooms', command)
  }
  for (const [command, failed] of [['cd', false], ['cd ..', false], ['join 02', false], ['join lab', true]]) {
    const tutor = new PipTutorEngine()
    tutor.openLesson('4', 'en')
    assert.equal(tutor.observeTerminalExecution(command, failed, 'en').lessonCompleted, null, command)
  }
})

test('only a word the Terminal does not know is counted as error recovery', () => {
  for (const command of TOP_LEVEL_COMMANDS.filter(c => c !== 'secret')) {
    assert.notEqual(classifySkillFromCommand(command), 'error_recovery', command)
  }
  assert.equal(classifySkillFromCommand('join lab'), 'rooms')
  assert.equal(classifySkillFromCommand('status'), 'system')
  assert.equal(classifySkillFromCommand('sound on'), 'system')
  assert.equal(classifySkillFromCommand('hepl'), 'error_recovery')

  const tutor = new PipTutorEngine()
  for (const command of ['join lab', 'status', 'sound on']) tutor.observeTerminalExecution(command, false, 'en')
  const skills = tutor.exportState().bkt
  assert.equal(skills.error_recovery.successCount, 0)
  assert.equal(skills.rooms.successCount, 1)
  assert.equal(skills.system.successCount, 2)
})

test('everyday sentences the model never saw are understood, and answered with the right command', async () => {
  const graded = await gradeEveryday(readEveryday(path.resolve(process.cwd(), '../pip-ml/tutor/everyday/test.tsv')))
  const share = (list, key) => list.filter(row => row[key]).length / list.length
  assert.ok(graded.length >= 130)
  // The first model, trained on templates only, scored 0.54 and 0.48.
  assert.ok(share(graded, 'intentOk') >= 0.85, `understood: ${share(graded, 'intentOk')}`)
  const withCommand = graded.filter(row => row.commandOk !== null)
  assert.ok(share(withCommand, 'commandOk') >= 0.8, `right command: ${share(withCommand, 'commandOk')}`)
})

test('the start of a sentence is not taken for a misspelled command', () => {
  for (const sentence of ['cho mình bài tập đi', 'gõ gì để xem giờ', 'có trò gì không', 'lệnh nào xem giờ', 'trang này của ai', 'what do i do']) {
    assert.notEqual(analyzeAndCorrectCommand(sentence).kind, 'typo', sentence)
  }
  assert.equal(analyzeAndCorrectCommand('hlpe').suggestedCommand, 'help')
  assert.equal(analyzeAndCorrectCommand('lnag vi').suggestedCommand, 'lang vi')
  assert.equal(analyzeAndCorrectCommand('hepl me with this').suggestedCommand, 'help')

  const tutor = new PipTutorEngine()
  assert.equal(tutor.ask('i typed histroy and it failed', 'en').suggestedCommand, 'history')
  assert.equal(tutor.ask('hlpe', 'en').suggestedCommand, 'help')
})

test('a word PIP has never seen is no small talk, a misspelled one still is', () => {
  for (const word of ['blorp', 'asdf', 'qwerty', 'pwd', 'zxcvbn', '123', '...']) {
    const { smallTalkTopic, answeredQuestion } = analyzeAndCorrectCommand(word)
    assert.deepEqual([word, smallTalkTopic, answeredQuestion], [word, undefined, undefined])
  }
  for (const [word, topic] of [['sorryyy', 'say:sorry'], ['xinloi', 'say:sorry'], ['iloveyou', 'say:love'], ['haha', 'say:laugh'], ['alo', 'say:greeting']]) {
    assert.equal(analyzeAndCorrectCommand(word).smallTalkTopic, topic, word)
  }
})
