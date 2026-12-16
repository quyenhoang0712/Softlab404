import { useVision } from '../VisionContext'
import { WorkspaceDialog } from './WorkspaceDialog'

export default function HiddenArchiveModal() {
  const { lang, openWorkspace } = useVision()
  const vi = lang === 'vi'

  return (
    <WorkspaceDialog
      title={vi ? 'Kho Lưu trữ Ẩn' : 'The Hidden Archive'}
      compact
      darkTerminal
    >
      <div className="ws-card" style={{ gap: 12 }}>
        <span className="ws-path">&gt;_ archive unlocked</span>
        <p className="ws-muted" style={{ margin: 0, color: 'var(--accent)' }}>
          {vi
            ? 'Công nghệ không nhất thiết phải lạnh lẽo hay chói gắt. Gỗ óc chó, ánh đèn 2700K, terminal tối giản và thị giác máy tính thời gian thực có thể cùng tồn tại thật tĩnh tại.'
            : 'Technical tools do not need neon glare or cold glass. Warm walnut timber, 2700K desk light, minimal monospace terminals, and real-time computer vision belong in the same quiet room.'}
        </p>
        <p className="ws-muted" style={{ margin: 0, fontSize: 'var(--text-xs)' }}>
          crafted by casablanca.
        </p>
      </div>

      <div className="ws-chip-row">
        <button type="button" className="button" onClick={() => openWorkspace('porsche_gallery')}>
          {vi ? 'Kho ảnh 911' : '911 Print Archive'}
        </button>
        <button type="button" className="button" onClick={() => openWorkspace('jersey_display')}>
          {vi ? 'Kho áo đấu' : 'Kit Archive'}
        </button>
      </div>
    </WorkspaceDialog>
  )
}
