// What the model of judge.ts sees of a line: its words, pairs and triples of them, with and without their marks,
// and pieces of words, each put in one of SIZE slots. The training (pip-ml/manners) reads lines the same way.

export const SIZE = 2 ** 15

/** FNV-1a. */
function slot(text: string): number {
  let hash = 0x811c9dc5
  for (let i = 0; i < text.length; i++) hash = Math.imul(hash ^ text.charCodeAt(i), 0x01000193)
  return (hash >>> 0) % SIZE
}

/** Pairs of slot and value, the whole of length one, so that a long line does not weigh more than a short one. */
export function features(text: string): [number, number][] {
  const line = text.normalize('NFKC').normalize('NFC').toLowerCase().replace(/(\p{L})\1{2,}/gu, '$1')
  const words = line.match(/[\p{L}\p{M}]+|\p{N}+|[?!"“”:;()=…]+|\.{2,}|\p{Extended_Pictographic}/gu) ?? []
  const bare = words.map((word) => word.normalize('NFD').replace(/\p{M}/gu, '').replace(/đ/g, 'd')).map((word) => (/^\d/.test(word) ? '0' : word))
  const found = new Map<string, number>()
  const add = (name: string, value: number) => found.set(name, Math.max(found.get(name) ?? 0, value))
  const row = ['^', ...bare, '$']
  for (let i = 0; i < row.length; i++) {
    add(`1${row[i]}`, 1)
    if (i + 1 < row.length) add(`2${row[i]} ${row[i + 1]}`, 1)
    if (i + 2 < row.length) {
      add(`3${row[i]} ${row[i + 1]} ${row[i + 2]}`, 0.8)
      add(`s${row[i]} ${row[i + 2]}`, 0.6)
    }
  }
  for (const word of words) add(`m${word}`, 0.8)
  const long = Math.sqrt([...found.values()].reduce((all, value) => all + value * value, 0))
  const slots = new Map<number, number>()
  for (const [name, value] of found) slots.set(slot(name), (slots.get(slot(name)) ?? 0) + value / long)
  return [...slots]
}
