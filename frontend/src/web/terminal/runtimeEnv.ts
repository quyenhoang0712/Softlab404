import type { Lang } from '../../shared/i18n'

export type RuntimeEnvironment = 'local' | 'preview' | 'production'

/**
 * Classifies runtime environment strictly from hostname, independent of API connectivity.
 */
export function detectRuntimeEnvironment(hostname: string | undefined): RuntimeEnvironment {
  if (!hostname) return 'local'
  const host = hostname.trim().toLowerCase()
  if (host === 'localhost' || host === '127.0.0.1' || host === '[::1]' || host.endsWith('.local')) {
    return 'local'
  }
  if (host.endsWith('.vercel.app') && host !== 'softlab404.vercel.app') {
    return 'preview'
  }
  return 'production'
}

const NAMES_VI: Record<RuntimeEnvironment, string> = { local: 'máy này', preview: 'bản xem thử', production: 'bản chính' }

/** The environment as the Terminal names it. */
export const environmentName = (env: RuntimeEnvironment, lang: Lang) => (lang === 'vi' ? NAMES_VI[env] : env)
