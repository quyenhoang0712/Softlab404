import { HotspotIcon } from '../RoomHotspots'
import { INTERACTIVE_REGISTRY, type StationId } from '../interactions'
import { useVision } from '../VisionContext'
import { WorkspaceDialog } from './WorkspaceDialog'

/**
 * A light preview shared by the lab's stations (robot arm, PCB bench, soldering & meter,
 * oscilloscope, whiteboard, pegboard, PIP's dock, the 911): the station's name and a short
 * description in both languages. Each station swaps it for its own hands-on tool later.
 * Esc, the close button or a click outside the card closes it (WorkspaceDialog).
 */
export default function StationPreviewModal({ station }: { station: StationId }) {
  const { lang } = useVision()
  const meta = INTERACTIVE_REGISTRY[station]
  const other = lang === 'vi' ? 'en' : 'vi'
  const vi = lang === 'vi'

  return (
    <WorkspaceDialog slug={`01 / lab · ${station}`} title={meta.name[lang]} subtitle={meta.description[lang]} compact>
      <div className="ws-card station-preview" data-station={station}>
        <div className="station-preview-head">
          <span className="station-preview-icon" aria-hidden="true">
            <HotspotIcon name={meta.icon} size={18} />
          </span>
          <div className="station-preview-names">
            <span className="station-preview-name">{meta.name[lang]}</span>
            <span className="station-preview-alt" lang={other}>{meta.name[other]}</span>
          </div>
        </div>
        <dl className="station-preview-desc">
          <div>
            <dt>{lang.toUpperCase()}</dt>
            <dd lang={lang}>{meta.description[lang]}</dd>
          </div>
          <div>
            <dt>{other.toUpperCase()}</dt>
            <dd lang={other}>{meta.description[other]}</dd>
          </div>
        </dl>
        <p className="station-preview-status" role="note">
          <span className="ws-loading-dot" aria-hidden="true" />
          {vi ? 'Trạm đang được lắp ráp — công cụ thực nghiệm sẽ có ở bước sau.' : 'Station being assembled — its hands-on tool arrives in a later step.'}
        </p>
      </div>
    </WorkspaceDialog>
  )
}
