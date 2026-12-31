// Typed after Shared Core (single source of truth for Analytics & Server).
import type { eventGroups } from '../../../shared/analyticsSpec.mjs'
export type EventName = (typeof eventGroups)[keyof typeof eventGroups][number]
