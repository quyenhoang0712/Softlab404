import type { Lang } from '../host'
import type { Feelings } from '../feelings/feelingsModel'
import { isPositiveTone, toneFor } from '../feelings/voice'
import { pickReply } from '../tutor/replies'
import type { TutorResponse } from '../tutor/tutorEngine'
import { TUTOR_STATE_TO_ANIMATION } from '../tutor/tutorAnimations'
import { getBookMeta } from './bookCatalog'
import type { LibrarySearchHit, LibrarySearchResult } from './types'

/** Picks a feeling-matched opening line from REPLIES, never repeating the previous line. */
function pickBookOpening(lang: Lang, feelings?: Feelings): string {
  if (feelings) {
    const { tone } = toneFor(feelings)
    if (!isPositiveTone(tone)) {
      const toned = pickReply(`book:found:${tone}`, 'book:found')
      if (toned) return toned[lang]
    }
  }
  return pickReply('book:found')![lang]
}

function formatBookSource(hit: LibrarySearchHit, lang: Lang): string {
  const book = getBookMeta(hit.passage.bookId)
  const unit = book.unit[lang]
  const title = hit.passage.lessonTitle
  return title ? `${book.name} · ${unit} ${hit.passage.day} · ${title}` : `${book.name} · ${unit} ${hit.passage.day}`
}

function formatReadCommand(hit: LibrarySearchHit): string {
  return `pip read ${hit.passage.bookId} ${hit.passage.day}`
}

/**
 * Formats a calibrated book hit into PIP's Terminal lines and short speech bubble.
 * Never invents anything outside the verbatim excerpt from the lesson.
 */
export function formatBookAnswer(
  result: LibrarySearchResult,
  lang: Lang,
  feelings?: Feelings,
): TutorResponse | null {
  const hit = result.hit
  if (!hit) return null

  const vi = lang === 'vi'
  const opening = pickBookOpening(lang, feelings)
  const source = formatBookSource(hit, lang)
  const openCmd = formatReadCommand(hit)
  const book = getBookMeta(hit.passage.bookId)

  const lines: TutorResponse['lines'] = [
    { text: opening, tone: 'sand' },
    { text: `  ${hit.excerpt}` },
    { text: `  ${source}`, tone: 'sage' },
    { text: vi ? `  mở sách: ${openCmd}` : `  open book: ${openCmd}`, tone: 'muted' },
  ]

  if (result.secondary) {
    const secSource = formatBookSource(result.secondary, lang)
    const secCmd = formatReadCommand(result.secondary)
    lines.push({
      text: vi ? `  liên quan: ${secSource} (${secCmd})` : `  also see: ${secSource} (${secCmd})`,
      tone: 'muted',
    })
  }

  const spoken = vi
    ? `${book.name} · ${book.unit.vi} ${hit.passage.day} có nè! Gõ '${openCmd}' để mở sách nha.`
    : `${book.name} · ${book.unit.en} ${hit.passage.day} covers this (in Vietnamese). Try '${openCmd}'.`

  return {
    lines,
    spoken,
    suggestedCommand: openCmd,
    passage: hit.passage.id,
    tutorState: 'explaining',
    animation: TUTOR_STATE_TO_ANIMATION.explaining,
  }
}
