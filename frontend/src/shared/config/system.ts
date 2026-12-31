interface FeatureFlags {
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

export { TOOL_REGISTRY } from '../../../../shared/tools.mjs'

export function getSessionIdentity(config: SystemConfig = SYSTEM_CONFIG): string {
  return `${config.sessionUser}@${config.sessionHost}`
}
