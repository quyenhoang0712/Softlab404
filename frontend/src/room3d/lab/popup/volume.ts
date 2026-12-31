const VOLUME_KEY = 'softlab.room.volume.v1'

export function loadVolume(): number | null {
  try {
    const saved: unknown = JSON.parse(window.localStorage.getItem(VOLUME_KEY) ?? 'null')
    return typeof saved === 'number' && saved >= 0 && saved <= 1 ? saved : null
  } catch {
    return null
  }
}

export function saveVolume(volume: number): void {
  try {
    window.localStorage.setItem(VOLUME_KEY, JSON.stringify(volume))
  } catch {
    // Private mode: it holds until the page is reloaded.
  }
}
