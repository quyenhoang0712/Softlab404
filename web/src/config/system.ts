import type { WorkspaceId } from '../rooms/node_01/vision/interactions'
import type { RoomId } from '../rooms/registry'
import { TOOL_REGISTRY as SHARED_TOOL_REGISTRY } from '../../../shared/tools.mjs'

export interface FeatureFlags {
  soundEnabledByDefault: boolean
  spatialReconstruction: boolean
  handTracking: boolean
  vehicleInspector: boolean
  cvLibrary: boolean
  /** Private administration console. */
  adminControlCenter: boolean
  /** Reserved for future server-backed AI terminal assistant. */
  aiTerminalAssistant: boolean
}

export interface SystemConfig {
  appName: string
  osName: string
  version: string
  versionLabel: string
  environmentName: string
  kernelStack: readonly string[]
  sessionUser: string
  sessionHost: string
  author: string
  creditText: string
  routes: {
    root: string
    admin: string
    apiBase: string
  }
  features: FeatureFlags
}

export const SYSTEM_CONFIG: SystemConfig = {
  appName: 'softlab',
  osName: 'softlab-os',
  version: '1.0.0',
  versionLabel: 'softlab 1.0.0',
  environmentName: 'personal computing environment',
  kernelStack: ['three.js', 'react', 'mediapipe'],
  sessionUser: 'guest',
  sessionHost: 'softlab',
  author: 'casablanca',
  creditText: 'crafted by casablanca.',
  routes: {
    root: '/',
    admin: '/admin',
    apiBase: '/api',
  },
  features: {
    soundEnabledByDefault: false,
    spatialReconstruction: true,
    handTracking: true,
    vehicleInspector: true,
    cvLibrary: true,
    adminControlCenter: true,
    aiTerminalAssistant: false,
  },
} as const

export interface ToolRegistryEntry {
  id: WorkspaceId
  roomId: RoomId
  slug: string
  category: 'vision' | 'study' | 'utility' | 'archive'
  featureFlag?: keyof FeatureFlags
  title: { en: string; vi: string }
}

export const TOOL_REGISTRY: readonly ToolRegistryEntry[] = SHARED_TOOL_REGISTRY

export function getSessionIdentity(config: SystemConfig = SYSTEM_CONFIG): string {
  return `${config.sessionUser}@${config.sessionHost}`
}
