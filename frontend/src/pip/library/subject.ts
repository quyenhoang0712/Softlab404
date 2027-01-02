import { CONCEPT_SYNONYMS, STOPWORDS, foldVietnamese, hasDiacritics } from './synonyms'
import type { BookPassage } from './types'

/** What the lessons are about but never call a concept of its own. */
const SUBJECTS = ['computer vision', 'cv', 'python', 'mo phong', 'du lieu', 'mo hinh', 'model', 'camera']

/** The shape of a Vietnamese syllable without its marks: 'mua', 'nang', 'giua'; not 'lidar', 'vae' or 'otsu'. */
const SYLLABLE =
  /^(?:ngh?|nh|ch|gh|gi|kh|ph|qu|th|tr|[bcdghklmnpqrstvx])?(?:[aeiouy]|ai|ao|au|ay|eo|eu|ia|ie|iu|oa|oe|oi|oo|ua|ue|ui|uo|uu|uy|ye|ieu|yeu|oai|oay|uay|uoi|uou|uya|uye)(?:ng|nh|ch|[cmnpt])?$/

/** Everyday words of a Vietnamese line typed without marks. */
const PLAIN_VIETNAMESE = /\b(?:la|gi|sao|khong|nao|nhu|cua|dung|khac|voi|lam|bi)\b/

const LONGEST_TERM = 4

function words(text: string): string[] {
  return foldVietnamese(text).match(/[a-z0-9_-]+/g) ?? []
}

const isTermWord = (word: string) => word.length > 2 && !SYLLABLE.test(word) && !STOPWORDS.has(word) && !/^\d+$/.test(word)

/** Every name the books give to something they teach: the concepts, the bold terms, and the technical words of the titles. */
export function collectTaughtTerms(passages: readonly BookPassage[]): TaughtTerms {
  const terms = new Set<string>([...CONCEPT_SYNONYMS.flat(), ...SUBJECTS])
  const parts = new Set<string>()
  const addWords = (list: readonly string[], to = terms) => {
    for (const word of list.flatMap(w => [w, ...w.split(/[-_]/)])) if (isTermWord(word)) to.add(word)
  }
  for (const { boldTerms, lessonTitle } of passages) {
    addWords(words(lessonTitle))
    for (const bold of boldTerms) {
      const named = words(bold)
      if (named.length > 1 && named.length <= LONGEST_TERM && !named.every(w => STOPWORDS.has(w))) terms.add(named.join(' '))
      // A Vietnamese phrase counts as a whole; its single words are everyday ones.
      if (!hasDiacritics(bold)) addWords(named, named.length > 1 ? parts : terms)
    }
  }
  return { whole: terms, parts }
}

/** 'term': one the books give to what they teach. 'word': a word of one ('world' of 'world model'), or one they only use. */
export type NamedSubject = 'term' | 'word'

export interface TaughtTerms {
  readonly whole: ReadonlySet<string>
  /** The single words of the longer terms. */
  readonly parts: ReadonlySet<string>
}

/**
 * What a question names of what the books teach; null for nothing. Words alone can match by chance: 'trời mưa hay nắng' (rain or
 * shine) shares 'trời' and 'mưa' with the lesson on lidar in the rain, and is not about it.
 * `matched`: the words of the question as the search read them, slips put right.
 */
export function namesTaughtTerm(question: string, matched: readonly string[], { whole, parts }: TaughtTerms): NamedSubject | null {
  const asked = words(question)
  for (let from = 0; from < asked.length; from++) {
    for (let size = 1; size <= LONGEST_TERM && from + size <= asked.length; size++) {
      if (whole.has(asked.slice(from, from + size).join(' '))) return 'term'
    }
  }
  if (matched.some(term => whole.has(term.replaceAll('_', ' ')))) return 'term'
  if (asked.some(word => parts.has(word)) || matched.some(term => parts.has(term))) return 'word'
  // A foreign word in a Vietnamese question may be one as well when the books use it: 'enumerate và zip khác gì nhau'.
  // It may also be chance: 'ai vô địch world cup' (who won it) is not about world models.
  const vietnamese = hasDiacritics(question) || PLAIN_VIETNAMESE.test(foldVietnamese(question))
  return vietnamese && matched.some(term => !term.includes('_') && isTermWord(term)) ? 'word' : null
}
