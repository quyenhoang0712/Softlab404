import type { RpsSign } from '../hands/handSigns'

/** Clean geometric hand-sign icons in warm workspace stroke styling. */
export function RpsSignIcon({ sign, size = 18 }: { sign: RpsSign; size?: number }) {
  if (sign === 'rock') {
    return (
      <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M6.5 11V9a1.5 1.5 0 0 1 3 0v1.5" />
        <path d="M9.5 9.5V8a1.5 1.5 0 0 1 3 0v2" />
        <path d="M12.5 10V8.5a1.5 1.5 0 0 1 3 0v2" />
        <path d="M15.5 10.5V9.5a1.5 1.5 0 0 1 3 0V14a5.5 5.5 0 0 1-5.5 5.5h-1.8A5.2 5.2 0 0 1 6 14.3V12a1.5 1.5 0 0 1 3 0" />
        <path d="M6.5 13h5.5" />
      </svg>
    )
  }
  if (sign === 'paper') {
    return (
      <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M8 12V5.5a1.25 1.25 0 0 1 2.5 0V11" />
        <path d="M10.5 11V4.5a1.25 1.25 0 0 1 2.5 0V11" />
        <path d="M13 11V5.5a1.25 1.25 0 0 1 2.5 0V11.5" />
        <path d="M15.5 11.5V8a1.25 1.25 0 0 1 2.5 0v6.2a5.8 5.8 0 0 1-5.8 5.8h-.7A5.5 5.5 0 0 1 6 14.5v-2.2a1.25 1.25 0 0 1 2.5 0" />
      </svg>
    )
  }
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M8.8 11.5 7 5.2a1.3 1.3 0 0 1 2.5-.7l1.6 6" />
      <path d="M11.6 11 13.4 4.8a1.3 1.3 0 0 1 2.5.7L14 11.5" />
      <path d="M14 11.5a1.4 1.4 0 0 1 2.8 0v2.8a5.7 5.7 0 0 1-5.7 5.7h-.6A4.5 4.5 0 0 1 6 15.5v-2a1.4 1.4 0 0 1 2.8 0" />
      <path d="M9.5 13.8h4.2" />
    </svg>
  )
}
