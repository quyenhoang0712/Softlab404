/** A phone: worked by touch alone, on a screen too small for the room. A tablet, or a narrow window on a computer, is none. */
export function isPhone(win: Pick<Window, 'matchMedia' | 'screen'> = window): boolean {
  return win.matchMedia('(hover: none) and (pointer: coarse)').matches && Math.min(win.screen.width, win.screen.height) < 600
}

export function noticeLang(saved: string | null, browser: string): 'vi' | 'en' {
  return saved === 'vi' || saved === 'en' ? saved : /^vi\b/i.test(browser) ? 'vi' : 'en'
}
