import { useEffect, useId, useRef, type ReactNode } from 'react'
import { ArrowLeft, X } from 'lucide-react'
import { useVision } from '../VisionContext'

interface WorkspaceDialogProps {
  slug?: string
  title: string
  subtitle?: string
  wide?: boolean
  compact?: boolean
  darkTerminal?: boolean
  autoFocusBack?: boolean
  pipHost?: boolean
  parentAction?: { label: string; onClick: () => void }
  headerExtra?: ReactNode
  footer?: ReactNode
  children?: ReactNode
}

export function WorkspaceDialog({
  slug,
  title,
  subtitle,
  wide = false,
  compact = false,
  darkTerminal = false,
  autoFocusBack = true,
  pipHost = false,
  parentAction,
  headerExtra,
  footer,
  children,
}: WorkspaceDialogProps) {
  const { lang, closeWorkspace } = useVision()
  const dialogRef = useRef<HTMLDialogElement>(null)
  const titleId = useId()

  useEffect(() => {
    const dialog = dialogRef.current
    if (!dialog || dialog.open) return
    dialog.showModal()
    return () => {
      if (dialog.open) dialog.close()
    }
  }, [])

  return (
    <dialog
      ref={dialogRef}
      className={`camera-dialog ws-dialog ${wide ? 'ws-wide' : ''} ${compact ? 'ws-compact' : ''} ${darkTerminal ? 'ws-terminal-shell' : ''}`}
      aria-labelledby={titleId}
      {...({ closedby: 'any' } as Record<string, string>)}
      onClose={closeWorkspace}
      onCancel={e => {
        e.preventDefault()
        closeWorkspace()
      }}
      onClick={e => {
        if (e.target === dialogRef.current) closeWorkspace()
      }}
    >
      <div className="ws-shell" data-pip-terminal-host={pipHost ? 'true' : undefined}>
        <header className="ws-head">
          <div className="ws-head-left">
            {slug && <span className="ws-path">{slug}</span>}
            <h1 id={titleId} className="ws-title">{title}</h1>
            {subtitle && <p className="ws-subtitle">{subtitle}</p>}
          </div>
          <div className="ws-head-actions">
            {headerExtra}
            {parentAction && (
              <button
                type="button"
                className="button ws-parent-btn"
                onClick={parentAction.onClick}
              >
                <ArrowLeft size={14} aria-hidden="true" />
                <span>{parentAction.label}</span>
              </button>
            )}
            <button
              type="button"
              className="button ws-back-btn"
              onClick={closeWorkspace}
              autoFocus={autoFocusBack}
              aria-label={lang === 'vi' ? 'Đóng và về phòng' : 'Close and return to room'}
              title={lang === 'vi' ? 'Đóng (Esc)' : 'Close (Esc)'}
            >
              <X size={15} aria-hidden="true" />
              <span className="ws-close-label">{lang === 'vi' ? 'Đóng' : 'Close'}</span>
            </button>
          </div>
        </header>
        <div className="ws-body">{children}</div>
        {footer && <footer className="ws-foot">{footer}</footer>}
      </div>
    </dialog>
  )
}
