// Both history navigation and Terminal commands switch the same mounted window.
export const adminModeEvent = 'softlab:terminal-mode'
export function inAdminMode() {
  return /^\/admin(?:\/|$)/.test(location.pathname)
}
export function switchTerminalMode(admin: boolean) {
  if (admin) history.pushState(null, '', '/admin')
  else history.replaceState(null, '', '/')
  window.dispatchEvent(new Event(adminModeEvent))
}
