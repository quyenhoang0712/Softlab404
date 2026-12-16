// Re-exported from Shared Core (single source of truth for Analytics & Server).
import { eventGroups as sharedEventGroups } from '../../../shared/analyticsSpec.mjs'
export const eventGroups = sharedEventGroups
export type EventName = (typeof eventGroups)[keyof typeof eventGroups][number]
