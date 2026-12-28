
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
  i: number[]
  v: number[]
}

interface ExportedIntentModel {
  modelVersion: string
  selectedModel: string
  scoreMode: string
  confidenceThreshold: number
  labels: TutorIntentId[]
  wordVectorizer: {
    ngramRange: [number, number]
    sublinearTf: boolean
    vocab: Record<string, number>
    idf: number[]
  }
  charVectorizer: {
    ngramRange: [number, number]
    sublinearTf: boolean
    vocab: Record<string, number>
    idf: number[]
  }
  bias: number[]
  weights: SparseRow[]
  /** Which command answers a question, among those its intent allows (indexes into `labels`). */
  commands: {
    labels: string[]
    byIntent: Partial<Record<TutorIntentId, number[]>>
    bias: number[]
    weights: SparseRow[]
  }
  metadata: {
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

let MODEL: ExportedIntentModel | null = null
let loading: Promise<void> | null = null
/** Set when the last load attempt failed; cleared once a later attempt succeeds. */
let lastLoadFailed = false

export type IntentModelLoadState = 'idle' | 'loading' | 'ready' | 'failed'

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
 * Load the ~990 kB intent model (344 kB gzipped) on demand: when the visitor touches PIP, types a pip command
 * or enters a line that is no command and no slip, never before. Concurrent callers share one in-flight request; a failed load clears the cache so
 * a later call can retry.
 */
export function loadIntentModel(): Promise<void> {
  if (MODEL) return Promise.resolve()
  if (!loading) {
    loading = import('./intentModel.json')
      .then(mod => {
        MODEL = (mod.default ?? mod) as unknown as ExportedIntentModel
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
export function preprocessTutorText(text: string): string {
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
  const wv = model.wordVectorizer
  const cv = model.charVectorizer
  const wDim = wv.idf.length

  // 1. Word 1-2 grams
  const tokens = extractWordTokens(s)
  const wCounts = new Map<number, number>()
  for (let i = 0; i < tokens.length; i++) {
    const idx = wv.vocab[tokens[i]]
    if (idx !== undefined) {
      wCounts.set(idx, (wCounts.get(idx) ?? 0) + 1)
    }
    if (i + 1 < tokens.length) {
      const bgIdx = wv.vocab[`${tokens[i]} ${tokens[i + 1]}`]
      if (bgIdx !== undefined) {
        wCounts.set(bgIdx, (wCounts.get(bgIdx) ?? 0) + 1)
      }
    }
  }

  const combined = new Map<number, number>()
  let wNormSq = 0
  const wTemp: [number, number][] = []
  for (const [idx, cnt] of wCounts.entries()) {
    const val = (1 + Math.log(cnt)) * wv.idf[idx]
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
        const idx = cv.vocab[padded.slice(j, j + n)]
        if (idx !== undefined) {
          cCounts.set(idx, (cCounts.get(idx) ?? 0) + 1)
        }
      }
    }
  }

  let cNormSq = 0
  const cTemp: [number, number][] = []
  for (const [idx, cnt] of cCounts.entries()) {
    const val = (1 + Math.log(cnt)) * cv.idf[idx]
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
  const logits = scoreRows(model.bias, model.weights, combined)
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
    const scores = scoreRows(model.commands.bias, model.commands.weights, combined)
    command = model.commands.labels[allowed.reduce((best, i) => (scores[i] > scores[best] ? i : best))]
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
