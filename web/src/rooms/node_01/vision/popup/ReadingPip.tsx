import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react'
import type { Lang } from '../../../../i18n'
import { createNeutralPose } from '../../../../pip/animation/pose'
import { toneFor } from '../../../../pip/feelings/voice'
import { createReadAlong, STUCK_AFTER, type ReadingMoment } from '../../../../pip/library/readAlong'
import { getPipMood, watchPipMood } from '../../../../pip/moodBridge'
import { getPipPresence, pipMayTalk, watchPipPresence } from '../../../../pip/presence'
import { isStudying } from '../../../../pip/studySession'
import { PipCharacterSvg } from '../../../../pip/svg/PipCharacterSvg'

const still = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches
/** One look at a line of the page, ms: PIP's eyes go along it in steps, as eyes do, then back for the next. */
const LOOK_MS = 520
const LOOKS = 6
/** How long a remark stays, ms: by its length. */
const shownFor = (text: string) => 2600 + 55 * text.length

/** PIP beside the open book, reading along: its eyes follow the lines, and now and then it says something. */
export function ReadingPip({ lang, moment, page }: {
  lang: Lang
  /** What has just happened in the book; a new object each time. */
  moment: ReadingMoment | null
  /** The page open now. */
  page: number
}) {
  const presence = useSyncExternalStore(watchPipPresence, getPipPresence)
  const [mood, setMood] = useState(getPipMood)
  useEffect(() => watchPipMood(() => setMood(getPipMood())), [])
  const [look, setLook] = useState(0)
  const [remark, setRemark] = useState<string | null>(null)
  const speak = useRef<ReturnType<typeof createReadAlong> | null>(null)
  const reading = presence.visible && !presence.asleep

  useEffect(() => {
    if (!reading || still()) return
    const id = window.setInterval(() => setLook(n => n + 1), LOOK_MS)
    return () => window.clearInterval(id)
  }, [reading])

  const said = useRef<ReadingMoment | null>(null)
  useEffect(() => {
    const say = (next: ReadingMoment) => {
      // Quiet when muted, and while a stretch of work is on: that was promised.
      if (!pipMayTalk(getPipPresence()) || isStudying()) return
      speak.current ??= createReadAlong()
      const { feelings } = getPipMood()
      const line = speak.current(next, lang, feelings ? toneFor(feelings).tone : 'warm')
      if (line) setRemark(line)
    }
    if (moment && said.current !== moment) {
      said.current = moment
      say(moment)
    }
    const id = window.setTimeout(() => say({ kind: 'stuck' }), STUCK_AFTER)
    return () => window.clearTimeout(id)
  }, [moment, page, lang])
  useEffect(() => {
    if (!remark) return
    const id = window.setTimeout(() => setRemark(null), shownFor(remark))
    return () => window.clearTimeout(id)
  }, [remark])

  const pose = useMemo(() => {
    const along = look % LOOKS
    const blink = look % 11 === 10
    return {
      ...createNeutralPose(),
      bodyRotate: 2,
      leftEyeX: -1 + along * 0.7,
      rightEyeX: -1 + along * 0.7,
      leftEyeY: -1.2,
      rightEyeY: -1.2,
      ...(blink ? { leftEyeScaleY: 0.12, rightEyeScaleY: 0.12 } : {}),
    }
  }, [look])

  if (!presence.visible) return null
  return (
    <aside className="reading-pip">
      <PipCharacterSvg
        pose={pose}
        feelings={mood.feelings}
        emotion3d={presence.asleep ? 'sleepy' : mood.emotion3d?.emotion}
        expression={presence.asleep ? 'sleepy' : undefined}
        timeSec={0}
        theme="night"
        reducedMotion
        size={72}
        decorative
      />
      <p className={`reading-pip-says${remark ? ' is-on' : ''}`} role="status">{remark}</p>
    </aside>
  )
}
