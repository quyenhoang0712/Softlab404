import { useSyncExternalStore } from 'react'
import { Cable, FileDown, FlipHorizontal2, Mail, Network, type LucideIcon } from 'lucide-react'
import { getMacStudio, MAC_PIECES, MAC_PORTS, pushMacPiece, turnMacTo, watchMacStudioState, type MacNote, type MacPiece } from '../macStudio'
import { useVision } from '../VisionContext'

const ICONS: Record<MacPiece, LucideIcon> = { hdmi: Cable, ethernet: Network, usb: Mail, card: FileDown }
const PIECES: readonly MacPiece[] = ['card', ...MAC_PORTS]

function noteText(note: MacNote, vi: boolean): string {
  switch (note.kind) {
    case 'reading': return vi ? 'Đang đọc thẻ…' : 'Reading the card…'
    case 'cv': return vi ? 'CV đang tải về máy bạn.' : 'The CV is on its way to your computer.'
    case 'noCv': return vi ? 'Thẻ còn trống: casablanca. chưa chép CV vào.' : 'The card is empty: casablanca. has not put the CV on it yet.'
    case 'empty': return vi ? `casablanca. chưa gắn link ${MAC_PIECES[note.port].to} vào dây này.` : `casablanca. has not put a ${MAC_PIECES[note.port].to} link on this one yet.`
    case 'opened': return vi ? `Đã cắm: đang mở ${MAC_PIECES[note.port].to}.` : `Plugged in: opening ${MAC_PIECES[note.port].to}.`
  }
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
      : (vi ? 'Đẩy thẻ SD vào khe để tải CV. Mặt sau có mấy sợi dây.' : 'Push the SD card in to download the CV. There are cables at the back.')
  return (
    <div className="object-view-page">
      <p className="popup-muted object-view-status" role="status">{status}</p>
      <div className="popup-row">
        {PIECES.filter(piece => at(MAC_PIECES[piece].side)).map(piece => {
          const Icon = ICONS[piece]
          return (
            <button key={piece} type="button" className="popup-btn mac-piece" aria-pressed={Boolean(plugged[piece])} title={vi ? MAC_PIECES[piece].vi : MAC_PIECES[piece].en} onClick={() => pushMacPiece(piece)}>
              <Icon size={14} strokeWidth={1.75} aria-hidden="true" />{MAC_PIECES[piece].to}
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
