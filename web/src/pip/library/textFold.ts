/**
 * Pure Vietnamese/Unicode text normalization helpers shared by both the eager routing shell
 * and the lazy book search chunk so routing never pulls the books chunk into initial load.
 */
export function foldVietnamese(text: string): string {
  return text
    .normalize('NFC')
    .toLowerCase()
    .replace(/đ/g, 'd')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .normalize('NFC')
}

export function normalizeExact(text: string): string {
  return text.normalize('NFC').toLowerCase()
}

export function hasDiacritics(text: string): boolean {
  return foldVietnamese(text) !== normalizeExact(text)
}
