import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import type { Pip3DEmotionId } from '..'
import type { Lang } from '../host'
import { dayName, dayOf, loadNotes } from '../host/notes'
import { BOOK_IDS, getBookMeta } from '../library/bookCatalog'
import { getReadingProgress } from '../library/readingProgress'
import type { BookId } from '../library/types'
import { loadQuizBank } from '../quiz/bankLoader'
import { canOpenNotebook, type QuizScope, requestNotebook } from '../quiz/bridge'
import {
  buildQuizSession,
  loadQuizState,
  nextDueSummary,
  pruneDeletedNoteRecords,
  recordQuizAnswer,
  saveQuizState,
  type QuizCard,
  type QuizStoreState,
} from '../quiz/quizDeck'
import { createQuizTalk, formatNextDue, type QuizTalkLine } from '../quiz/quizLines'
import type { QuizBank } from '../quiz/types'
import type { PipAnimationId } from '../types'
import { PIP_MOOD_TAG } from '../ui/pipMoodTag'

interface PipQuizProps {
  lang: Lang
  battery?: ReactNode
  onReact: (face: Pip3DEmotionId, animation: PipAnimationId) => void
  onOpenLesson: (book: BookId, lesson: number) => void
  onLeave: () => void
  /** Some lessons only, or what is due (null). */
  scope: QuizScope | null
}

type CardStep = 'ask' | 'reveal' | 'answered'

type QuizView =
  | { kind: 'loading' }
  | { kind: 'error' }
  | { kind: 'empty'; line: QuizTalkLine }
  | { kind: 'none_due'; line: QuizTalkLine; nextDueDay: string | null }
  | {
      kind: 'question'
      cards: readonly QuizCard[]
      index: number
      correct: number
      step: CardStep
      picked: number | null
      right: boolean | null
      line: QuizTalkLine | null
    }
  | {
      kind: 'done'
      correct: number
      total: number
      line: QuizTalkLine
      remainingDue: number
      nextDueDay: string | null
      totalEligible: number
    }

/**
 * "Ôn bài với PIP" / "Review with PIP" panel rendered in place of PIP's speech bubble
 * so PIP stays visible below and reacts to each answer.
 */
export function PipQuiz({ lang, battery, onReact, onOpenLesson, onLeave, scope }: PipQuizProps) {
  const vi = lang === 'vi'
  const talkRef = useRef(createQuizTalk())
  const bankRef = useRef<QuizBank | null>(null)
  const storeRef = useRef<QuizStoreState>(loadQuizState())
  const headingRef = useRef<HTMLHeadingElement>(null)
  const onReactRef = useRef(onReact)
  onReactRef.current = onReact
  // A change of language does not deal the cards again.
  const langRef = useRef(lang)
  langRef.current = lang

  const [view, setView] = useState<QuizView>({ kind: 'loading' })
  const [face, setFace] = useState<Pip3DEmotionId>('happy')
  const [writeDownLine] = useState(() => talkRef.current('writeDown', lang))

  const triggerReaction = useCallback((nextFace: Pip3DEmotionId, animation: PipAnimationId) => {
    setFace(nextFace)
    onReactRef.current(nextFace, animation)
  }, [])

  // About the lessons asked for at first; more of it after that is the usual review.
  const scopeRef = useRef(scope)

  const startWithBank = useCallback((bank: QuizBank, allowUpcoming: boolean) => {
    const about = scopeRef.current
    const today = dayOf(new Date())
    const notes = loadNotes()
    const progress = getReadingProgress()
    const cleaned = pruneDeletedNoteRecords(loadQuizState(), notes)
    if (cleaned !== storeRef.current) saveQuizState(cleaned)
    storeRef.current = cleaned

    const plan = buildQuizSession({
      progress,
      bank,
      notes,
      state: cleaned,
      today,
      allowUpcoming: allowUpcoming || about !== null,
      only: about?.lessons,
      limit: about?.count,
    })

    if (plan.status === 'empty') {
      const line = talkRef.current('nothingYet', langRef.current)
      triggerReaction(line.face, line.animation)
      setView({ kind: 'empty', line })
      return
    }
    if (plan.status === 'none_due') {
      const line = talkRef.current('nothingDue', langRef.current)
      triggerReaction(line.face, line.animation)
      setView({ kind: 'none_due', line, nextDueDay: plan.nextDueDay })
      return
    }
    setFace('happy')
    setView({
      kind: 'question',
      cards: plan.cards,
      index: 0,
      correct: 0,
      step: 'ask',
      picked: null,
      right: null,
      line: null,
    })
  }, [triggerReaction])

  useEffect(() => {
    let cancelled = false
    loadQuizBank()
      .then(bank => {
        if (cancelled) return
        bankRef.current = bank
        startWithBank(bank, false)
      })
      .catch(() => {
        if (!cancelled) setView({ kind: 'error' })
      })
    return () => { cancelled = true }
  }, [startWithBank])

  // Move keyboard focus to the question or state heading on every screen or card transition.
  const focusKey = view.kind === 'question' ? `q:${view.index}` : view.kind
  useEffect(() => {
    if (view.kind === 'loading') return
    headingRef.current?.focus()
  }, [focusKey, view.kind])

  const recordResult = useCallback((card: QuizCard, isRight: boolean, picked: number | null) => {
    const today = dayOf(new Date())
    const notes = loadNotes()
    const updated = recordQuizAnswer(pruneDeletedNoteRecords(storeRef.current, notes), card.id, isRight, today)
    storeRef.current = updated
    saveQuizState(updated)
    const line = talkRef.current(isRight ? 'right' : 'wrong', lang)
    triggerReaction(line.face, line.animation)
    setView(prev => {
      if (prev.kind !== 'question') return prev
      return {
        ...prev,
        correct: prev.correct + (isRight ? 1 : 0),
        step: 'answered',
        picked,
        right: isRight,
        line,
      }
    })
  }, [lang, triggerReaction])

  const pickChoice = useCallback((choiceIndex: number) => {
    if (view.kind !== 'question' || view.step !== 'ask') return
    const card = view.cards[view.index]
    if (!card || card.kind !== 'mcq') return
    recordResult(card, choiceIndex === card.answer, choiceIndex)
  }, [recordResult, view])

  const revealNote = useCallback(() => {
    setView(prev => (prev.kind === 'question' && prev.step === 'ask' ? { ...prev, step: 'reveal' } : prev))
  }, [])

  const gradeNote = useCallback((knew: boolean) => {
    if (view.kind !== 'question' || view.step !== 'reveal') return
    const card = view.cards[view.index]
    if (!card || card.kind !== 'note') return
    recordResult(card, knew, knew ? 1 : 0)
  }, [recordResult, view])

  const advance = useCallback(() => {
    if (view.kind !== 'question') return
    const nextIndex = view.index + 1
    if (nextIndex < view.cards.length) {
      setFace('happy')
      setView({
        ...view,
        index: nextIndex,
        step: 'ask',
        picked: null,
        right: null,
        line: null,
      })
      return
    }
    const today = dayOf(new Date())
    const bank = bankRef.current
    const summary = bank
      ? nextDueSummary(getReadingProgress(), bank, loadNotes(), storeRef.current, today)
      : { remainingDue: 0, nextDueDay: null, totalEligible: 0 }
    const allRight = view.cards.length > 0 && view.correct === view.cards.length
    const line = talkRef.current(allRight ? 'allRight' : 'end', lang)
    triggerReaction(line.face, line.animation)
    setView({
      kind: 'done',
      correct: view.correct,
      total: view.cards.length,
      line,
      ...summary,
    })
  }, [lang, triggerReaction, view])

  // Keys 1, 2, 3 answer multiple-choice questions unless the visitor is typing in an input.
  useEffect(() => {
    if (view.kind !== 'question' || view.step !== 'ask') return
    const card = view.cards[view.index]
    if (!card || card.kind !== 'mcq') return
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.ctrlKey || event.metaKey || event.altKey || event.isComposing) return
      const tag = (event.target as HTMLElement | null)?.tagName
      if (tag === 'TEXTAREA' || tag === 'INPUT') return
      if (event.key === '1' || event.key === '2' || event.key === '3') {
        event.preventDefault()
        pickChoice(Number(event.key) - 1)
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [pickChoice, view])

  if (view.kind === 'loading') {
    return (
      <div className="pip-3d-bubble is-standing is-thinking" role="status" aria-label={vi ? 'PIP đang chuẩn bị câu hỏi' : 'PIP is preparing questions'}>
        <i /><i /><i />
      </div>
    )
  }

  const today = dayOf(new Date())
  const shell = (meta: string, body: ReactNode) => (
    <div className={`pip-3d-bubble is-standing is-${face} pip-quiz`} role="region" aria-label={vi ? 'Ôn bài với PIP' : 'Review with PIP'}>
      <div className="pip-quiz-head">
        <span className="pip-3d-bubble-tag">{PIP_MOOD_TAG[face][lang]}</span>
        {battery}
        <span className="pip-quiz-meta popup-muted">{meta}</span>
        <button type="button" className="pip-3d-bubble-action is-quiet pip-quiz-leave" onClick={onLeave}>
          {vi ? 'Thoát' : 'Leave'}
        </button>
      </div>
      <div className="pip-quiz-body">{body}</div>
    </div>
  )

  if (view.kind === 'error') {
    return shell(vi ? 'Ôn bài' : 'Review', (
      <>
        <h2 ref={headingRef} tabIndex={-1} className="pip-quiz-question">
          {vi ? 'Chưa tải được bộ câu hỏi.' : 'Could not load the quiz bank.'}
        </h2>
        <div className="popup-row pip-quiz-actions">
          <button
            type="button"
            className="popup-btn is-primary"
            onClick={() => {
              setView({ kind: 'loading' })
              loadQuizBank()
                .then(bank => {
                  bankRef.current = bank
                  startWithBank(bank, false)
                })
                .catch(() => setView({ kind: 'error' }))
            }}
          >
            {vi ? 'Thử lại' : 'Try again'}
          </button>
        </div>
      </>
    ))
  }

  if (view.kind === 'empty') {
    return shell(vi ? 'Ôn bài' : 'Review', (
      <>
        <h2 ref={headingRef} tabIndex={-1} className="pip-quiz-question">
          {vi ? 'Chưa có bài đọc hay ghi chú nào' : 'Nothing read or noted yet'}
        </h2>
        <p className="pip-quiz-line">{view.line.text}</p>
        <div className="popup-row pip-quiz-actions">
          {BOOK_IDS.map((bookId, i) => (
            <button
              key={bookId}
              type="button"
              className={`popup-btn${i === 0 ? ' is-primary' : ''}`}
              onClick={() => onOpenLesson(bookId, 1)}
            >
              {getBookMeta(bookId).name}
            </button>
          ))}
        </div>
      </>
    ))
  }

  if (view.kind === 'none_due') {
    return shell(vi ? 'Ôn bài' : 'Review', (
      <>
        <h2 ref={headingRef} tabIndex={-1} className="pip-quiz-question">
          {vi ? 'Hôm nay chưa có câu tới hạn' : 'Nothing due today'}
        </h2>
        <p className="pip-quiz-line">{view.line.text}</p>
        <p className="popup-muted pip-quiz-due">{formatNextDue(today, view.nextDueDay, 0, lang)}</p>
        <div className="popup-row pip-quiz-actions">
          <button
            type="button"
            className="popup-btn is-primary"
            onClick={() => { if (bankRef.current) startWithBank(bankRef.current, true) }}
          >
            {vi ? 'Ôn 5 câu luôn' : 'Review 5 anyway'}
          </button>
        </div>
      </>
    ))
  }

  if (view.kind === 'done') {
    const more = (allowUpcoming: boolean) => {
      scopeRef.current = null
      startWithBank(bankRef.current!, allowUpcoming)
    }
    const writeDown = scopeRef.current?.studied && canOpenNotebook()
    return shell(vi ? 'Hoàn thành' : 'Done', (
      <>
        <h2 ref={headingRef} tabIndex={-1} className="pip-quiz-question">
          {vi ? `Đúng ${view.correct}/${view.total} câu` : `${view.correct}/${view.total} right`}
        </h2>
        <p className="pip-quiz-line">{view.line.text}</p>
        {writeDown
          ? <p className="pip-quiz-line">{writeDownLine.text}</p>
          : <p className="popup-muted pip-quiz-due">{formatNextDue(today, view.nextDueDay, view.remainingDue, lang)}</p>}
        <div className="popup-row pip-quiz-actions">
          {writeDown && (
            <button type="button" className="popup-btn is-primary" onClick={requestNotebook}>
              {vi ? 'Mở sổ học tập' : 'Open the notebook'}
            </button>
          )}
          {!writeDown && view.remainingDue > 0 && bankRef.current && (
            <button type="button" className="popup-btn is-primary" onClick={() => more(false)}>
              {vi ? 'Ôn tiếp' : 'Review more'}
            </button>
          )}
          {!writeDown && view.remainingDue === 0 && view.totalEligible > 0 && bankRef.current && (
            <button type="button" className="popup-btn" onClick={() => more(true)}>
              {vi ? 'Ôn thêm 5 câu' : 'Review 5 anyway'}
            </button>
          )}
          <button type="button" className="popup-btn" onClick={onLeave}>
            {vi ? 'Xong' : 'Done'}
          </button>
        </div>
      </>
    ))
  }

  const card = view.cards[view.index]
  const progressLabel = `${view.index + 1}/${view.cards.length}`
  const isLast = view.index + 1 >= view.cards.length

  if (card.kind === 'note') {
    const label = dayName(card.day, lang)
    return shell(`${vi ? 'Sổ học' : 'Note'} · ${progressLabel}`, (
      <>
        <h2 ref={headingRef} tabIndex={-1} className="pip-quiz-question">
          {vi ? `Ghi chú ${label}: “${card.lead}”` : `Note from ${label}: “${card.lead}”`}
        </h2>
        <div className="pip-quiz-live" aria-live="polite" aria-atomic="true">
          {view.step !== 'ask' && <p className="pip-quiz-note-full">{card.full}</p>}
          {view.step === 'answered' && view.line && (
            <p className={`pip-quiz-feedback ${view.right ? 'is-right' : 'is-wrong'}`}>
              <span className="popup-strong">{view.right ? (vi ? 'Đã nhớ.' : 'Knew it.') : (vi ? 'Ôn lại mai.' : 'Back tomorrow.')}</span>{' '}
              {view.line.text}
            </p>
          )}
        </div>
        <div className="popup-row pip-quiz-actions">
          {view.step === 'ask' && (
            <button type="button" className="popup-btn is-primary" onClick={revealNote}>
              {vi ? 'Hiện' : 'Show'}
            </button>
          )}
          {view.step === 'reveal' && (
            <>
              <button type="button" className="popup-btn is-primary" onClick={() => gradeNote(true)}>
                {vi ? 'Nhớ' : 'Knew it'}
              </button>
              <button type="button" className="popup-btn" onClick={() => gradeNote(false)}>
                {vi ? 'Quên' : 'Forgot'}
              </button>
            </>
          )}
          {view.step === 'answered' && (
            <button type="button" className="popup-btn is-primary" onClick={advance}>
              {isLast ? (vi ? 'Xem kết quả' : 'Finish') : (vi ? 'Câu tiếp' : 'Next')}
            </button>
          )}
        </div>
      </>
    ))
  }

  const book = getBookMeta(card.book)
  const sourceLabel = `${book.name} · ${book.unit[lang]} ${card.lesson} · ${progressLabel}`

  return shell(sourceLabel, (
    <>
      <h2 ref={headingRef} tabIndex={-1} className="pip-quiz-question">
        {card.question[lang]}
      </h2>
      <div className="pip-quiz-choices" role="group" aria-label={vi ? 'Các lựa chọn' : 'Answer choices'}>
        {card.choices.map((choice, i) => {
          const answered = view.step === 'answered'
          const isRightChoice = answered && i === card.answer
          const isWrongPick = answered && view.picked === i && i !== card.answer
          return (
            <button
              key={i}
              type="button"
              className={`popup-btn pip-quiz-choice${isRightChoice ? ' is-right' : ''}${isWrongPick ? ' is-wrong' : ''}`}
              disabled={answered}
              onClick={() => pickChoice(i)}
            >
              <kbd className="pip-quiz-key">{i + 1}</kbd>
              <span>{choice[lang]}</span>
            </button>
          )
        })}
      </div>
      <div className="pip-quiz-live" aria-live="polite" aria-atomic="true">
        {view.step === 'answered' && view.line && (
          <>
            <p className={`pip-quiz-feedback ${view.right ? 'is-right' : 'is-wrong'}`}>
              <span className="popup-strong">{view.right ? (vi ? 'Đúng rồi!' : 'Right!') : (vi ? 'Chưa đúng.' : 'Not quite.')}</span>{' '}
              {view.line.text}
            </p>
            <p className="pip-quiz-why">{card.why[lang]}</p>
          </>
        )}
      </div>
      <div className="popup-row is-spread pip-quiz-actions">
        {view.step === 'answered' ? (
          <>
            <button
              type="button"
              className="popup-btn"
              onClick={() => onOpenLesson(card.book, card.lesson)}
            >
              {vi ? 'Mở bài học' : 'Open lesson'}
            </button>
            <button type="button" className="popup-btn is-primary" onClick={advance}>
              {isLast ? (vi ? 'Xem kết quả' : 'Finish') : (vi ? 'Câu tiếp' : 'Next')}
            </button>
          </>
        ) : (
          <span className="popup-muted pip-quiz-hint">
            {vi ? 'Bấm phím 1, 2 hoặc 3 để chọn' : 'Press 1, 2, or 3 to choose'}
          </span>
        )}
      </div>
    </>
  ))
}
