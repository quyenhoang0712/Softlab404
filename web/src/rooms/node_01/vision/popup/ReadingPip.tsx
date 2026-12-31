import { useEffect, useRef, useState } from 'react'
import type { Lang } from '../../../../i18n'
import { createReadAlong, STUCK_AFTER, type ReadingMoment } from '../../../../pip/library/readAlong'
import { CornerPip, pipTone } from './CornerPip'

/** PIP beside the open book, reading along: its eyes follow the lines, and now and then it says something. */
export function ReadingPip({ lang, moment, page }: {
  lang: Lang
  /** What has just happened in the book; a new object each time. */
  moment: ReadingMoment | null
  /** The page open now. */
  page: number
}) {
  const [remark, setRemark] = useState<{ text: string } | null>(null)
  const speak = useRef<ReturnType<typeof createReadAlong> | null>(null)
  const said = useRef<ReadingMoment | null>(null)
  useEffect(() => {
    const say = (next: ReadingMoment) => {
      const tone = pipTone()
      if (!tone) return
      speak.current ??= createReadAlong()
      const text = speak.current(next, lang, tone)
      if (text) setRemark({ text })
    }
    if (moment && said.current !== moment) {
      said.current = moment
      say(moment)
    }
    const id = window.setTimeout(() => say({ kind: 'stuck' }), STUCK_AFTER)
    return () => window.clearTimeout(id)
  }, [moment, page, lang])
  return <CornerPip remark={remark} reading />
}
