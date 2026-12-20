import { useEffect, useState } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { porschePoster } from '../../../../scene/archive/personalArtwork'
import { useVision } from '../VisionContext'
import { WorkspaceDialog } from './WorkspaceDialog'

const FRAMES = [
  {
    code: '01 / 02',
    title: { en: 'Porsche 911 — Rear Three-Quarter', vi: 'Porsche 911 — Góc ba phần tư sau' },
    caption: {
      en: 'Stone-silver lacquer under soft warm directional light.',
      vi: 'Tông sơn bạc ấm dưới ánh sáng định hướng dịu.',
    },
  },
  {
    code: '02 / 02',
    title: { en: 'Porsche 911 — Side Profile Study', vi: 'Porsche 911 — Phác thảo hình khối ngang' },
    caption: {
      en: 'Minimalist monochrome roofline study on warm cream stock.',
      vi: 'Nghiên cứu đường mái 911 đơn sắc trên nền giấy kem ấm.',
    },
  },
]

export default function PorscheGalleryModal() {
  const { lang, openWorkspace } = useVision()
  const vi = lang === 'vi'
  const [index, setIndex] = useState(0)
  const [dataUrls, setDataUrls] = useState<string[]>([])

  useEffect(() => {
    const t0 = porschePoster(0)
    const t1 = porschePoster(1)
    const urls = [t0, t1].map(tex => {
      const img = tex.image as HTMLCanvasElement | undefined
      return img && 'toDataURL' in img ? img.toDataURL('image/png') : ''
    })
    setDataUrls(urls)
    return () => {
      ;[t0, t1].forEach(tex => {
        const img = tex.image as HTMLCanvasElement | undefined
        if (img && 'width' in img) {
          img.width = 0
          img.height = 0
        }
        tex.dispose()
      })
    }
  }, [])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'ArrowLeft') setIndex(i => (i + FRAMES.length - 1) % FRAMES.length)
      if (e.key === 'ArrowRight') setIndex(i => (i + 1) % FRAMES.length)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  const frame = FRAMES[index]

  return (
    <WorkspaceDialog
      title={vi ? 'Kho ảnh Porsche 911' : 'Porsche 911 Print Archive'}
      wide
      parentAction={{
        label: vi ? 'Kho ẩn' : 'Archive',
        onClick: () => openWorkspace('hidden_archive'),
      }}
    >
      <div className="ws-card ws-media-stage" style={{ minHeight: 380, padding: 20 }} aria-busy={!dataUrls[index]}>
        {!dataUrls[index] && <div className="ws-media-shimmer" aria-hidden="true" />}
        {dataUrls[index] && (
          <img
            src={dataUrls[index]}
            alt={frame.title[lang]}
            className="ws-framed-print is-light-mat"
          />
        )}
      </div>

      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 12 }}>
        <div>
          <strong style={{ color: 'var(--text-primary)', fontSize: 'var(--text-md)' }}>{frame.title[lang]}</strong>
          <p className="ws-muted" style={{ margin: '2px 0 0' }}>{frame.caption[lang]}</p>
        </div>

        <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
          <button
            type="button"
            className="button"
            onClick={() => setIndex(i => (i + FRAMES.length - 1) % FRAMES.length)}
            aria-label={vi ? 'Ảnh trước' : 'Previous plate'}
          >
            <ChevronLeft size={15} aria-hidden="true" />
            <span>{vi ? 'Trước' : 'Prev'}</span>
          </button>
          <span className="ws-path">{frame.code}</span>
          <button
            type="button"
            className="button"
            onClick={() => setIndex(i => (i + 1) % FRAMES.length)}
            aria-label={vi ? 'Ảnh tiếp' : 'Next plate'}
          >
            <span>{vi ? 'Tiếp' : 'Next'}</span>
            <ChevronRight size={15} aria-hidden="true" />
          </button>
        </div>
      </div>
    </WorkspaceDialog>
  )
}
