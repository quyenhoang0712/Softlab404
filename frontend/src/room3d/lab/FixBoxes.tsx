import type { CSSProperties } from 'react'
import { Wrench } from 'lucide-react'
import type { Lang } from '../../shared/i18n'
import type { MischiefItem } from '../../pip/room/labMischief'
import { KNOCK_RIGHT } from '../scene/props/knockOver'
import type { FallenItem } from '../scene/hooks/useLabMischief'

const TEXT: Record<MischiefItem, Record<Lang, { fallen: string; fix: string }>> = {
  mug: { vi: { fallen: 'Ly cà phê bị đổ', fix: 'Lau & dựng lại' }, en: { fallen: 'Mug knocked over', fix: 'Clean up' } },
  tape: { vi: { fallen: 'Cuộn băng bị bung', fix: 'Cuộn lại' }, en: { fallen: 'Tape unrolled', fix: 'Wind it back' } },
}

interface Props {
  items: readonly FallenItem[]
  lang: Lang
  stageSize: { width: number; height: number }
  safeTop: number
  safeBottom: number
  onFix: (item: MischiefItem) => void
}

/** Over each thing PIP knocked over: what happened and the button that mends it. It stays until someone does. */
export function FixBoxes({ items, lang, stageSize, safeTop, safeBottom, onFix }: Props) {
  return items.map(({ item, mending, x, y }) => {
    const text = TEXT[item][lang]
    const left = Math.max(110, Math.min(stageSize.width - 110, x))
    const top = Math.max(safeTop + 72, Math.min(stageSize.height - safeBottom - 12, y))
    return (
      <div
        key={item}
        className={`fix-box${mending ? ' is-mending' : ''}`}
        style={{ left, top, '--fix-time': `${KNOCK_RIGHT}s` } as CSSProperties}
        role="status"
      >
        <span>{mending ? (lang === 'vi' ? 'Đang sửa…' : 'Fixing…') : text.fallen}</span>
        {mending ? (
          <span className="fix-box-progress" aria-hidden="true"><span /></span>
        ) : (
          <button type="button" onClick={() => onFix(item)}>
            <Wrench size={12} strokeWidth={2} aria-hidden="true" />
            {text.fix}
          </button>
        )}
      </div>
    )
  })
}
