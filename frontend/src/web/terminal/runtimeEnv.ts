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
