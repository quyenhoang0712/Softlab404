
export type TutorIntentId =
  | 'advanced_usage'
  | 'beginner_tutorial'
  | 'command_explanation'
  | 'command_identification'
  | 'command_syntax'
  | 'contextual_recommendation'
  | 'error_recognition'
  | 'feature_discovery'
  | 'natural_language_request'
  | 'room_navigation'
  | 'small_talk'
  | 'typo_correction'
  | 'unknown_unsupported'

interface SparseRow {
  i: ArrayLike<number>
  v: ArrayLike<number>
}

interface CompactVectorizer {
  ngramRange: [number, number]
  sublinearTf: boolean
  terms: string
  idfScale: number
  idf: string
}

interface LegacyVectorizer {
  ngramRange: [number, number]
  sublinearTf: boolean
  vocab: Record<string, number>
  idf: number[]
}

interface ModelMetadata {
  randomSeed: number
  datasetVersion: string
  trainSize: number
  valSize: number
  testSize: number
  featureCount: number
  selectedBy: string
  validationMacroF1: number
  testMacroF1: number
  testAccuracy: number
  /** On hand-written everyday sentences, never trained on: the figure nearest to real visitors. */
  everydayAccuracy: number
}

interface CompactIntentModel {
  format: 2
  modelVersion: string
  selectedModel: string
  scoreMode: string
  confidenceThreshold: number
  labels: TutorIntentId[]
  wordVectorizer: CompactVectorizer
  charVectorizer: CompactVectorizer
  bias: number[]
  weightScale: number
  weights: { m: string; v: string }
  commands: {
    labels: string[]
    byIntent: Partial<Record<TutorIntentId, number[]>>
    bias: number[]
    weightScale: number
    weights: { n: string; i: string; v: string }
  }
  metadata: ModelMetadata
}

interface LegacyIntentModel {
  format?: 1
  modelVersion: string
  selectedModel: string
  scoreMode: string
  confidenceThreshold: number
  labels: TutorIntentId[]
  wordVectorizer: LegacyVectorizer
  charVectorizer: LegacyVectorizer
  bias: number[]
  weights: SparseRow[]
  /** Which command answers a question, among those its intent allows (indexes into `labels`). */
  commands: {
    labels: string[]
    byIntent: Partial<Record<TutorIntentId, number[]>>
    bias: number[]
    weights: SparseRow[]
  }
  metadata: ModelMetadata
}

type ExportedIntentModel = CompactIntentModel | LegacyIntentModel

/** Unpacked runtime representation: Maps and typed arrays built once on load. */
interface UnpackedIntentModel {
  modelVersion: string
  selectedModel: string
  confidenceThreshold: number
  labels: TutorIntentId[]
  wVocab: Map<string, number>
  wIdf: Float32Array
  cVocab: Map<string, number>
  cIdf: Float32Array
  bias: number[]
  /** Column-major intent weights (format 2): scores only the active features in the input. */
  intentCols: { colOff: Uint32Array; colCls: Uint8Array; colVal: Float32Array } | null
  intentRows: SparseRow[] | null
  commands: {
    labels: string[]
    byIntent: Partial<Record<TutorIntentId, number[]>>
    bias: number[]
    weights: SparseRow[]
  }
  metadata: ModelMetadata
}

export interface IntentPrediction {
  intent: TutorIntentId
  confidence: number
  rawTopIntent: TutorIntentId
  rejected: boolean
  /** The command that answers it, or 'say:topic' for small talk; null when out of scope, or when the question names the command. */
  command: string | null
  topAlternatives: { intent: TutorIntentId; score: number }[]
  latencyMs: number
  /** False while the intent model is still loading; the prediction is then a safe 'unknown_unsupported'. */
  modelReady: boolean
}

/** What it takes to be understood without a single known word: a misspelled 'sorryyy' gets there, a random word does not. */
const NO_KNOWN_WORD_CONFIDENCE = 0.5

let MODEL: UnpackedIntentModel | null = null
let loading: Promise<void> | null = null
/** Set when the last load attempt failed; cleared once a later attempt succeeds. */
let lastLoadFailed = false

export type IntentModelLoadState = 'idle' | 'loading' | 'ready' | 'failed'

function decodeBase64(b64: string): Uint8Array {
  const bin = atob(b64)
  const out = new Uint8Array(bin.length)
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i)
  return out
}

function readAllVarints(b64: string): number[] {
  const bytes = decodeBase64(b64)
  const out: number[] = []
  for (let p = 0; p < bytes.length;) {
    let v = 0
    let shift = 0
    for (;;) {
      const b = bytes[p++]
      v |= (b & 0x7f) << shift
      if (!(b & 0x80)) break
      shift += 7
    }
    out.push(v)
  }
  return out
}

function unzigzag(z: number): number {
  return (z & 1) ? -((z + 1) >>> 1) : (z >>> 1)
}

function unpackVectorizer(vec: CompactVectorizer): { vocab: Map<string, number>; idf: Float32Array } {
  const terms = vec.terms.split('\n')
  const vocab = new Map<string, number>()
  for (let i = 0; i < terms.length; i++) vocab.set(terms[i], i)
  const raw = decodeBase64(vec.idf)
  const u16 = new Uint16Array(raw.buffer, raw.byteOffset, raw.byteLength / 2)
  const idf = new Float32Array(u16.length)
  const inv = 1 / vec.idfScale
  for (let i = 0; i < u16.length; i++) idf[i] = u16[i] * inv
  return { vocab, idf }
}

function unpackModel(raw: ExportedIntentModel): UnpackedIntentModel {
  if (raw.format !== 2) {
    return {
      modelVersion: raw.modelVersion,
      selectedModel: raw.selectedModel,
      confidenceThreshold: raw.confidenceThreshold,
      labels: raw.labels,
      wVocab: new Map(Object.entries(raw.wordVectorizer.vocab)),
      wIdf: Float32Array.from(raw.wordVectorizer.idf),
      cVocab: new Map(Object.entries(raw.charVectorizer.vocab)),
      cIdf: Float32Array.from(raw.charVectorizer.idf),
      bias: raw.bias,
      intentCols: null,
      intentRows: raw.weights,
      commands: raw.commands,
      metadata: raw.metadata,
    }
  }
  const wv = unpackVectorizer(raw.wordVectorizer)
  const cv = unpackVectorizer(raw.charVectorizer)
  const nFeatures = wv.idf.length + cv.idf.length

  // Column-major intent weights: 16-bit class mask per feature + zigzag varint values.
  const maskBytes = decodeBase64(raw.weights.m)
  const masks = new Uint16Array(maskBytes.buffer, maskBytes.byteOffset, nFeatures)
  const zv = readAllVarints(raw.weights.v)
  const colOff = new Uint32Array(nFeatures + 1)
  const colCls = new Uint8Array(zv.length)
  const colVal = new Float32Array(zv.length)
  const invW = 1 / raw.weightScale
  let k = 0
  for (let f = 0; f < nFeatures; f++) {
    colOff[f] = k
    let m = masks[f]
    for (let c = 0; m; c++, m >>>= 1) {
      if (m & 1) {
        colCls[k] = c
        colVal[k] = unzigzag(zv[k]) * invW
        k++
      }
    }
  }
  colOff[nFeatures] = k

  // Row-major command weights: row lengths + delta-coded indices + zigzag varint values.
  const lens = readAllVarints(raw.commands.weights.n)
  const di = readAllVarints(raw.commands.weights.i)
  const czv = readAllVarints(raw.commands.weights.v)
  const invC = 1 / raw.commands.weightScale
  const cmdWeights: SparseRow[] = []
  let ck = 0
  for (let r = 0; r < raw.commands.labels.length; r++) {
    const len = lens[r]
    const i = new Uint16Array(len)
    const v = new Float32Array(len)
    let idx = 0
    for (let j = 0; j < len; j++, ck++) {
      idx += di[ck]
      i[j] = idx
      v[j] = unzigzag(czv[ck]) * invC
    }
    cmdWeights.push({ i, v })
  }

  return {
    modelVersion: raw.modelVersion,
    selectedModel: raw.selectedModel,
    confidenceThreshold: raw.confidenceThreshold,
    labels: raw.labels,
    wVocab: wv.vocab,
    wIdf: wv.idf,
    cVocab: cv.vocab,
    cIdf: cv.idf,
    bias: raw.bias,
    intentCols: { colOff, colCls, colVal },
    intentRows: null,
    commands: {
      labels: raw.commands.labels,
      byIntent: raw.commands.byIntent,
      bias: raw.commands.bias,
      weights: cmdWeights,
    },
    metadata: raw.metadata,
  }
}

/** True once the lazily loaded intent model is available for inference. */
export function isIntentModelReady(): boolean {
  return MODEL !== null
}

/**
 * Where the lazy model load stands. 'failed' persists between attempts so callers can tell
 * "still downloading" apart from "the download broke" (a retry while failed reports 'loading').
 */
export function getIntentModelLoadState(): IntentModelLoadState {
  if (MODEL) return 'ready'
  if (loading) return 'loading'
  return lastLoadFailed ? 'failed' : 'idle'
}

/**
 * Load the ~290 kB compact intent model (~150 kB gzipped) on demand: when the visitor touches PIP, types a pip command
 * or enters a line that is no command and no slip, never before. Concurrent callers share one in-flight request; a failed load clears the cache so
 * a later call can retry.
 */
export function loadIntentModel(): Promise<void> {
  if (MODEL) return Promise.resolve()
  if (!loading) {
    loading = import('./intentModel.json')
      .then(mod => {
        MODEL = unpackModel((mod.default ?? mod) as unknown as ExportedIntentModel)
        lastLoadFailed = false
      })
      .catch(error => {
        loading = null
        lastLoadFailed = true
        throw error
      })
  }
  return loading
}

function notReadyPrediction(): IntentPrediction {
  return {
    intent: 'unknown_unsupported',
    confidence: 0,
    rawTopIntent: 'unknown_unsupported',
    rejected: true,
    command: null,
    topAlternatives: [],
    latencyMs: 0,
    modelReady: false,
  }
}

/**
 * Deterministic preprocessing matching Python `preprocess_text()` 1:1.
 */
function preprocessTutorText(text: string): string {
  return text.normalize('NFC').toLowerCase().trim().replace(/\s+/g, ' ')
}

function extractWordTokens(normalized: string): string[] {
  // Matches Python's `re.findall(r"\b\w+\b", s, flags=re.UNICODE)` for Latin + Vietnamese diacritics
  return normalized.match(/[\p{L}\p{N}_]+/gu) ?? []
}

function softmax(logits: number[]): number[] {
  let maxVal = -Infinity
  for (const v of logits) if (v > maxVal) maxVal = v
  const exps = logits.map(v => Math.exp(v - maxVal))
  const sum = exps.reduce((a, b) => a + b, 0)
  return exps.map(e => e / (sum || 1))
}

/** Linear scores of every row for a sparse feature vector. */
function scoreRows(bias: number[], rows: SparseRow[], features: Map<number, number>): number[] {
  return rows.map((row, c) => {
    let score = bias[c]
    for (let k = 0; k < row.i.length; k++) {
      const value = features.get(row.i[k])
      if (value !== undefined) score += value * row.v[k]
    }
    return score
  })
}

/**
 * Exact on-device browser inference for PIP's trained TF-IDF (word + char_wb)
 * Logistic Regression intent classifier. Runs 100% locally in < 1ms.
 */
export function classifyTutorIntent(rawInput: string): IntentPrediction {
  if (!MODEL) {
    loadIntentModel().catch(() => {})
    return notReadyPrediction()
  }
  const model = MODEL
  const t0 = typeof performance !== 'undefined' ? performance.now() : Date.now()
  const s = preprocessTutorText(rawInput)
  const wDim = model.wIdf.length

  // 1. Word 1-2 grams
  const tokens = extractWordTokens(s)
  const wCounts = new Map<number, number>()
  for (let i = 0; i < tokens.length; i++) {
    const idx = model.wVocab.get(tokens[i])
    if (idx !== undefined) {
      wCounts.set(idx, (wCounts.get(idx) ?? 0) + 1)
    }
    if (i + 1 < tokens.length) {
      const bgIdx = model.wVocab.get(`${tokens[i]} ${tokens[i + 1]}`)
      if (bgIdx !== undefined) {
        wCounts.set(bgIdx, (wCounts.get(bgIdx) ?? 0) + 1)
      }
    }
  }

  const combined = new Map<number, number>()
  let wNormSq = 0
  const wTemp: [number, number][] = []
  for (const [idx, cnt] of wCounts.entries()) {
    const val = (1 + Math.log(cnt)) * model.wIdf[idx]
    wTemp.push([idx, val])
    wNormSq += val * val
  }
  if (wNormSq > 0) {
    const invN = 1 / Math.sqrt(wNormSq)
    for (const [idx, val] of wTemp) {
      combined.set(idx, val * invN)
    }
  }

  // 2. Char_wb 3-5 grams
  const cCounts = new Map<number, number>()
  const wsTokens = s ? s.split(' ') : []
  for (const tok of wsTokens) {
    if (!tok) continue
    const padded = ` ${tok} `
    const plen = padded.length
    for (let n = 3; n <= 5; n++) {
      if (plen < n) continue
      for (let j = 0; j <= plen - n; j++) {
        const idx = model.cVocab.get(padded.slice(j, j + n))
        if (idx !== undefined) {
          cCounts.set(idx, (cCounts.get(idx) ?? 0) + 1)
        }
      }
    }
  }

  let cNormSq = 0
  const cTemp: [number, number][] = []
  for (const [idx, cnt] of cCounts.entries()) {
    const val = (1 + Math.log(cnt)) * model.cIdf[idx]
    cTemp.push([idx, val])
    cNormSq += val * val
  }
  if (cNormSq > 0) {
    const invN = 1 / Math.sqrt(cNormSq)
    for (const [idx, val] of cTemp) {
      combined.set(wDim + idx, val * invN)
    }
  }

  // 3. Linear dot product per class
  let logits: number[]
  if (model.intentCols) {
    logits = model.bias.slice()
    const { colOff, colCls, colVal } = model.intentCols
    for (const [f, val] of combined.entries()) {
      for (let k = colOff[f], end = colOff[f + 1]; k < end; k++) {
        logits[colCls[k]] += val * colVal[k]
      }
    }
  } else {
    logits = scoreRows(model.bias, model.intentRows!, combined)
  }
  const probs = softmax(logits)
  const ranked = probs
    .map((score, idx) => ({ intent: model.labels[idx], score }))
    .sort((a, b) => b.score - a.score)

  const top = ranked[0]
  // Without one word it knows, the answer rests on scraps of letters or on nothing: 'asdf' is no insult, 'pwd' no laugh.
  const threshold = wCounts.size > 0 ? model.confidenceThreshold : Math.max(model.confidenceThreshold, NO_KNOWN_WORD_CONFIDENCE)
  const rejected = top.score < threshold
  const finalIntent: TutorIntentId = rejected ? 'unknown_unsupported' : top.intent
  const allowed = model.commands.byIntent[finalIntent]
  let command: string | null = null
  if (allowed?.length) {
    let bestIdx = allowed[0]
    let bestScore = -Infinity
    for (const ci of allowed) {
      const row = model.commands.weights[ci]
      let sc = model.commands.bias[ci]
      for (let k = 0; k < row.i.length; k++) {
        const value = combined.get(row.i[k])
        if (value !== undefined) sc += value * row.v[k]
      }
      if (sc > bestScore) {
        bestScore = sc
        bestIdx = ci
      }
    }
    command = model.commands.labels[bestIdx]
  }
  const t1 = typeof performance !== 'undefined' ? performance.now() : Date.now()

  return {
    intent: finalIntent,
    confidence: Number(top.score.toFixed(5)),
    rawTopIntent: top.intent,
    command,
    rejected,
    topAlternatives: ranked.slice(0, 3).map(r => ({
      intent: r.intent,
      score: Number(r.score.toFixed(4)),
    })),
    latencyMs: Number((t1 - t0).toFixed(3)),
    modelReady: true,
  }
}

export function getIntentModelMetadata() {
  if (!MODEL) return null
  return {
    modelVersion: MODEL.modelVersion,
    selectedModel: MODEL.selectedModel,
    confidenceThreshold: MODEL.confidenceThreshold,
    labelCount: MODEL.labels.length,
    ...MODEL.metadata,
  }
}
