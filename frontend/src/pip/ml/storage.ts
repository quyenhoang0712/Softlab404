const IDB_NAME = 'softlab_pip_ml_db'
const IDB_VERSION = 1
const IDB_STORE = 'model_state'
const IDB_KEY = 'active_linucb_v1'
const LS_KEY = 'softlab.pip.ml.v1'

export type PipStorageBackend = 'indexeddb' | 'localstorage' | 'memory'

export interface PipModelStorage {
  backend: PipStorageBackend
  load<T>(): Promise<T | null>
  save<T>(payload: T): Promise<void>
  clear(): Promise<void>
}

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(IDB_NAME, IDB_VERSION)
    req.onupgradeneeded = () => {
      const db = req.result
      if (!db.objectStoreNames.contains(IDB_STORE)) {
        db.createObjectStore(IDB_STORE)
      }
    }
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error ?? new Error('IndexedDB open failed'))
  })
}

async function idbGet<T>(): Promise<T | null> {
  const db = await openDatabase()
  return new Promise((resolve, reject) => {
    const tx = db.transaction(IDB_STORE, 'readonly')
    const store = tx.objectStore(IDB_STORE)
    const req = store.get(IDB_KEY)
    req.onsuccess = () => resolve((req.result as T | undefined) ?? null)
    req.onerror = () => reject(req.error ?? new Error('IndexedDB read failed'))
    tx.oncomplete = () => db.close()
  })
}

async function idbSet<T>(payload: T): Promise<void> {
  const db = await openDatabase()
  return new Promise((resolve, reject) => {
    const tx = db.transaction(IDB_STORE, 'readwrite')
    const store = tx.objectStore(IDB_STORE)
    store.put(payload, IDB_KEY)
    tx.oncomplete = () => {
      db.close()
      resolve()
    }
    tx.onerror = () => {
      db.close()
      reject(tx.error ?? new Error('IndexedDB write failed'))
    }
  })
}

async function idbClear(): Promise<void> {
  const db = await openDatabase()
  return new Promise((resolve, reject) => {
    const tx = db.transaction(IDB_STORE, 'readwrite')
    const store = tx.objectStore(IDB_STORE)
    store.delete(IDB_KEY)
    tx.oncomplete = () => {
      db.close()
      resolve()
    }
    tx.onerror = () => {
      db.close()
      reject(tx.error ?? new Error('IndexedDB clear failed'))
    }
  })
}

function createLocalStorageAdapter(): PipModelStorage {
  return {
    backend: 'localstorage',
    async load<T>() {
      try {
        const raw = window.localStorage.getItem(LS_KEY)
        return raw ? (JSON.parse(raw) as T) : null
      } catch {
        return null
      }
    },
    async save<T>(payload: T) {
      try {
        window.localStorage.setItem(LS_KEY, JSON.stringify(payload))
      } catch {
        // Ignore storage quota / private mode failures
      }
    },
    async clear() {
      try {
        window.localStorage.removeItem(LS_KEY)
      } catch {
        // Ignore
      }
    },
  }
}

export function createMemoryStorage(): PipModelStorage {
  let slot: unknown = null
  return {
    backend: 'memory',
    async load<T>() {
      return (slot as T | null) ?? null
    },
    async save<T>(payload: T) {
      slot = structuredClone(payload)
    },
    async clear() {
      slot = null
    },
  }
}

/**
 * Creates a persistent storage adapter for PIP's ML model:
 * prefers IndexedDB, falls back cleanly to localStorage, then in-memory.
 */
export function createPipStorage(): PipModelStorage {
  if (typeof indexedDB !== 'undefined') {
    const lsFallback = typeof window !== 'undefined' && 'localStorage' in window ? createLocalStorageAdapter() : null
    const adapter: PipModelStorage = {
      backend: 'indexeddb',
      async load<T>() {
        try {
          const fromIdb = await idbGet<T>()
          if (fromIdb !== null) return fromIdb
          if (lsFallback) return await lsFallback.load<T>()
          return null
        } catch {
          adapter.backend = lsFallback ? 'localstorage' : 'memory'
          return lsFallback ? await lsFallback.load<T>() : null
        }
      },
      async save<T>(payload: T) {
        try {
          await idbSet(payload)
        } catch {
          adapter.backend = lsFallback ? 'localstorage' : 'memory'
          if (lsFallback) await lsFallback.save(payload)
        }
      },
      async clear() {
        try {
          await idbClear()
        } catch {
          // Ignore
        }
        if (lsFallback) await lsFallback.clear()
      },
    }
    return adapter
  }

  if (typeof window !== 'undefined' && 'localStorage' in window) {
    return createLocalStorageAdapter()
  }

  return createMemoryStorage()
}
