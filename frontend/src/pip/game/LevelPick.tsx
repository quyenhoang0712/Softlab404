import { useSyncExternalStore } from 'react'
import type { Lang } from '../host'
import { getLevel, LEVEL_NAMES, LEVEL_NOTES, LEVELS, offeredLevel, setLevel, watchLevels, type LeveledGame } from './level'
import './levelPick.css'

/** The three levels of a game and what the chosen one means. While a game is on they can be read, not changed. */
export function LevelPick({ game, lang, playing = false }: { game: LeveledGame; lang: Lang; playing?: boolean }) {
  const vi = lang === 'vi'
  const level = useSyncExternalStore(watchLevels, () => getLevel(game))
  const offered = useSyncExternalStore(watchLevels, () => offeredLevel(game))
  const offer = offered && !playing ? LEVEL_NAMES[offered][lang] : null
  return (
    <div className="level-pick">
      <div className="level-pick-row" role="group" aria-label={vi ? 'Độ khó' : 'Difficulty'}>
        {LEVELS.map(one => (
          <button
            key={one}
            type="button"
            aria-pressed={one === level}
            className={offer && one === offered ? 'is-offered' : undefined}
            disabled={playing}
            onClick={() => setLevel(game, one)}
          >
            {LEVEL_NAMES[one][lang]}
          </button>
        ))}
      </div>
      <p className="level-pick-note">
        {!offer ? LEVEL_NOTES[game][level][lang]
          : offered === 'easy' || level === 'hard' ? (vi ? `Hơi gắt hả? Qua mức ${offer} chơi cho vui nha.` : `Too rough? Try ${offer} for fun.`)
            : (vi ? `Mức này dễ quá rồi. Lên mức ${offer} hông?` : `Too easy for you now. Up to ${offer}?`)}
      </p>
    </div>
  )
}
