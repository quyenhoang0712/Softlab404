export type ClipboardResult = 'copied' | 'error'

/**
 * Writes text to clipboard and resolves strictly to 'copied' only when the
 * underlying promise fulfills; returns 'error' on rejection or unavailable API.
 */
export async function copyTextSafely(
  text: string,
  clipboard: { writeText?: (value: string) => Promise<void> } | undefined = typeof navigator !== 'undefined' ? navigator.clipboard : undefined,
): Promise<ClipboardResult> {
  try {
    if (!clipboard?.writeText) return 'error'
    await clipboard.writeText(text)
    return 'copied'
  } catch {
    return 'error'
  }
}
