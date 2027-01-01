// Trains the small model that tells mockery and veiled debts from praise in the guestbook, and writes it to
// frontend/src/room3d/lab/notebook/manners/model.ts. Run from the repository's root: node pip-ml/manners/train.mjs
// It prints how it does on lines it was not trained on (five folds), without the rules of judge.ts beside it.

import { readFileSync, writeFileSync } from 'node:fs'
import { features, SIZE } from '../../frontend/src/room3d/lab/notebook/manners/features.ts'

const EPOCHS = 30
const RATE = 0.25
const DECAY = 2e-5
/** Of 1000 friendly lines, this many may be refused at the most. */
const FALSE_ALARMS = 10

const rows = [...new Map(readFileSync(new URL('data.tsv', import.meta.url), 'utf8').trim().split('\n').map((row) => {
  const [label, text] = row.split('\t')
  return [text, { bad: label === 'BAD' ? 1 : 0, text, x: features(text) }]
})).values()]

/** Numbers that look random and are the same every time. */
let seed = 7
const random = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 2 ** 32)
function shuffle(list) {
  for (let i = list.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1))
    ;[list[i], list[j]] = [list[j], list[i]]
  }
  return list
}

/**
 * Logistic regression, each step by what that weight has moved already (AdaGrad). There is no constant in it: a line of
 * words it has never seen is not held against anyone.
 */
function train(list) {
  const weights = new Float64Array(SIZE), moved = new Float64Array(SIZE).fill(1e-6)
  for (let epoch = 0; epoch < EPOCHS; epoch++) for (const { bad, x } of shuffle([...list])) {
    const off = 1 / (1 + Math.exp(-sum(weights, x))) - bad
    for (const [i, value] of x) {
      const slope = off * value + DECAY * weights[i]
      moved[i] += slope * slope
      weights[i] -= (RATE * slope) / Math.sqrt(moved[i])
    }
  }
  return weights
}
const sum = (weights, x) => x.reduce((all, [i, value]) => all + weights[i] * value, 0)

shuffle(rows)
const scores = []
for (let fold = 0; fold < 5; fold++) {
  const weights = train(rows.filter((_, i) => i % 5 !== fold))
  rows.forEach((row, i) => { if (i % 5 === fold) scores.push({ ...row, score: sum(weights, row.x) }) })
}
const kind = scores.filter(({ bad }) => !bad).map(({ score }) => score).sort((a, b) => b - a)
const limit = kind[Math.ceil((kind.length * FALSE_ALARMS) / 1000)]
const bad = scores.filter((one) => one.bad)
console.log(`${rows.length} lines; limit ${limit.toFixed(2)}: refuses ${bad.filter(({ score }) => score > limit).length}/${bad.length} bad, ${kind.filter((score) => score > limit).length}/${kind.length} kind`)

const weights = train(rows)
const scale = Math.max(...weights.map(Math.abs)) / 127
const small = Int8Array.from(weights, (weight) => Math.round(weight / scale))
writeFileSync(new URL('../../frontend/src/room3d/lab/notebook/manners/model.ts', import.meta.url), `// Written by pip-ml/manners/train.mjs; not by hand.
export const SCALE = ${scale}
export const WEIGHTS = '${Buffer.from(small.buffer).toString('base64')}'
export const LINE = ${limit}
`)
