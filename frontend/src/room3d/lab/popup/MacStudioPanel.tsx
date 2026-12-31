import { useSyncExternalStore } from 'react'
import { Cable, FlipHorizontal2, Mail, Network, type LucideIcon } from 'lucide-react'
import { getMacStudio, MAC_PIECES, MAC_PORTS, pushMacPiece, turnMacTo, watchMacStudioState, type MacNote, type MacPort } from '../macStudio'
import { useVision } from '../VisionContext'

const ICONS: Record<MacPort, LucideIcon> = { hdmi: Cable, ethernet: Network, usb: Mail }

function noteText(note: MacNote, vi: boolean): string {
  const { to } = MAC_PIECES[note.port]
  if (note.kind === 'empty') return vi ? `casablanca. chưa gắn link ${to} vào dây này.` : `casablanca. has not put a ${to} link on this one yet.`
  return vi ? `Đã cắm: đang mở ${to}.` : `Plugged in: opening ${to}.`
}

/** What the pointer is on, for the panel's hint. */
export function useMacPointed(vi: boolean): string | null {
  const { pointed } = useSyncExternalStore(watchMacStudioState, getMacStudio)
  if (!pointed) return null
  const piece = MAC_PIECES[pointed]
  return `${vi ? piece.vi : piece.en} → ${piece.to}`
}

/** The Mac Studio's panel: what can be done on the side that is seen, for the keyboard and for who would rather press a button. */
export function MacStudioPanel({ turns }: { turns: boolean }) {
  const vi = useVision().lang === 'vi'
  const { side, plugged, note } = useSyncExternalStore(watchMacStudioState, getMacStudio)
  // Without 3D there is no side to turn to: everything is at hand.
  const at = (which: typeof side) => !turns || side === which
  const status = note
    ? noteText(note, vi)
    : at('back')
      ? (vi ? 'Cắm dây nào thì mở chỗ đó.' : 'Each cable opens where it leads.')
      : (vi ? 'Mấy sợi dây ở mặt sau.' : 'The cables are at the back.')
  return (
    <div className="object-view-page">
      <p className="popup-muted object-view-status" role="status">{status}</p>
      <div className="popup-row">
        {at('back') && MAC_PORTS.map(port => {
          const Icon = ICONS[port]
          return (
            <button key={port} type="button" className="popup-btn mac-piece" aria-pressed={Boolean(plugged[port])} title={vi ? MAC_PIECES[port].vi : MAC_PIECES[port].en} onClick={() => pushMacPiece(port)}>
              <Icon size={14} strokeWidth={1.75} aria-hidden="true" />{MAC_PIECES[port].to}
            </button>
          )
        })}
        {turns && (
          <button type="button" className="object-view-action" onClick={() => turnMacTo(side === 'front' ? 'back' : 'front')}>
            <FlipHorizontal2 size={15} strokeWidth={1.75} aria-hidden="true" />
            {side === 'front' ? (vi ? 'Xoay ra sau' : 'Turn to the back') : (vi ? 'Xoay ra trước' : 'Turn to the front')}
          </button>
        )}
      </div>
    </div>
  )
}
