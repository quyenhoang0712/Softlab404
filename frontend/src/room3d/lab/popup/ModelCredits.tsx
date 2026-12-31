import type { Lang } from '../../../shared/i18n'
import { MODEL_CREDITS } from '../../scene/props/modelCredits'

/** Who made the room's 3D models, and under which licence: CC BY asks for this where visitors can see it. */
export function ModelCredits({ lang }: { lang: Lang }) {
  const vi = lang === 'vi'
  return (
    <div className="popup-credits">
      <ul>
        {MODEL_CREDITS.map(credit => (
          <li key={credit.file}>
            <span className="popup-credits-license">{credit.license ?? '—'}</span>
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
      <p>
        {vi
          ? 'Trừ chậu lưỡi hổ, các mô hình được chỉnh cho căn phòng: đổi màu theo bảng màu của phòng, giảm đa giác và nén cho web.'
          : 'Apart from the snake plant, the models are adapted for the room: recoloured to its palette, reduced and compressed for the web.'}
      </p>
    </div>
  )
}
