import type { CSSProperties } from 'react'

export interface PipLogoProps {
  size?: number
  className?: string
  title?: string
}

/** Minimal pure-SVG PIP Bit robot mark for logos and headers. */
export function PipLogo({ size = 20, className = '', title = 'PIP' }: PipLogoProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      fill="none"
      className={`pip-logo-svg ${className}`.trim()}
      role="img"
      aria-label={title}
    >
      <rect x="6" y="24" width="6" height="12" rx="3" fill="#CBB38E" />
      <rect x="52" y="24" width="6" height="12" rx="3" fill="#CBB38E" />
      <rect x="20" y="47" width="8" height="7" rx="3.2" fill="#CBB38E" />
      <rect x="36" y="47" width="8" height="7" rx="3.2" fill="#CBB38E" />
      <rect x="11" y="13" width="42" height="36" rx="11" fill="#E3CFB1" stroke="#BFA580" strokeWidth="1.5" />
      <rect x="22" y="23" width="5.5" height="13" rx="2.75" fill="#211B16" />
      <rect x="36.5" y="23" width="5.5" height="13" rx="2.75" fill="#211B16" />
    </svg>
  )
}

export interface PipLoaderProps {
  size?: number
  label?: string
  className?: string
  style?: CSSProperties
}

/** Pure-SVG PIP loading indicator respecting prefers-reduced-motion. */
export function PipLoader({ size = 36, label = 'Loading…', className = '', style }: PipLoaderProps) {
  return (
    <span
      className={`pip-loader ${className}`.trim()}
      role="status"
      aria-live="polite"
      aria-label={label}
      style={style}
    >
      <svg width={size} height={size} viewBox="0 0 64 64" fill="none" aria-hidden="true">
        <g className="pip-loader-body">
          <rect x="6" y="24" width="6" height="12" rx="3" fill="#CBB38E" />
          <rect x="52" y="24" width="6" height="12" rx="3" fill="#CBB38E" />
          <rect x="20" y="47" width="8" height="7" rx="3.2" fill="#CBB38E" />
          <rect x="36" y="47" width="8" height="7" rx="3.2" fill="#CBB38E" />
          <rect x="11" y="13" width="42" height="36" rx="11" fill="#E3CFB1" stroke="#BFA580" strokeWidth="1.5" />
          <rect className="pip-loader-eye-l" x="22" y="23" width="5.5" height="13" rx="2.75" fill="#211B16" />
          <rect className="pip-loader-eye-r" x="36.5" y="23" width="5.5" height="13" rx="2.75" fill="#211B16" />
        </g>
        <g className="pip-loader-dots">
          <circle cx="24" cy="7" r="2" fill="#91A187" />
          <circle cx="32" cy="5.5" r="2" fill="#E3CFB1" />
          <circle cx="40" cy="7" r="2" fill="#91A187" />
        </g>
      </svg>
    </span>
  )
}
