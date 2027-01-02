import { ArrowRight } from 'lucide-react'
import type { Lang } from '../../../shared/i18n'
import { UI_WORDS } from './words'

/*
 * First-time three-picture introduction shown before wiring on a fresh bench:
 * five holes in one column share a metal strip, a wire carries electricity from point to point,
 * and you build with power off before switching on.
 */

export interface FirstTimeIntroProps {
  lang: Lang
  reducedMotion: boolean
  onDone: () => void
}

function MetalStripPicture() {
  return (
    <svg viewBox="0 0 220 116" className="cb-intro-svg" aria-hidden="true">
      <rect x="0" y="0" width="220" height="116" rx="7" fill="#161b18" />
      {/* Cream breadboard cutaway */}
      <rect x="28" y="10" width="164" height="96" rx="6" fill="#ebe4d3" stroke="#bfb49b" strokeWidth="1.6" />
      {/* Center groove between rows e and f */}
      <rect x="34" y="79" width="152" height="10" rx="3" fill="#d5ccb7" />

      {/* Highlighted internal brass strip joining all five holes in the middle column */}
      <rect x="100" y="17" width="20" height="58" rx="5" fill="rgb(219 156 54 / 0.34)" stroke="#d4902c" strokeWidth="1.6" />
      <rect x="107" y="21" width="6" height="50" rx="2" fill="#d49a3a" opacity="0.72" />

      {/* Three columns of five holes above the groove, plus row f below to show the split */}
      {[72, 110, 148].map(cx => {
        const lit = cx === 110
        return (
          <g key={cx}>
            {[24, 35, 46, 57, 68].map(cy => (
              <g key={cy}>
                <rect x={cx - 4.5} y={cy - 4.5} width="9" height="9" rx="1.6" fill={lit ? '#c9943e' : '#c6bca5'} />
                <rect x={cx - 2.8} y={cy - 2.8} width="5.6" height="5.6" rx="0.9" fill="#26231e" />
              </g>
            ))}
            <rect x={cx - 4.5} y="92" width="9" height="9" rx="1.6" fill="#c6bca5" />
            <rect x={cx - 2.8} y="94" width="5.6" height="5.6" rx="0.9" fill="#26231e" />
          </g>
        )
      })}

      {/* Row letters on left margin */}
      {(['a', 'b', 'c', 'd', 'e'] as const).map((letter, i) => (
        <text key={letter} x="46" y={27 + i * 11} textAnchor="middle" className="cb-board-label">{letter}</text>
      ))}
      <text x="46" y="100" textAnchor="middle" className="cb-board-label">f</text>
    </svg>
  )
}

function WireFlowPicture({ reducedMotion }: { reducedMotion: boolean }) {
  return (
    <svg viewBox="0 0 220 116" className="cb-intro-svg" aria-hidden="true">
      <rect x="0" y="0" width="220" height="116" rx="7" fill="#161b18" />

      {/* Left supply binding post (+) */}
      <rect x="14" y="24" width="56" height="68" rx="6" fill="#23272c" stroke="#454a52" strokeWidth="1.4" />
      <text x="24" y="63" className="cb-term-pos">+</text>
      <circle cx="52" cy="58" r="11" fill="#c63b32" stroke="#e57b73" strokeWidth="1.5" />
      <circle cx="52" cy="58" r="6" fill="#c7a24b" />
      <circle cx="52" cy="58" r="3" fill="#161513" />

      {/* Right breadboard edge with red + line */}
      <rect x="128" y="20" width="78" height="76" rx="6" fill="#ebe4d3" stroke="#bfb49b" strokeWidth="1.5" />
      <line x1="138" y1="36" x2="196" y2="36" stroke="#c83f37" strokeWidth="2.4" strokeLinecap="round" />
      <rect x="138" y="45" width="58" height="16" rx="4" fill="rgb(219 156 54 / 0.28)" stroke="#d4902c" strokeWidth="1.3" />
      {[146, 162, 178, 190].map(hx => (
        <g key={hx}>
          <rect x={hx - 4} y="49" width="8" height="8" rx="1.4" fill="#c29246" />
          <rect x={hx - 2.5} y="50.5" width="5" height="5" rx="0.8" fill="#26231e" />
        </g>
      ))}
      <line x1="138" y1="74" x2="196" y2="74" stroke="#3465a4" strokeWidth="2.4" strokeLinecap="round" />

      {/* Red jumper wire with subtle flow dashes */}
      <path d="M 52 58 C 82 22, 114 22, 146 53" fill="none" stroke="rgb(0 0 0 / 0.5)" strokeWidth="6" strokeLinecap="round" />
      <path d="M 52 58 C 82 22, 114 22, 146 53" fill="none" stroke="#d23e34" strokeWidth="3.8" strokeLinecap="round" />
      <path
        d="M 52 58 C 82 22, 114 22, 146 53"
        fill="none"
        stroke="#ffd49c"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeDasharray="5 9"
        className={reducedMotion ? 'cb-guide-dash is-still' : 'cb-guide-dash'}
      />
      <circle cx="52" cy="58" r="3.6" fill="#1f2226" stroke="#d23e34" strokeWidth="1.2" />
      <circle cx="146" cy="53" r="3.6" fill="#1f2226" stroke="#d23e34" strokeWidth="1.2" />
    </svg>
  )
}

function PowerSwitchPicture() {
  return (
    <svg viewBox="0 0 220 116" className="cb-intro-svg" aria-hidden="true">
      <rect x="0" y="0" width="220" height="116" rx="7" fill="#161b18" />

      {/* Left half: Power OFF while wiring */}
      <rect x="12" y="14" width="84" height="88" rx="6" fill="#1e221f" stroke="#3b413d" strokeWidth="1.2" />
      <rect x="24" y="24" width="60" height="24" rx="5" fill="#28231d" stroke="#595248" strokeWidth="1.3" />
      <text x="54" y="39.5" textAnchor="middle" className="cb-engraving">OFF</text>
      <rect x="24" y="58" width="60" height="34" rx="4" fill="#ebe4d3" />
      <path d="M 36 75 C 46 62, 62 62, 72 75" fill="none" stroke="#dfaf2c" strokeWidth="3" strokeLinecap="round" />
      <circle cx="36" cy="75" r="2.6" fill="#26231e" />
      <circle cx="72" cy="75" r="2.6" fill="#26231e" />

      {/* Middle arrow */}
      <line x1="101" y1="58" x2="115" y2="58" stroke="#d6c6a8" strokeWidth="2.2" strokeLinecap="round" />
      <polygon points="120,58 112,53 112,63" fill="#d6c6a8" />

      {/* Right half: Power ON to test and light up */}
      <rect x="124" y="14" width="84" height="88" rx="6" fill="#1c271f" stroke="#4c7a57" strokeWidth="1.2" />
      <rect x="136" y="24" width="60" height="24" rx="5" fill="#203b28" stroke="#6bc981" strokeWidth="1.4" />
      <text x="166" y="39.5" textAnchor="middle" className="cb-badge-ok">ON</text>
      {/* Glowing LED */}
      <circle cx="166" cy="75" r="19" fill="#ff4e33" opacity="0.26" />
      <circle cx="166" cy="75" r="11" fill="#f03e2c" stroke="#ff9985" strokeWidth="1.4" />
      <circle cx="163" cy="72" r="4" fill="#ffccb8" opacity="0.85" />
    </svg>
  )
}

export function FirstTimeIntro({ lang, reducedMotion, onDone }: FirstTimeIntroProps) {
  return (
    <div
      className="cb-overlay"
      role="dialog"
      aria-modal="true"
      aria-labelledby="cb-intro-title"
    >
      <div className="cb-intro-card">
        <header className="cb-intro-head">
          <h3 id="cb-intro-title">{UI_WORDS.introTitle[lang]}</h3>
          <button type="button" className="popup-btn" onClick={onDone}>
            {UI_WORDS.introSkip[lang]}
          </button>
        </header>

        <ol className="cb-intro-grid">
          <li className="cb-intro-step">
            <MetalStripPicture />
            <p>
              <span className="cb-intro-num" aria-hidden="true">1</span>
              <span>{UI_WORDS.introStep1[lang]}</span>
            </p>
          </li>
          <li className="cb-intro-step">
            <WireFlowPicture reducedMotion={reducedMotion} />
            <p>
              <span className="cb-intro-num" aria-hidden="true">2</span>
              <span>{UI_WORDS.introStep2[lang]}</span>
            </p>
          </li>
          <li className="cb-intro-step">
            <PowerSwitchPicture />
            <p>
              <span className="cb-intro-num" aria-hidden="true">3</span>
              <span>{UI_WORDS.introStep3[lang]}</span>
            </p>
          </li>
        </ol>

        <div className="cb-intro-foot">
          <button type="button" className="object-view-action" autoFocus onClick={onDone}>
            <span>{UI_WORDS.introStart[lang]}</span>
            <ArrowRight size={15} strokeWidth={1.9} aria-hidden="true" />
          </button>
        </div>
      </div>
    </div>
  )
}
