export const consentKey = 'softlab.analytics.consent'
export function optedOut() {
  return (
    navigator.doNotTrack === '1' ||
    (navigator as Navigator & { globalPrivacyControl?: boolean }).globalPrivacyControl === true
  )
}
export function consent() {
  try {
    return !optedOut() && localStorage.getItem(consentKey) === 'yes'
  } catch {
    return false
  }
}
export function saveConsent(value: boolean) {
  localStorage.setItem(consentKey, value && !optedOut() ? 'yes' : 'no')
  if (!value || optedOut()) {
    localStorage.removeItem('softlab.analytics.visitor')
    sessionStorage.removeItem('softlab.analytics.session')
  }
}
