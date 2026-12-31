import type { Ref } from 'react'
import { X } from 'lucide-react'
import { useVision } from '../VisionContext'

/** Closes whatever is open. The same place for all of them: at the right, under the bar with "terminal". */
export function PopupClose({ onClose, autoFocus, ref }: { onClose: () => void; autoFocus?: boolean; ref?: Ref<HTMLButtonElement> }) {
  const { lang } = useVision()
  return (
    <button ref={ref} type="button" className="popup-close" onClick={onClose} autoFocus={autoFocus} title="Esc">
      <X size={16} aria-hidden="true" />
      {lang === 'vi' ? 'Đóng' : 'Close'}
    </button>
  )
}
