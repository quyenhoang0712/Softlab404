import autoReleases from 'virtual:deployment-log'
import { mergeReleases, type ReleaseChangeCategory } from '../../../../config/releases'
import { MODEL_CREDITS } from '../../../../scene/modelCredits'
import { useVision } from '../VisionContext'
import { WorkspaceDialog } from './WorkspaceDialog'

const CATEGORY_LABEL: Record<ReleaseChangeCategory, { en: string; vi: string; tone: string }> = {
  Added: { en: 'Added', vi: 'Thêm mới', tone: 'added' },
  Improved: { en: 'Improved', vi: 'Cải thiện', tone: 'improved' },
  Fixed: { en: 'Fixed', vi: 'Sửa lỗi', tone: 'fixed' },
  Removed: { en: 'Removed', vi: 'Loại bỏ', tone: 'removed' },
}

export default function ChangelogModal() {
  const { lang } = useVision()
  const vi = lang === 'vi'
  const deployed = mergeReleases(autoReleases).filter(r => r.status === 'deployed')
  const autoCount = deployed.filter(r => r.auto).length

  return (
    <WorkspaceDialog
      title={vi ? 'Nhật ký Triển khai' : 'Deployment Journal'}
      headerExtra={
        <span className="ws-path">
          {deployed[0]?.version ?? 'v1.0.0'} · {deployed.length - autoCount} {vi ? 'bản phát hành' : 'releases'}
          {autoCount > 0 && <> · {autoCount} {vi ? 'cập nhật mới' : autoCount === 1 ? 'update' : 'updates'}</>}
        </span>
      }
    >
      <div className="ws-journal-list">
        {deployed.map(entry => (
          <article key={entry.version} className="ws-journal-entry">
            <header className="ws-journal-head">
              <div className="ws-journal-meta">
                <span className="ws-journal-ver">{entry.version}</span>
                <time dateTime={entry.date} className="ws-journal-date">{entry.date}</time>
                <span className="ws-journal-sha">{entry.commit}</span>
              </div>
              <h3 className="ws-journal-title">{entry.title[lang]}</h3>
            </header>
            <ul className="ws-journal-changes">
              {entry.changes.map((change, idx) => {
                const meta = CATEGORY_LABEL[change.category]
                return (
                  <li key={idx} className="ws-journal-item">
                    <span className={`ws-journal-tag is-${meta.tone}`}>{meta[lang]}</span>
                    <span>{change.text[lang]}</span>
                  </li>
                )
              })}
            </ul>
          </article>
        ))}
        <article className="ws-journal-entry ws-credits" aria-labelledby="ws-credits-title">
          <header className="ws-journal-head">
            <h3 className="ws-journal-title" id="ws-credits-title">{vi ? 'Mô hình 3D trong phòng' : '3D models in the room'}</h3>
          </header>
          <ul className="ws-journal-changes">
            {MODEL_CREDITS.map(credit => (
              <li key={credit.file} className="ws-journal-item">
                <span className="ws-credits-license">{credit.license ?? '—'}</span>
                <span>
                  {credit.url
                    ? <a href={credit.url} target="_blank" rel="noopener noreferrer">{credit.model}</a>
                    : credit.model}
                  {' · '}
                  {credit.author
                    ? (vi ? `tác giả ${credit.author}` : `by ${credit.author}`)
                    : (vi ? 'đang xác minh nguồn' : 'source being verified')}
                </span>
              </li>
            ))}
          </ul>
          <p className="ws-muted">
            {vi
              ? 'Trừ chậu lưỡi hổ, các mô hình được chỉnh cho căn phòng: đổi màu theo bảng màu của phòng, giảm đa giác và nén cho web.'
              : 'Apart from the snake plant, the models are adapted for the room: recoloured to its palette, reduced and compressed for the web.'}
          </p>
        </article>
      </div>
    </WorkspaceDialog>
  )
}
