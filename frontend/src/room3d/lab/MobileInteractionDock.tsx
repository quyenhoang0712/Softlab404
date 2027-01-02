import { usePublicControls, toolAvailable } from '../../shared/config/publicControls'
import { track } from '../../shared/analyticsEvents'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  BookOpen,
  Car,
  ChevronLeft,
  ChevronRight,
  Clock,
  Coffee,
  Disc3,
  FileText,
  Focus,
  Guitar,
  Archive,
  Bot,
  CircuitBoard,
  Keyboard,
  Lamp,
  Laptop,
  Lock,
  Monitor,
  Speaker,
  Sun,
} from 'lucide-react'
import { useI18n } from '../../shared/i18n'
import {
  buildMobileDockItems,
  type DockItem,
  type InteractiveIconName,
  type InteractiveId,
} from './interactions'
import { useVision } from './VisionContext'

function DockIcon({ name }: { name: InteractiveIconName }) {
  const props = { size: 16, strokeWidth: 1.75, 'aria-hidden': true as const }
  switch (name) {
    case 'monitor':
      return <Monitor {...props} />
    case 'focus':
      return <Focus {...props} />
    case 'terminal':
      return <Laptop {...props} />
    case 'book':
      return <BookOpen {...props} />
    case 'lock':
      return <Lock {...props} />
    case 'car':
      return <Car {...props} />
    case 'speaker':
      return <Speaker {...props} />
    case 'clock':
      return <Clock {...props} />
    case 'lamp':
      return <Lamp {...props} />
    case 'lightbar':
      return <Sun {...props} />
    case 'notebook':
      return <FileText {...props} />
    case 'coffee':
      return <Coffee {...props} />
    case 'record':
      return <Disc3 {...props} />
    case 'guitar':
      return <Guitar {...props} />
    case 'keyboard':
      return <Keyboard {...props} />
    case 'robot':
      return <Bot {...props} />
    case 'circuit':
      return <CircuitBoard {...props} />
    case 'drawer':
      return <Archive {...props} />
  }
}

interface MobileInteractionDockProps {
  ready: boolean
  failed: boolean
  isFocused: boolean
  /** The object the camera is up close to. */
  viewedObject: InteractiveId | null
  onOpenStudio: () => void
  onToggleMonitorFocus: () => void
  onSelectObject: (id: InteractiveId) => void
  /** Objects not in the room (their model failed to load): no card for them. */
  unavailable?: readonly InteractiveId[]
}

const NO_OBJECTS: readonly InteractiveId[] = []

export function MobileInteractionDock({
  ready,
  failed,
  isFocused,
  viewedObject,
  onOpenStudio,
  onToggleMonitorFocus,
  onSelectObject,
  unavailable = NO_OBJECTS,
}: MobileInteractionDockProps) {
  const { lang } = useI18n()
  const vision = useVision()
  const trackRef = useRef<HTMLDivElement>(null)
  const [canLeft, setCanLeft] = useState(false)
  const [canRight, setCanRight] = useState(true)

  const { controls } = usePublicControls()
  const items = useMemo(
    () => buildMobileDockItems().filter(item =>
      item.kind === 'focus' || (toolAvailable(controls, item.workspace) && !(item.kind === 'object' && unavailable.includes(item.objectId)))),
    [controls, unavailable],
  )

  const syncScrollIndicators = useCallback(() => {
    const el = trackRef.current
    if (!el) return
    setCanLeft(el.scrollLeft > 8)
    setCanRight(el.scrollLeft + el.clientWidth < el.scrollWidth - 8)
  }, [])

  useEffect(() => {
    syncScrollIndicators()
    const el = trackRef.current
    if (!el || typeof ResizeObserver === 'undefined') return
    const ro = new ResizeObserver(syncScrollIndicators)
    ro.observe(el)
    return () => ro.disconnect()
  }, [syncScrollIndicators])

  const nudge = (dir: -1 | 1) => {
    const el = trackRef.current
    if (!el) return
    el.scrollBy({ left: dir * Math.max(180, el.clientWidth * 0.65), behavior: 'smooth' })
  }

  const handleActivate = (item: DockItem) => {
    track('mobile_dock_used',item.kind==='focus'?'focus':item.workspace)
    if (item.kind === 'studio') {
      onOpenStudio()
      return
    }
    if (item.kind === 'focus') {
      onToggleMonitorFocus()
      return
    }
    onSelectObject(item.objectId)
  }

  const stopBubble = (e: { stopPropagation: () => void }) => e.stopPropagation()

  return (
    <section
      className="mobile-dock-region"
      aria-label={lang === 'vi' ? 'Vật thể tương tác trong phòng 3D' : 'Interactive 3D room objects'}
      onPointerDown={stopBubble}
      onTouchStart={stopBubble}
      onTouchMove={stopBubble}
    >
      <div className="dock-shell">
        <button
          type="button"
          className={`dock-chevron is-left ${canLeft ? 'is-visible' : ''}`}
          aria-hidden={!canLeft}
          tabIndex={canLeft ? 0 : -1}
          aria-label={lang === 'vi' ? 'Cuộn trái' : 'Scroll left'}
          onClick={() => nudge(-1)}
        >
          <ChevronLeft size={15} aria-hidden="true" />
        </button>

        <div
          ref={trackRef}
          className={`dock-track ${canLeft ? 'fade-left' : ''} ${canRight ? 'fade-right' : ''}`}
          onScroll={syncScrollIndicators}
        >
          {items.map((item, idx) => {
            const active =
              (item.kind === 'studio' && vision.expanded) ||
              (item.kind === 'focus' && isFocused) ||
              (item.kind === 'object' && (vision.openedObject ?? viewedObject) === item.objectId)

            const disabled = item.kind === 'focus' && (!ready || failed)
            const text = item.kind === 'focus' && isFocused
              ? (lang === 'vi' ? 'Về phòng 3D' : 'Return Room')
              : item.label[lang]

            const isFirstObject = item.kind === 'object' && (idx === 0 || items[idx - 1]?.kind !== 'object')

            return (
              <div key={item.key} className="dock-item-slot">
                {isFirstObject && <span className="dock-divider" aria-hidden="true" />}
                <button
                  type="button"
                  className={`dock-card ${item.kind === 'studio' ? 'is-primary' : ''} ${active ? 'is-active' : ''}`}
                  aria-pressed={active}
                  disabled={disabled}
                  onClick={() => handleActivate(item)}
                >
                  <span className="dock-card-icon">
                    <DockIcon name={item.icon} />
                  </span>
                  <span className="dock-card-label">{text}</span>
                </button>
              </div>
            )
          })}
        </div>

        <button
          type="button"
          className={`dock-chevron is-right ${canRight ? 'is-visible' : ''}`}
          aria-hidden={!canRight}
          tabIndex={canRight ? 0 : -1}
          aria-label={lang === 'vi' ? 'Cuộn phải' : 'Scroll right'}
          onClick={() => nudge(1)}
        >
          <ChevronRight size={15} aria-hidden="true" />
        </button>
      </div>
    </section>
  )
}
