import { useEffect, useMemo, useState, useSyncExternalStore } from 'react'
import type { InteractiveId, Lang } from '../host'
import { createNeutralPose } from '../animation/pose'
import { getPipPresence, pipMayTalk, watchPipPresence } from '../presence'
import { bringPipToCorner } from '../room/corner'
import { CRAFTING_AT_WORK, createCraftingTalk } from '../room/craftingLines'
import { PipCharacterSvg } from '../svg/PipCharacterSvg'
import { pipTone } from './CornerPip'
import './craftingPip.css'

/** One turn of the wrench after another, then a look at the visitor. Degrees of the raised arm. */
const TURNS = [-104, -122, -104, -122, -104, -122, -118, -118, -118, -118]
const TURN_MS = 260
const TALK_AFTER = 500

const talk = createCraftingTalk(CRAFTING_AT_WORK)

/** The page of everything casablanca. is still making: PIP at work on it in a hard hat. */
export function CraftingPip({ object, lang }: { object: InteractiveId; lang: Lang }) {
  const vi = lang === 'vi'
  const presence = useSyncExternalStore(watchPipPresence, getPipPresence)
  const [turn, setTurn] = useState(0)
  const [says, setSays] = useState<string | null>(null)

  // There is one PIP: while it works here it is not out in the room.
  useEffect(() => bringPipToCorner(), [])
  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const id = window.setInterval(() => setTurn(n => n + 1), TURN_MS)
    return () => window.clearInterval(id)
  }, [])
  useEffect(() => {
    const id = window.setTimeout(() => {
      const tone = pipTone()
      setSays(tone && tone !== 'huffy' && tone !== 'hurt' ? talk(lang, object) : null)
    }, TALK_AFTER)
    return () => window.clearTimeout(id)
  }, [object, lang])

  const pose = useMemo(() => {
    const arm = TURNS[turn % TURNS.length]
    const looking = turn % TURNS.length >= 6
    return {
      ...createNeutralPose(),
      rightEarRotate: arm,
      leftEarRotate: 14,
      bodyRotate: looking ? 0 : 1.5,
      leftEyeX: looking ? 0 : 2,
      rightEyeX: looking ? 0 : 2,
      leftEyeY: looking ? 0 : -1.5,
      rightEyeY: looking ? 0 : -1.5,
      ...(turn % 20 === 18 ? { leftEyeScaleY: 0.12, rightEyeScaleY: 0.12 } : {}),
    }
  }, [turn])

  const said = says && pipMayTalk(presence) ? says : null
  return (
    <div className="crafting">
      <p className={`crafting-says${said ? ' is-on' : ''}`} role="status">{said}</p>
      <div className="crafting-site">
        <PipCharacterSvg
          builder
          pose={pose}
          emotion3d="happy"
          timeSec={0}
          theme="night"
          reducedMotion
          size={216}
          label={vi ? 'PIP đội nón bảo hộ vàng, tay cầm cờ lê' : 'PIP in a yellow hard hat, holding a wrench'}
        />
        <i className="crafting-tape" aria-hidden="true" />
      </div>
      <h2>{vi ? 'Đang làm nè!' : 'Still crafting!'}</h2>
      <p className="crafting-word">
        {vi ? 'casablanca. còn đang làm món này. Ghé lại sau nha!' : 'casablanca. is still making this one. Come back soon!'}
      </p>
    </div>
  )
}
