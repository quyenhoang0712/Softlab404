import { useEffect, useState } from 'react'
import { brunoJerseyPoster } from '../../../../scene/archive/personalArtwork'
import { useVision } from '../VisionContext'
import { WorkspaceDialog } from './WorkspaceDialog'

export default function JerseyFrameModal() {
  const { lang, openWorkspace } = useVision()
  const vi = lang === 'vi'
  const [dataUrl, setDataUrl] = useState('')

  useEffect(() => {
    const tex = brunoJerseyPoster()
    const canvas = tex.image as HTMLCanvasElement | undefined
    if (canvas && 'toDataURL' in canvas) {
      setDataUrl(canvas.toDataURL('image/png'))
    }
    return () => {
      if (canvas && 'width' in canvas) {
        canvas.width = 0
        canvas.height = 0
      }
      tex.dispose()
    }
  }, [])

  return (
    <WorkspaceDialog
      title={vi ? 'Kho áo đấu · Bruno #8' : 'Kit Archive · Bruno #8'}
      compact
      parentAction={{
        label: vi ? 'Kho ẩn' : 'Archive',
        onClick: () => openWorkspace('hidden_archive'),
      }}
    >
      <div className="ws-card ws-media-stage" style={{ minHeight: 360, padding: 18 }} aria-busy={!dataUrl}>
        {!dataUrl && <div className="ws-media-shimmer" aria-hidden="true" />}
        {dataUrl && (
          <img
            src={dataUrl}
            alt="Manchester United Bruno Fernandes #8 framed kit"
            className="ws-framed-print is-walnut-frame"
          />
        )}
      </div>

      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}>
        <span className="ws-muted" style={{ fontSize: 'var(--text-sm)' }}>
          Manchester United · B. Fernandes #8
        </span>
        <span className="ws-path">WALNUT FRAME</span>
      </div>
    </WorkspaceDialog>
  )
}
