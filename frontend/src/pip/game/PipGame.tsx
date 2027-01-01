import { useVision, PopupDialog } from '../host/room'
import { requestHandsGame, type HandsGame } from '../hands/bridge'
import { RpsGame } from './RpsGame'
import { SaysGame } from './SaysGame'
import './pipGame.css'

const GAMES: readonly { id: HandsGame; vi: string; en: string }[] = [
  { id: 'rps', vi: 'Oẳn tù tì', en: 'Rock-paper-scissors' },
  { id: 'says', vi: 'PIP bảo', en: 'PIP says' },
]

/** The games played with the hands, in a popup of their own: PIP on the left third, the player's camera and buttons on the rest. */
export function PipGame() {
  const { handsGame, setExpanded, lang } = useVision()
  if (!handsGame) return null
  const Game = handsGame === 'rps' ? RpsGame : SaysGame
  return (
    <PopupDialog className="is-game" labelledBy="pip-game-title" onClose={() => setExpanded(false)} outsideCloses={false}>
      <div className="rps-game">
        <Game
          switcher={
            <div className="game-switch" role="group" aria-label={lang === 'vi' ? 'Chọn trò chơi' : 'Choose a game'}>
              {GAMES.map(game => (
                <button key={game.id} type="button" aria-pressed={game.id === handsGame} onClick={() => requestHandsGame(game.id)}>{game[lang]}</button>
              ))}
            </div>
          }
        />
      </div>
    </PopupDialog>
  )
}
