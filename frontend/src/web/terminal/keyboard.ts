// -1 means the user has typed a query but has not selected a result.
export function nextOption(index: number, count: number, direction: 1 | -1) {
  if (!count) return -1
  if (index < 0) return direction === 1 ? 0 : count - 1
  return (index + direction + count) % count
}
