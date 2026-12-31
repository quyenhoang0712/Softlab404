import { usePublicControls, toolAvailable } from '../../shared/config/publicControls'
import { useLayoutEffect, useRef, useState } from 'react'
import {
  Activity,
  ArrowUpRight,
  BatteryCharging,
  BookOpen,
  Bot,
  Car,
  CircuitBoard,
  Clock,
  Coffee,
  Disc3,
  DoorOpen,
  Gauge,
  FileText,
  Guitar,
  Keyboard,
  Lamp,
  Laptop,
  Lock,
  Monitor,
  Presentation,
  Blinds,
  Sprout,
  Archive,
  Armchair,
  Speaker,
  Sun,
  Wrench,
  Zap,
} from 'lucide-react'
import type { Lang } from '../../shared/i18n'
import { INTERACTIVE_LIST, INTERACTIVE_REGISTRY, type InteractiveIconName, type InteractiveId } from './interactions'

function HotspotIcon({ name, size = 13 }: { name: InteractiveIconName; size?: number }) {
  const props = { size, strokeWidth: 1.75, 'aria-hidden': true as const }
  switch (name) {
    case 'monitor':
    case 'focus':
      return <Monitor {...props} />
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
    case 'solder':
      return <Zap {...props} />
    case 'meter':
      return <Gauge {...props} />
    case 'wave':
      return <Activity {...props} />
    case 'board':
      return <Presentation {...props} />
    case 'tools':
      return <Wrench {...props} />
    case 'dock':
      return <BatteryCharging {...props} />
    case 'blind':
      return <Blinds {...props} />
    case 'plant':
      return <Sprout {...props} />
    case 'drawer':
      return <Archive {...props} />
    case 'chair':
      return <Armchair {...props} />
    case 'door':
      return <DoorOpen {...props} />
  }
}

export interface CursorPoint {
  x: number
  y: number
  boundsW: number
  boundsH: number
  /** Pixels at the top and bottom covered by the floating HUD: the tooltip stays out from under them. */
  safeTop?: number
  safeBottom?: number
}

interface RoomHotspotsProps {
  lang: Lang
  visible: boolean
  activeId: InteractiveId | null
  cursorPos: CursorPoint | null
  onHoverChange: (id: InteractiveId | null) => void
  onActivate: (id: InteractiveId) => void
  /** Objects not in the room (their model failed to load): no hotspot for them. */
  unavailable?: readonly InteractiveId[]
}

const MODAL_ARROW_IDS = new Set<InteractiveId>([
  'main_computer',
  'bookshelf',
  'macbook',
  'compute_node',
  'speakers',
  'notebook',
  'hidden_archive',
  'pcb-bench',
  'soldering-station',
  'multimeter',
  'oscilloscope',
  'pegboard',
  'pip-dock',
  'bench-notebook',
])

export function RoomHotspots({
  lang,
  visible,
  activeId,
  cursorPos,
  onHoverChange,
  onActivate,
  unavailable = [],
}: RoomHotspotsProps) {
  const tooltipRef = useRef<HTMLDivElement>(null)
  const [coords, setCoords] = useState<{ left: number; top: number } | null>(null)
  const { controls } = usePublicControls()
  const shown = (meta: { id: InteractiveId; workspace: string }) => toolAvailable(controls, meta.workspace) && !unavailable.includes(meta.id)
  const activeMeta = visible && activeId && shown(INTERACTIVE_REGISTRY[activeId]) ? INTERACTIVE_REGISTRY[activeId] : null

  useLayoutEffect(() => {
    if (!activeMeta || !cursorPos) {
      setCoords(null)
      return
    }
    const el = tooltipRef.current
    const tipW = el?.offsetWidth ?? 168
    const tipH = el?.offsetHeight ?? 32
    const pad = 12
    const offsetX = 16
    const offsetY = 14

    // Prefer top-right of cursor; flip away cleanly before overflowing viewport edges.
    let left = cursorPos.x + offsetX
    if (left + tipW + pad > cursorPos.boundsW) {
      left = cursorPos.x - tipW - offsetX
    }
    left = Math.max(pad, Math.min(cursorPos.boundsW - tipW - pad, left))

    const minTop = pad + (cursorPos.safeTop ?? 0)
    const maxTop = cursorPos.boundsH - (cursorPos.safeBottom ?? 0) - tipH - pad
    let top = cursorPos.y - tipH - offsetY
    if (top < minTop) {
      top = cursorPos.y + offsetY + 8
    }
    top = Math.max(minTop, Math.min(maxTop, top))

    setCoords({ left: Math.round(left), top: Math.round(top) })
  }, [activeMeta, cursorPos])

  return (
    <>
      {activeMeta && (
        <div
          ref={tooltipRef}
          className={`object-cursor-tooltip ${cursorPos ? '' : 'is-kbd-anchored'}`}
          role="status"
          aria-live="polite"
          style={
            coords
              ? { transform: `translate3d(${coords.left}px, ${coords.top}px, 0)` }
              : undefined
          }
        >
          <span className="object-tooltip-icon">
            <HotspotIcon name={activeMeta.icon} size={13} />
          </span>
          <span className="object-tooltip-label">{activeMeta.name[lang]}</span>
          {MODAL_ARROW_IDS.has(activeMeta.id) && (
            <ArrowUpRight size={12} strokeWidth={1.75} className="object-tooltip-arrow" aria-hidden="true" />
          )}
        </div>
      )}

      {/* Visually hidden keyboard triggers preserve full Tab accessibility with zero visual clutter */}
      <nav
        className="sr-only"
        aria-label={lang === 'vi' ? 'Vật thể tương tác trong phòng' : 'Interactive room objects'}
        aria-hidden={!visible}
      >
        {INTERACTIVE_LIST.filter(shown).map(meta => (
          <button
            key={meta.id}
            type="button"
            tabIndex={visible ? 0 : -1}
            onFocus={() => onHoverChange(meta.id)}
            onBlur={() => onHoverChange(null)}
            onClick={e => {
              e.stopPropagation()
              onHoverChange(null)
              onActivate(meta.id)
            }}
            onKeyDown={e => {
              if (e.key === 'Escape') {
                e.stopPropagation()
                onHoverChange(null)
                e.currentTarget.blur()
              }
            }}
          >
            {meta.name[lang]} — {meta.description[lang]}
          </button>
        ))}
      </nav>
    </>
  )
}
