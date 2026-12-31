import { useSyncExternalStore, type CSSProperties, type KeyboardEvent, type MouseEvent, type PointerEvent } from 'react'
import { Cable, FileDown, FlipHorizontal2, Mail, Network, Plug, Power, type LucideIcon } from 'lucide-react'
import {
  getMacStudio, HOLD_MS, MAC_PIECES, MAC_PORTS, pressMacPower, pushMacPiece, releaseMacPower, turnMacTo, watchMacStudioState,
  type MacNote, type MacPlug,
} from '../macStudio'
import { OWNER_LINKS } from '../../../shared/config/owner'
import { useVision } from '../VisionContext'

const ICONS: Record<MacPlug, LucideIcon> = { hdmi: Cable, ethernet: Network, usb: Mail, cord: Plug, card: FileDown }
const PLUGS: readonly MacPlug[] = ['card', ...MAC_PORTS, 'cord']

function noteText(note: MacNote, vi: boolean): string {
  switch (note.kind) {
    case 'reading': return vi ? 'Đang đọc thẻ…' : 'Reading the card…'
    case 'cv': return vi ? 'CV đang tải về máy bạn.' : 'The CV is on its way to your computer.'
    case 'noCv': return vi ? 'Thẻ còn trống: casablanca. chưa chép CV vào.' : 'The card is empty: casablanca. has not put the CV on it yet.'
    case 'empty': return vi ? `casablanca. chưa gắn link ${MAC_PIECES[note.port].to} vào dây này.` : `casablanca. has not put a ${MAC_PIECES[note.port].to} link on this one yet.`
    case 'screenOn': return vi ? 'Đã bật màn hình computer vision.' : 'The computer-vision screen is on.'
    case 'screenOff': return vi ? 'Đã tắt màn hình computer vision.' : 'The computer-vision screen is off.'
    case 'power': return vi ? 'Có điện rồi. Nút nguồn: bấm bật màn hình, giữ 2 giây phòng ngủ.' : 'It has power. The button: press for the screen, hold 2 s for sleep.'
    case 'cut': return vi ? 'Đã rút dây nguồn: máy tắt.' : 'The power cord is out: it is off.'
    case 'noPower': return vi ? 'Chưa cắm nguồn thì sao bật máy? Cắm dây nguồn trước đã.' : 'No power, no go: plug the power cord in first.'
    case 'awake': return vi ? 'Phòng dậy rồi.' : 'The room is awake.'
    // The address is there to read too, for whoever writes from elsewhere.
    case 'opened': if (note.port === 'usb') return vi ? `Đang mở thư gửi tới ${OWNER_LINKS.email}.` : `Opening an email to ${OWNER_LINKS.email}.`
      return vi ? `Đã cắm: đang mở ${MAC_PIECES[note.port].to}.` : `Plugged in: opening ${MAC_PIECES[note.port].to}.`
  }
}

/** What the pointer is on, for the panel's hint. */
export function useMacPointed(vi: boolean): string | null {
  const { pointed } = useSyncExternalStore(watchMacStudioState, getMacStudio)
  if (!pointed) return null
  const piece = MAC_PIECES[pointed]
  const name = vi ? piece.vi : piece.en
  return piece.to ? `${name} → ${piece.to}` : name
}

const isPress = (event: KeyboardEvent) => event.key === 'Enter' || event.key === ' '

/** The power button can be held here too, by the pointer or a key. */
const powerKeys = {
  onPointerDown: (event: PointerEvent<HTMLButtonElement>) => {
    if (event.button !== 0) return
    event.currentTarget.setPointerCapture(event.pointerId)
    pressMacPower()
  },
  onPointerUp: () => releaseMacPower(),
  onPointerCancel: () => releaseMacPower(true),
  onBlur: () => releaseMacPower(true),
  onKeyDown: (event: KeyboardEvent) => {
    if (!isPress(event)) return
    // No click of its own on top of this.
    event.preventDefault()
    if (!event.repeat) pressMacPower()
  },
  onKeyUp: (event: KeyboardEvent) => {
    if (!isPress(event)) return
    event.preventDefault()
    releaseMacPower()
  },
  // A click that neither pointer nor key made: a screen reader's.
  onClick: (event: MouseEvent) => {
    if (event.detail !== 0) return
    pressMacPower()
    releaseMacPower()
  },
}

/** The Mac Studio's panel: what can be done on the side that is seen, for the keyboard and for who would rather press a button. */
export function MacStudioPanel({ turns }: { turns: boolean }) {
  const { lang, asleep, screenOn, focusMonitor } = useVision()
  const vi = lang === 'vi'
  const { side, plugged, pressing, note } = useSyncExternalStore(watchMacStudioState, getMacStudio)
  // Without 3D there is no side to turn to: everything is at hand.
  const at = (which: typeof side) => !turns || side === which
  const status = asleep
    ? plugged.cord
      ? (vi ? 'Phòng đang ngủ. Bấm nút nguồn để gọi dậy.' : 'The room is asleep. Press the power button to wake it.')
      : (vi ? 'Phòng đang ngủ. Cắm lại dây nguồn rồi bấm nút để gọi dậy.' : 'The room is asleep. Plug the power cord in, then press the button.')
    : note
      ? noteText(note, vi)
      : at('back')
        ? screenOn
          ? (vi ? 'Màn hình đang bật. Giữ nút nguồn 2 giây thì phòng ngủ.' : 'The screen is on. Hold power 2 seconds: the room sleeps.')
          : plugged.cord
            ? (vi ? 'Cắm dây để mở link. Nút nguồn: bấm bật màn hình, giữ 2 giây phòng ngủ.' : 'Cables open links. Power: press for the screen, hold 2 s for sleep.')
            : (vi ? 'Cắm dây để mở link. Muốn bật máy thì cắm dây nguồn.' : 'Cables open links. To switch it on, plug in the power cord.')
        : (vi ? 'Đẩy thẻ SD vào khe để tải CV. Mặt sau có mấy sợi dây.' : 'Push the SD card in to download the CV. There are cables at the back.')
  return (
    <div className="object-view-page">
      <div className="mac-status">
        <p className="popup-muted object-view-status" role="status">{status}</p>
        {turns && screenOn && !asleep && at('back') && (
          <button type="button" className="popup-link" onClick={focusMonitor}>{vi ? 'Xem màn hình' : 'See the screen'}</button>
        )}
      </div>
      <div className="popup-row">
        {PLUGS.filter(piece => at(MAC_PIECES[piece].side)).map(piece => {
          const Icon = ICONS[piece]
          return (
            <button key={piece} type="button" className="popup-btn mac-piece" aria-pressed={Boolean(plugged[piece])} title={vi ? MAC_PIECES[piece].vi : MAC_PIECES[piece].en} onClick={() => pushMacPiece(piece)}>
              <Icon size={14} strokeWidth={1.75} aria-hidden="true" />{MAC_PIECES[piece].to ?? (vi ? MAC_PIECES[piece].vi : MAC_PIECES[piece].en)}
            </button>
          )
        })}
        {at('back') && (
          <button
            type="button"
            className={`popup-btn mac-piece mac-power${pressing && plugged.cord ? ' is-held' : ''}`}
            style={{ '--hold': `${HOLD_MS}ms` } as CSSProperties}
            aria-pressed={screenOn && !asleep}
            title={vi ? 'Bấm: bật tắt màn hình. Giữ 2 giây: phòng ngủ.' : 'Press: the screen. Hold 2 seconds: the room sleeps.'}
            {...powerKeys}
          >
            <Power size={14} strokeWidth={1.75} aria-hidden="true" />{vi ? 'Bật máy' : 'Power'}
          </button>
        )}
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
