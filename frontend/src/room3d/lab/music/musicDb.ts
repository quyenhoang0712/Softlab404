export interface StoredTrackRecord {
  id: string
  fileName: string
  title: string
  /** Empty when it is not known. */
  artist: string
  durationSec: number
  addedAt: number
  blob: Blob
}

export type StoredTrackPatch = Partial<Pick<StoredTrackRecord, 'title' | 'artist' | 'durationSec'>>

// Same name and version as when artists were a fixed pair: those records have one field more and read as they are.
const DB_NAME = 'softlab-turntable-music'
const DB_VERSION = 1
const STORE_NAME = 'tracks'

function openDb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null)
  return new Promise(resolve => {
    try {
      const req = indexedDB.open(DB_NAME, DB_VERSION)
      req.onupgradeneeded = () => {
        const db = req.result
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME, { keyPath: 'id' })
        }
      }
      req.onsuccess = () => resolve(req.result)
      req.onerror = () => resolve(null)
    } catch {
      resolve(null)
    }
  })
}

export function isStoredTrack(value: unknown): value is StoredTrackRecord {
  if (!value || typeof value !== 'object') return false
  const rec = value as Partial<StoredTrackRecord>
  return (
    typeof rec.id === 'string' &&
    typeof rec.fileName === 'string' &&
    typeof rec.title === 'string' &&
    typeof rec.artist === 'string' &&
    typeof rec.durationSec === 'number' &&
    typeof rec.addedAt === 'number' &&
    typeof Blob !== 'undefined' &&
    rec.blob instanceof Blob
  )
}

export async function loadStoredTracks(): Promise<StoredTrackRecord[]> {
  const db = await openDb()
  if (!db) return []
  return new Promise(resolve => {
    try {
      const tx = db.transaction(STORE_NAME, 'readonly')
      const req = tx.objectStore(STORE_NAME).getAll()
      req.onsuccess = () => {
        const rows: StoredTrackRecord[] = Array.isArray(req.result) ? req.result.filter(isStoredTrack) : []
        rows.sort((a, b) => a.addedAt - b.addedAt || a.id.localeCompare(b.id))
        resolve(rows)
      }
      req.onerror = () => resolve([])
      tx.oncomplete = () => db.close()
      tx.onerror = () => db.close()
    } catch {
      db.close()
      resolve([])
    }
  })
}

let lastWrite: Promise<unknown> = Promise.resolve()

/** Writes one after another, so an edit made while its file is still being saved finds it. False: not saved. */
function write(run: (store: IDBObjectStore) => void): Promise<boolean> {
  const result = lastWrite.then(async () => {
    const db = await openDb()
    if (!db) return false
    return new Promise<boolean>(resolve => {
      const done = (saved: boolean) => {
        db.close()
        resolve(saved)
      }
      try {
        const tx = db.transaction(STORE_NAME, 'readwrite')
        tx.oncomplete = () => done(true)
        // A full disk aborts; so does an error in a request.
        tx.onabort = () => done(false)
        run(tx.objectStore(STORE_NAME))
      } catch {
        done(false)
      }
    })
  })
  lastWrite = result
  return result
}

export function saveStoredTrack(record: StoredTrackRecord): Promise<boolean> {
  return write(store => { store.put(record) })
}

export async function updateStoredTrack(id: string, patch: StoredTrackPatch): Promise<boolean> {
  let found = false
  const written = await write(store => {
    const req = store.get(id)
    req.onsuccess = () => {
      if (!isStoredTrack(req.result)) return
      found = true
      store.put({ ...req.result, ...patch })
    }
  })
  return written && found
}

export function deleteStoredTrack(id: string): Promise<boolean> {
  return write(store => { store.delete(id) })
}
