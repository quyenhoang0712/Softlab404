import { useEffect, useMemo, useState, useSyncExternalStore } from 'react'
import type { Lang, InteractiveId } from '../host'
import { isRoomAsleep, watchMacStudio } from '../host/macStudio'
import { createNeutralPose } from '../animation/pose'
import { bringPipToCorner } from '../room/corner'
import { toneFor, type VoiceTone } from '../feelings/voice'
import { getPipMood, watchPipMood } from '../moodBridge'
import { createMacStudioLines } from '../room/macStudioLines'
import { createPopupRemarks } from '../room/popupRemarks'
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
export function CornerPip({ remark, reading = false, above = false }: {
  remark: { text: string } | null
  /** Its eyes follow the lines of a page. */
  reading?: boolean
  /** Its words go over its head: there is something beside it. */
  above?: boolean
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
  return (
    <aside className={`corner-pip${above ? ' is-above' : ''}`}>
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
      <p className={`corner-pip-says${says ? ' is-on' : ''}`} role="status">{says}</p>
    </aside>
  )
}

const remarkOn = createPopupRemarks()
const macStudioRemark = createMacStudioLines()

/** PIP in the corner of an object's popup, with a word about it. */
export function PopupPip({ object, lang, above }: { object: InteractiveId; lang: Lang; above?: boolean }) {
  const [remark, setRemark] = useState<{ text: string } | null>(null)
  useEffect(() => {
    let settled = false
    const id = window.setTimeout(() => {
      if (settled) return
      const tone = pipTone()
      const text = tone && remarkOn(object, lang, tone)
      setRemark(text ? { text } : null)
    }, REMARK_AFTER)
    if (object !== 'compute_node') return () => window.clearTimeout(id)
    const unwatch = watchMacStudio(event => {
      settled = true
      window.clearTimeout(id)
      if (event.kind === 'back') {
        setRemark(null)
        return
      }
      const text = macStudioRemark(event, lang, pipTone())
      if (text) setRemark({ text })
    })
    return () => {
      window.clearTimeout(id)
      unwatch()
    }
  }, [object, lang])
  return <CornerPip remark={remark} above={above} />
}
