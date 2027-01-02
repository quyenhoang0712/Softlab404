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
export function collectTaughtTerms(passages: readonly BookPassage[]): ReadonlySet<string> {
  const terms = new Set<string>([...CONCEPT_SYNONYMS.flat(), ...SUBJECTS])
  const addWords = (list: readonly string[]) => {
    for (const word of list.flatMap(w => [w, ...w.split(/[-_]/)])) if (isTermWord(word)) terms.add(word)
  }
  for (const { boldTerms, lessonTitle } of passages) {
    addWords(words(lessonTitle))
    for (const bold of boldTerms) {
      const parts = words(bold)
      if (parts.length > 1 && parts.length <= LONGEST_TERM && !parts.every(w => STOPWORDS.has(w))) terms.add(parts.join(' '))
      // A Vietnamese phrase counts as a whole; its single words are everyday ones.
      if (!hasDiacritics(bold)) addWords(parts)
    }
  }
  return terms
}

/**
 * Whether a question names something the books teach. Words alone can match by chance: 'trời mưa hay nắng' (rain or
 * shine) shares 'trời' and 'mưa' with the lesson on lidar in the rain, and is not about it.
 * `matched`: the words of the question as the search read them, slips put right.
 */
export function namesTaughtTerm(question: string, matched: readonly string[], terms: ReadonlySet<string>): boolean {
  const asked = words(question)
  for (let from = 0; from < asked.length; from++) {
    for (let size = 1; size <= LONGEST_TERM && from + size <= asked.length; size++) {
      if (terms.has(asked.slice(from, from + size).join(' '))) return true
    }
  }
  if (matched.some(term => terms.has(term.replaceAll('_', ' ')))) return true
  // A foreign word in a Vietnamese question is a term as well when the books use it: 'enumerate và zip khác gì nhau'.
  const vietnamese = hasDiacritics(question) || PLAIN_VIETNAMESE.test(foldVietnamese(question))
  return vietnamese && matched.some(term => !term.includes('_') && isTermWord(term))
}
