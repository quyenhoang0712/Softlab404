import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react'
import type { Lang, InteractiveId } from '../host'
import { isRoomAsleep, watchMacStudio } from '../host/macStudio'
import { watchPopups } from '../host/popups'
import { createNeutralPose } from '../animation/pose'
import { bringPipToCorner } from '../room/corner'
import { toneFor, type VoiceTone } from '../feelings/voice'
import { getPipMood, watchPipMood } from '../moodBridge'
import { createMacStudioLines } from '../room/macStudioLines'
import { createPopupEventLines } from '../room/popupEventLines'
import { createPopupTalk } from '../room/popupRemarks'
import { getPipPresence, pipMayTalk, watchPipPresence } from '../presence'
import { isStudying } from '../room/studySession'
import { PipCharacterSvg } from '../svg/PipCharacterSvg'
import './cornerPip.css'

/** Too narrow a screen has no corner to spare: see cornerPip.css. */
const roomForPip = () => window.matchMedia('(min-width: 761px)').matches
const still = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches
/** One look, ms: PIP's eyes move in steps, as eyes do. */
const LOOK_MS = 520
/** Along a line of the page, then back for the next. */
const LINE = [-1, -0.3, 0.4, 1.1, 1.8, 2.5]
/** At what is open, up and to the right of PIP; now and then at the visitor. */
const WATCH = [1.8, 1.8, 1.8, 2.3, 2.3, 1.8, 1.8, 0, 0, 0]
/** How long a remark stays, ms: by its length. */
const shownFor = (text: string) => 2600 + 55 * text.length
/** A moment to look at the thing first. */
const REMARK_AFTER = 900
/** Left alone this long, a visitor may not know what to do next: PIP tells them one more thing, a few times at most. */
const AGAIN_AFTER = 14_000
const BY_ITSELF = 4

const subscribeRoomSleep = (onStoreChange: () => void) =>
  watchMacStudio(event => {
    if (event.kind === 'room') onStoreChange()
  })

/** How PIP sounds now, or null when it is to say nothing: when muted, and while a stretch of work is on, as promised. */
export function pipTone(): VoiceTone['tone'] | null {
  if (!pipMayTalk(getPipPresence()) || isStudying()) return null
  const { feelings } = getPipMood()
  return feelings ? toneFor(feelings).tone : 'warm'
}

/** PIP in the bottom left corner of whatever is open, looking on. A new `remark` object is said even if its words are the same. */
export function CornerPip({ remark, reading = false, above = false, ask }: {
  remark: { text: string } | null
  /** Its eyes follow the lines of a page. */
  reading?: boolean
  /** Its words go over its head: there is something beside it. */
  above?: boolean
  /** PIP can be clicked, for one more thing to know: what it is called, and what comes of it. */
  ask?: { label: string; onAsk: () => void }
}) {
  const presence = useSyncExternalStore(watchPipPresence, getPipPresence)
  const roomAsleep = useSyncExternalStore(subscribeRoomSleep, isRoomAsleep)
  const [mood, setMood] = useState(getPipMood)
  useEffect(() => watchPipMood(() => setMood(getPipMood())), [])
  const [look, setLook] = useState(0)
  const [over, setOver] = useState<{ text: string } | null>(null)
  const sleepy = presence.asleep || roomAsleep
  const awake = presence.visible && !sleepy

  useEffect(() => {
    if (presence.visible && roomForPip()) return bringPipToCorner()
  }, [presence.visible])
  useEffect(() => {
    if (!awake || still()) return
    const id = window.setInterval(() => setLook(n => n + 1), LOOK_MS)
    return () => window.clearInterval(id)
  }, [awake])
  useEffect(() => {
    if (!remark) return
    const id = window.setTimeout(() => setOver(remark), shownFor(remark.text))
    return () => window.clearTimeout(id)
  }, [remark])

  const pose = useMemo(() => {
    const path = reading ? LINE : WATCH
    const x = path[look % path.length]
    const y = reading ? -1.2 : x === 0 ? 0 : -1.6
    return {
      ...createNeutralPose(),
      bodyRotate: 2,
      leftEyeX: x,
      rightEyeX: x,
      leftEyeY: y,
      rightEyeY: y,
      ...(look % 11 === 10 ? { leftEyeScaleY: 0.12, rightEyeScaleY: 0.12 } : {}),
    }
  }, [look, reading])

  if (!presence.visible) return null
  // Muted or put to sleep in the middle of a sentence, it stops there.
  const says = remark && remark !== over && pipMayTalk(presence) ? remark.text : null
  const pip = (
    <PipCharacterSvg
      pose={pose}
      feelings={mood.feelings}
      emotion3d={sleepy ? 'sleepy' : mood.emotion3d?.emotion}
      expression={sleepy ? 'sleepy' : undefined}
      timeSec={0}
      theme="night"
      reducedMotion
      size={72}
      decorative
    />
  )
  return (
    <aside className={`corner-pip${above ? ' is-above' : ''}`}>
      {ask && !sleepy && pipMayTalk(presence) ? (
        // Pressing it leaves the keyboard where it is: in the lesson being typed, say.
        <button type="button" className="corner-pip-ask" aria-label={ask.label} title={ask.label} onMouseDown={event => event.preventDefault()} onClick={ask.onAsk}>{pip}</button>
      ) : pip}
      <p className={`corner-pip-says${says ? ' is-on' : ''}`} role="status">{says}</p>
    </aside>
  )
}

const talk = createPopupTalk()
const popupEventLine = createPopupEventLines()
const macStudioRemark = createMacStudioLines()

/**
 * PIP in the corner of an object's popup, teaching how to use it: a word as it opens, one more whenever the visitor has done
 * nothing for a while or clicks on PIP, and one for what they do.
 */
export function PopupPip({ object, lang, above }: { object: InteractiveId; lang: Lang; above?: boolean }) {
  const [remark, setRemark] = useState<{ text: string } | null>(null)
  const askRef = useRef(() => {})
  useEffect(() => {
    talk.open()
    let left = BY_ITSELF
    let next = 0
    const speak = (text: string | null) => { if (text) setRemark({ text }) }
    const later = (ms: number) => {
      window.clearTimeout(next)
      if (left > 0) next = window.setTimeout(() => {
        left--
        const tone = pipTone()
        speak(tone && talk.next(object, lang, tone))
        later(AGAIN_AFTER)
      }, ms)
    }
    askRef.current = () => {
      const tone = pipTone()
      speak(tone && talk.next(object, lang, tone, true))
      later(AGAIN_AFTER)
    }
    // At work: PIP waits its turn. The first word comes all the same.
    const busy = () => { if (left < BY_ITSELF) later(AGAIN_AFTER) }
    const react = (text: string | null) => {
      if (!text) return
      speak(text)
      later(AGAIN_AFTER)
    }
    later(REMARK_AFTER)
    window.addEventListener('keydown', busy, true)
    window.addEventListener('pointerdown', busy, true)
    const unwatch = [
      watchPopups(event => react(popupEventLine(event, lang, pipTone()))),
      watchMacStudio(event => {
        if (object !== 'compute_node') return
        if (event.kind === 'back') return setRemark(null)
        const text = macStudioRemark(event, lang, pipTone())
        // It has more than one way to say what the Mac Studio is.
        if (event.kind === 'out' && text) talk.skipIntro()
        react(text)
      }),
    ]
    return () => {
      window.clearTimeout(next)
      window.removeEventListener('keydown', busy, true)
      window.removeEventListener('pointerdown', busy, true)
      unwatch.forEach(stop => stop())
    }
  }, [object, lang])
  const onAsk = useCallback(() => askRef.current(), [])
  return <CornerPip remark={remark} above={above} ask={{ label: lang === 'vi' ? 'Hỏi PIP cách dùng' : 'Ask PIP how to use this', onAsk }} />
}
