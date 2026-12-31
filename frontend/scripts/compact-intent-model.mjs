#!/usr/bin/env node
// Compacts frontend/src/pip/tutor/intentModel.json (format 2: newline-joined terms,
// scaled Uint16 IDF, column-major bitmask + zigzag-varint intent weights, split-stream
// delta-varint command weights) and verifies identical intents and <0.005 confidence drift
// across every training, validation, test, everyday, and parity sentence.
//
// Usage:
//   node scripts/compact-intent-model.mjs [--in <v1.json>] [--out <v2.json>]
import fs from 'node:fs'
import path from 'node:path'
import zlib from 'node:zlib'
import { fileURLToPath } from 'node:url'
import { performance } from 'node:perf_hooks'

const ROOT = fileURLToPath(new URL('../..', import.meta.url))
const DEFAULT_MODEL = path.join(ROOT, 'frontend/src/pip/tutor/intentModel.json')
const DATA_DIR = path.join(ROOT, 'pip-ml/tutor/data')
const EVERYDAY_DIR = path.join(ROOT, 'pip-ml/tutor/everyday')

const args = process.argv.slice(2)
const arg = (flag, fallback) => {
  const i = args.indexOf(flag)
  return i >= 0 ? args[i + 1] : fallback
}
const IN_PATH = path.resolve(arg('--in', DEFAULT_MODEL))
const OUT_PATH = path.resolve(arg('--out', DEFAULT_MODEL))

export const IDF_SCALE = 100
export const INTENT_WEIGHT_SCALE = 100
export const COMMAND_WEIGHT_SCALE = 20

function pushVarint(out, n) {
  let x = n >>> 0
  while (x >= 0x80) {
    out.push((x & 0x7f) | 0x80)
    x >>>= 7
  }
  out.push(x)
}

function zigzag(n) {
  return n >= 0 ? n * 2 : (-n) * 2 - 1
}

function packTerms(vocab) {
  const entries = Object.entries(vocab)
  const arr = new Array(entries.length)
  for (const [term, idx] of entries) {
    if (term.includes('\n')) throw new Error(`Newline in vocabulary term: ${JSON.stringify(term)}`)
    arr[idx] = term
  }
  return arr.join('\n')
}

function packIdf(idf, scale) {
  const u16 = new Uint16Array(idf.length)
  for (let i = 0; i < idf.length; i++) {
    const q = Math.round(idf[i] * scale)
    if (q < 0 || q > 65535) throw new Error(`IDF out of Uint16 range: ${idf[i]}`)
    u16[i] = q
  }
  return Buffer.from(u16.buffer).toString('base64')
}

function encodeCscWeights(rows, nFeatures, scale) {
  if (rows.length > 16) throw new Error(`CSC 16-bit mask supports at most 16 classes, got ${rows.length}`)
  const cols = Array.from({ length: nFeatures }, () => [])
  for (let c = 0; c < rows.length; c++) {
    const r = rows[c]
    for (let k = 0; k < r.i.length; k++) {
      const q = Math.round(r.v[k] * scale)
      if (q !== 0) cols[r.i[k]].push([c, q])
    }
  }
  const masks = new Uint16Array(nFeatures)
  const vals = []
  for (let f = 0; f < nFeatures; f++) {
    let m = 0
    for (const [c, q] of cols[f]) {
      m |= 1 << c
      pushVarint(vals, zigzag(q))
    }
    masks[f] = m
  }
  return {
    m: Buffer.from(masks.buffer).toString('base64'),
    v: Buffer.from(vals).toString('base64'),
  }
}

function encodeCsrWeights(rows, scale) {
  const lens = [], ib = [], vb = []
  for (const r of rows) {
    let cnt = 0, prev = 0
    const tmpI = [], tmpV = []
    for (let k = 0; k < r.i.length; k++) {
      const q = Math.round(r.v[k] * scale)
      if (q === 0) continue
      tmpI.push(r.i[k] - prev)
      prev = r.i[k]
      tmpV.push(zigzag(q))
      cnt++
    }
    pushVarint(lens, cnt)
    for (const d of tmpI) pushVarint(ib, d)
    for (const v of tmpV) pushVarint(vb, v)
  }
  return {
    n: Buffer.from(lens).toString('base64'),
    i: Buffer.from(ib).toString('base64'),
    v: Buffer.from(vb).toString('base64'),
  }
}

export function compactIntentModel(v1) {
  const wDim = v1.wordVectorizer.idf.length
  const cDim = v1.charVectorizer.idf.length
  return {
    format: 2,
    modelVersion: v1.modelVersion,
    selectedModel: v1.selectedModel,
    scoreMode: v1.scoreMode,
    confidenceThreshold: v1.confidenceThreshold,
    labels: v1.labels,
    preprocessing: v1.preprocessing,
    wordVectorizer: {
      ngramRange: v1.wordVectorizer.ngramRange,
      sublinearTf: v1.wordVectorizer.sublinearTf,
      terms: packTerms(v1.wordVectorizer.vocab),
      idfScale: IDF_SCALE,
      idf: packIdf(v1.wordVectorizer.idf, IDF_SCALE),
    },
    charVectorizer: {
      ngramRange: v1.charVectorizer.ngramRange,
      sublinearTf: v1.charVectorizer.sublinearTf,
      terms: packTerms(v1.charVectorizer.vocab),
      idfScale: IDF_SCALE,
      idf: packIdf(v1.charVectorizer.idf, IDF_SCALE),
    },
    bias: v1.bias.map(b => Number(b.toFixed(4))),
    weightScale: INTENT_WEIGHT_SCALE,
    weights: encodeCscWeights(v1.weights, wDim + cDim, INTENT_WEIGHT_SCALE),
    commands: {
      labels: v1.commands.labels,
      byIntent: v1.commands.byIntent,
      bias: v1.commands.bias,
      weightScale: COMMAND_WEIGHT_SCALE,
      weights: encodeCsrWeights(v1.commands.weights, COMMAND_WEIGHT_SCALE),
    },
    metadata: v1.metadata,
  }
}

// ---------- Decoder & inference matching intentClassifier.ts 1:1 ----------

function readAllVarints(b64) {
  const buf = Buffer.from(b64, 'base64')
  const out = []
  for (let p = 0; p < buf.length;) {
    let v = 0, s = 0
    while (true) {
      const b = buf[p++]
      v |= (b & 0x7f) << s
      if (!(b & 0x80)) break
      s += 7
    }
    out.push(v)
  }
  return out
}

function unzigzag(z) {
  return (z & 1) ? -((z + 1) >>> 1) : (z >>> 1)
}

function unpackModel(raw) {
  if (raw.format !== 2) {
    return {
      ...raw,
      wVocab: new Map(Object.entries(raw.wordVectorizer.vocab)),
      wIdf: Float32Array.from(raw.wordVectorizer.idf),
      cVocab: new Map(Object.entries(raw.charVectorizer.vocab)),
      cIdf: Float32Array.from(raw.charVectorizer.idf),
      intentCols: null,
      intentRows: raw.weights,
      cmdRows: raw.commands.weights,
    }
  }
  const unpackVec = (vec) => {
    const terms = vec.terms.split('\n')
    const vocab = new Map()
    for (let i = 0; i < terms.length; i++) vocab.set(terms[i], i)
    const buf = Buffer.from(vec.idf, 'base64')
    const u16 = new Uint16Array(buf.buffer, buf.byteOffset, buf.byteLength / 2)
    const idf = new Float32Array(u16.length)
    for (let i = 0; i < u16.length; i++) idf[i] = u16[i] / vec.idfScale
    return { vocab, idf }
  }
  const wv = unpackVec(raw.wordVectorizer)
  const cv = unpackVec(raw.charVectorizer)
  const nFeatures = wv.idf.length + cv.idf.length

  // Decode CSC intent weights into flat typed arrays
  const mb = Buffer.from(raw.weights.m, 'base64')
  const masks = new Uint16Array(mb.buffer, mb.byteOffset, nFeatures)
  const zv = readAllVarints(raw.weights.v)
  const colOff = new Uint32Array(nFeatures + 1)
  const colCls = new Uint8Array(zv.length)
  const colVal = new Float32Array(zv.length)
  let k = 0
  for (let f = 0; f < nFeatures; f++) {
    colOff[f] = k
    let m = masks[f]
    for (let c = 0; m; c++, m >>>= 1) {
      if (m & 1) {
        colCls[k] = c
        colVal[k] = unzigzag(zv[k]) / raw.weightScale
        k++
      }
    }
  }
  colOff[nFeatures] = k

  // Decode CSR command weights
  const lens = readAllVarints(raw.commands.weights.n)
  const di = readAllVarints(raw.commands.weights.i)
  const czv = readAllVarints(raw.commands.weights.v)
  const cmdRows = []
  let ck = 0
  for (let r = 0; r < raw.commands.labels.length; r++) {
    const len = lens[r]
    const i = new Uint16Array(len)
    const v = new Float32Array(len)
    let idx = 0
    for (let j = 0; j < len; j++, ck++) {
      idx += di[ck]
      i[j] = idx
      v[j] = unzigzag(czv[ck]) / raw.commands.weightScale
    }
    cmdRows.push({ i, v })
  }

  return {
    ...raw,
    wVocab: wv.vocab,
    wIdf: wv.idf,
    cVocab: cv.vocab,
    cIdf: cv.idf,
    intentCols: { colOff, colCls, colVal },
    intentRows: null,
    cmdRows,
  }
}

const NO_KNOWN_WORD_CONFIDENCE = 0.5
const preprocess = t => t.normalize('NFC').toLowerCase().trim().replace(/\s+/g, ' ')
function softmax(logits) {
  let m = -Infinity
  for (const v of logits) if (v > m) m = v
  const exps = logits.map(v => Math.exp(v - m))
  const s = exps.reduce((a, b) => a + b, 0)
  return exps.map(e => e / (s || 1))
}

function classify(m, rawInput) {
  const s = preprocess(rawInput)
  const wDim = m.wIdf.length
  const tokens = s.match(/[\p{L}\p{N}_]+/gu) ?? []
  const wCounts = new Map()
  for (let i = 0; i < tokens.length; i++) {
    const idx = m.wVocab.get(tokens[i])
    if (idx !== undefined) wCounts.set(idx, (wCounts.get(idx) ?? 0) + 1)
    if (i + 1 < tokens.length) {
      const bg = m.wVocab.get(`${tokens[i]} ${tokens[i + 1]}`)
      if (bg !== undefined) wCounts.set(bg, (wCounts.get(bg) ?? 0) + 1)
    }
  }
  const combined = new Map()
  let wNormSq = 0
  const wTemp = []
  for (const [idx, cnt] of wCounts) {
    const val = (1 + Math.log(cnt)) * m.wIdf[idx]
    wTemp.push([idx, val])
    wNormSq += val * val
  }
  if (wNormSq > 0) {
    const inv = 1 / Math.sqrt(wNormSq)
    for (const [idx, val] of wTemp) combined.set(idx, val * inv)
  }
  const cCounts = new Map()
  for (const tok of s ? s.split(' ') : []) {
    if (!tok) continue
    const padded = ` ${tok} `
    const plen = padded.length
    for (let n = 3; n <= 5; n++) {
      if (plen < n) continue
      for (let j = 0; j <= plen - n; j++) {
        const idx = m.cVocab.get(padded.slice(j, j + n))
        if (idx !== undefined) cCounts.set(idx, (cCounts.get(idx) ?? 0) + 1)
      }
    }
  }
  let cNormSq = 0
  const cTemp = []
  for (const [idx, cnt] of cCounts) {
    const val = (1 + Math.log(cnt)) * m.cIdf[idx]
    cTemp.push([idx, val])
    cNormSq += val * val
  }
  if (cNormSq > 0) {
    const inv = 1 / Math.sqrt(cNormSq)
    for (const [idx, val] of cTemp) combined.set(wDim + idx, val * inv)
  }

  let logits
  if (m.intentCols) {
    logits = m.bias.slice()
    const { colOff, colCls, colVal } = m.intentCols
    for (const [f, val] of combined) {
      for (let k = colOff[f], end = colOff[f + 1]; k < end; k++) {
        logits[colCls[k]] += val * colVal[k]
      }
    }
  } else {
    logits = m.intentRows.map((row, c) => {
      let sc = m.bias[c]
      for (let k = 0; k < row.i.length; k++) {
        const v = combined.get(row.i[k])
        if (v !== undefined) sc += v * row.v[k]
      }
      return sc
    })
  }

  const probs = softmax(logits)
  let top = 0
  for (let i = 1; i < probs.length; i++) if (probs[i] > probs[top]) top = i
  const threshold = wCounts.size > 0 ? m.confidenceThreshold : Math.max(m.confidenceThreshold, NO_KNOWN_WORD_CONFIDENCE)
  const rejected = probs[top] < threshold
  const intent = rejected ? 'unknown_unsupported' : m.labels[top]
  const allowed = m.commands.byIntent[intent]
  let command = null
  if (allowed?.length) {
    let bestIdx = allowed[0], bestScore = -Infinity
    for (const ci of allowed) {
      const row = m.cmdRows[ci]
      let sc = m.commands.bias[ci]
      for (let k = 0; k < row.i.length; k++) {
        const v = combined.get(row.i[k])
        if (v !== undefined) sc += v * row.v[k]
      }
      if (sc > bestScore) { bestScore = sc; bestIdx = ci }
    }
    command = m.commands.labels[bestIdx]
  }
  return { intent, confidence: Number(probs[top].toFixed(5)), command, rejected }
}

function loadDatasets() {
  const readJsonl = p => fs.readFileSync(p, 'utf8').split('\n').filter(Boolean).map(l => JSON.parse(l).user_input)
  return {
    train: readJsonl(path.join(DATA_DIR, 'train.jsonl')),
    val: readJsonl(path.join(DATA_DIR, 'val.jsonl')),
    test: readJsonl(path.join(DATA_DIR, 'test.jsonl')),
    everydayTrain: fs.readFileSync(path.join(EVERYDAY_DIR, 'train.txt'), 'utf8')
      .split('\n').map(l => l.trim()).filter(l => l && !l.startsWith('#') && !/^\[/.test(l)),
    everydayTest: fs.readFileSync(path.join(EVERYDAY_DIR, 'test.tsv'), 'utf8')
      .split('\n').filter(l => l.trim() && !l.startsWith('#')).map(l => l.split('\t')[2]),
    parity: JSON.parse(fs.readFileSync(path.join(DATA_DIR, 'parity_cases.json'), 'utf8')).map(c => c.input),
  }
}

function measureSizes(text) {
  const buf = Buffer.from(text, 'utf8')
  const gz = zlib.gzipSync(buf, { level: 9 }).length
  const br = zlib.brotliCompressSync(buf, { params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 11 } }).length
  return { raw: buf.length, gz, br }
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  const origText = fs.readFileSync(IN_PATH, 'utf8')
  const origJson = JSON.parse(origText)
  if (origJson.format === 2) {
    console.error(`${IN_PATH} is already format 2. Pass --in <original-v1.json> to re-compact and compare.`)
    process.exit(1)
  }

  const compactJson = compactIntentModel(origJson)
  const compactText = JSON.stringify(compactJson)

  const before = measureSizes(origText)
  const after = measureSizes(compactText)

  // Measure parse + unpack time (median of 5 runs)
  const benchParse = (txt) => {
    const times = []
    for (let i = 0; i < 5; i++) {
      const t0 = performance.now()
      unpackModel(JSON.parse(txt))
      times.push(performance.now() - t0)
    }
    times.sort((a, b) => a - b)
    return times[2]
  }
  const parseBeforeMs = benchParse(origText)
  const parseAfterMs = benchParse(compactText)

  // Compare on EVERY sentence across all splits
  const mBefore = unpackModel(origJson)
  const mAfter = unpackModel(compactJson)
  const datasets = loadDatasets()
  let totalSentences = 0, totalIntentDiff = 0, totalCmdDiff = 0, globalMaxDiff = 0, globalSumDiff = 0

  console.log('\nPer-split verification (original vs compacted):')
  for (const [name, list] of Object.entries(datasets)) {
    let intDiff = 0, cmdDiff = 0, maxD = 0, sumD = 0
    for (const text of list) {
      const a = classify(mBefore, text)
      const b = classify(mAfter, text)
      if (a.intent !== b.intent) intDiff++
      if (a.command !== b.command) cmdDiff++
      const d = Math.abs(a.confidence - b.confidence)
      if (d > maxD) maxD = d
      sumD += d
    }
    totalSentences += list.length
    totalIntentDiff += intDiff
    totalCmdDiff += cmdDiff
    if (maxD > globalMaxDiff) globalMaxDiff = maxD
    globalSumDiff += sumD
    console.log(`  ${name.padEnd(15)} n=${String(list.length).padStart(4)} | intentDiff=${intDiff} cmdDiff=${cmdDiff} | maxConfDiff=${maxD.toFixed(5)} meanConfDiff=${(sumD / list.length).toFixed(6)}`)
  }

  console.log(`\nALL SPLITS: n=${totalSentences} | intentDiff=${totalIntentDiff} cmdDiff=${totalCmdDiff} | maxConfDiff=${globalMaxDiff.toFixed(5)} meanConfDiff=${(globalSumDiff / totalSentences).toFixed(6)}`)
  console.log(`Size: raw ${before.raw} -> ${after.raw} B (-${((1 - after.raw / before.raw) * 100).toFixed(1)}%) | gz ${before.gz} -> ${after.gz} B (-${((1 - after.gz / before.gz) * 100).toFixed(1)}%) | br ${before.br} -> ${after.br} B (-${((1 - after.br / before.br) * 100).toFixed(1)}%)`)
  console.log(`Parse+unpack median: ${parseBeforeMs.toFixed(1)} ms -> ${parseAfterMs.toFixed(1)} ms`)

  if (totalIntentDiff > 0 || globalMaxDiff >= 0.005) {
    console.error('FAILED verification threshold!')
    process.exit(1)
  }

  fs.writeFileSync(OUT_PATH, compactText, 'utf8')
  console.log(`Wrote compacted model to ${OUT_PATH}`)
}
