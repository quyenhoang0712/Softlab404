import '@fontsource-variable/jetbrains-mono'
import '@fontsource/vt323'
import './style.css'
import App from './App'
import { consent, consentKey } from './analytics/privacy'

import { adminModeEvent, inAdminMode } from './terminal/adminMode'

let stopTracking: ((enteringAdmin?: boolean) => void) | undefined
let starting = false
async function syncConsent() {
  if (inAdminMode() || !consent()) {
    stopTracking?.(inAdminMode())
    stopTracking = undefined
    return
  }
  if (starting || stopTracking) return
  starting = true
  try {
    const { startAnalytics } = await import('./analytics/client')
    stopTracking = await startAnalytics()
    if (inAdminMode() || !consent()) {
      stopTracking?.(inAdminMode())
      stopTracking = undefined
    }
  } catch {
    // Public navigation remains usable when browser storage or ingestion is unavailable.
  } finally {
    starting = false
  }
}
void syncConsent()
window.addEventListener(adminModeEvent, syncConsent)
window.addEventListener('popstate', syncConsent)
window.addEventListener('pageshow', event => { if (event.persisted) void syncConsent() })
window.addEventListener('storage', event => { if (event.key === consentKey || event.key === null) void syncConsent() })
export default App
