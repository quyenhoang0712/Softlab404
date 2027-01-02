import type { IntentCommandLookup } from '../tutor/errorCorrector'
import type { IntentPrediction } from '../tutor/intentClassifier'
import { foldVietnamese } from './textFold'
import type { LibrarySearchResult } from './types'

/** Phrases where a Terminal keyword ('api', 'camera', 'status') is actually part of a book topic. */
const BOOK_DOMAIN_COMPOUND =
  /\b(?:api key|khoa api|rest api|fastapi|goi api|api ai|api mo hinh|http status|status code|ma 200|ma 422|camera.*(?:lidar|xe|cabin|mo phong|fisheye|goc sieu rong|buon ngu|tai xe)|(?:lidar|xe|cabin|mo phong|fisheye).*camera)\b/

/**
 * Words that make a line about this site, its Terminal or the people in it rather than about a lesson.
 * They stop a middling book match from answering "web này để làm gì vậy" with a lesson on calling APIs.
 */
const SITE_TALK =
  /\b(?:web|website|site|softlab|terminal|pip|lenh|command|commands|phong|room|rooms|lab|camera|webcam|ban tay|man hinh|screen|am thanh|sound|giao dien|theme|ngon ngu|not found|cuu|help|cua (?:tui|t|toi|minh|em)|(?:ho|giup|cho) (?:tui|t|toi|minh|em)|tui la|you|your|my|me)\b/

/** True when a line starting with 'python' is a natural-language question rather than a shell invocation ('python app.py'). */
export function isPythonQuestion(rawQuery: string): boolean {
  const folded = foldVietnamese(rawQuery).trim()
  if (!/^python3?\b/.test(folded)) return false
  if (/\?/.test(folded)) return true
  if (/\b(?:la gi|nghia la|dung sao|lam sao|khac gi|khac nhau|so voi|vs|de lam gi|o dau|what is|how to|how does|difference|explain)\b/.test(folded)) {
    return true
  }
  return false
}

/** From here on the model is sure that a question is about nothing PIP knows. */
const SURELY_OFF_TOPIC = 0.75

export const isSurelyOffTopic = (pred: IntentPrediction) =>
  pred.intent === 'unknown_unsupported' && !pred.rejected && pred.confidence >= SURELY_OFF_TOPIC

/**
 * Decides whether a calibrated book hit should answer `query` instead of the Terminal intent model.
 * Keeps Terminal commands, room navigation, small talk, PIP movements, and command typos intact,
 * while letting the books answer off-topic/unsure queries and cases where the intent model was
 * wrongly sure on a book subject (e.g. "set là gì", "with open nghĩa là gì").
 */
export function shouldAnswerFromBooks(
  query: string,
  pred: IntentPrediction,
  lookup: IntentCommandLookup,
  bookResult: LibrarySearchResult | null,
  outsideShell: boolean,
): boolean {
  if (!bookResult?.hit) return false
  if (outsideShell && !isPythonQuestion(query)) return false
  if (lookup.pipGroup) return false
  // Only honor misspelled-command detection when the model actually recognized a typo (not accidental
  // word proximity like "ground" -> "sound" or "inter" -> "enter" inside a book question).
  if (lookup.misspelled && (pred.intent === 'typo_correction' || !/\s/.test(query.trim()))) return false
  if (pred.intent === 'small_talk' && !pred.rejected) {
    // Small talk stays small talk unless the model is uncertain while the books match very strongly.
    if (pred.confidence >= 0.6 || bookResult.confidence < 0.78) return false
  }

  // Surely about something else, and only a stray foreign word in common with the books: 'ai vo dich world cup'.
  if (isSurelyOffTopic(pred) && bookResult.named === 'word') return false

  // Model rejected or marked out-of-domain: books are the primary knowledge source.
  if (pred.intent === 'unknown_unsupported' || pred.rejected) return true

  const folded = foldVietnamese(query)
  const bookCompound = BOOK_DOMAIN_COMPOUND.test(folded)

  // Explicit Terminal command mentioned (e.g. 'clear là gì', 'how do i enter room 01'): keep Terminal
  // unless it is a clear book-domain compound (e.g. 'api key', 'camera với lidar') with strong book match.
  if (lookup.mentioned) {
    return bookCompound && bookResult.confidence >= 0.72
  }

  // Intent model guessed command_explanation/command_syntax purely from framing ("là gì", "nghĩa là gì")
  // without any Terminal command named ("set là gì", "with open nghĩa là gì", "dict là gì").
  if ((pred.intent === 'command_explanation' || pred.intent === 'command_syntax') && !pred.command) {
    return true
  }

  // Intent model guessed another intent without a named Terminal command (e.g. "what is overfitting" -> feature_discovery).
  if (pred.confidence < 0.6 && bookResult.confidence >= 0.68 && !SITE_TALK.test(folded)) return true
  if (bookResult.confidence >= 0.76 && bookResult.confidence > pred.confidence + 0.12) return true

  // No command was named and nothing in the line is about the site, so the intent model is only guessing from the
  // shape of the sentence ("vòng lặp while hoạt động ra sao" -> error_recognition). A match the books stand by wins.
  const asksWhatItIs = bookResult.queryKind === 'definition' || bookResult.queryKind === 'comparison'
  return !SITE_TALK.test(folded) && bookResult.confidence >= (asksWhatItIs ? 0.5 : 0.58)
}
