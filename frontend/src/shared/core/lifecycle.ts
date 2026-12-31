import type { Unsubscribe } from './types'

export class CoreLifecycleManager {
  private scopes = new Map<string, Set<Unsubscribe>>()

  track(scope: string, dispose: Unsubscribe): Unsubscribe {
    let set = this.scopes.get(scope)
    if (!set) {
      set = new Set()
      this.scopes.set(scope, set)
    }
    set.add(dispose)
    return () => {
      if (set?.delete(dispose)) {
        try {
          dispose()
        } catch {
          // Isolate cleanup errors
        }
        if (set.size === 0) this.scopes.delete(scope)
      }
    }
  }

  disposeScope(scope: string): number {
    const set = this.scopes.get(scope)
    if (!set) return 0
    const count = set.size
    this.scopes.delete(scope)
    for (const dispose of Array.from(set)) {
      try {
        dispose()
      } catch {
        // Isolate cleanup errors
      }
    }
    return count
  }

  scopeSize(scope: string): number {
    return this.scopes.get(scope)?.size ?? 0
  }

  disposeAll(): void {
    for (const scope of Array.from(this.scopes.keys())) {
      this.disposeScope(scope)
    }
  }
}
