export const SOFTLAB_ASCII_LOGO: readonly string[] = [
  '███████╗ ██████╗ ███████╗████████╗██╗      █████╗ ██████╗ ',
  '██╔════╝██╔═══██╗██╔════╝╚══██╔══╝██║     ██╔══██╗██╔══██╗',
  '███████╗██║   ██║█████╗     ██║   ██║     ███████║██████╔╝',
  '╚════██║██║   ██║██╔══╝     ██║   ██║     ██╔══██║██╔══██╗',
  '███████║╚██████╔╝██║        ██║   ███████╗██║  ██║██████╔╝',
  '╚══════╝ ╚═════╝ ╚═╝        ╚═╝   ╚══════╝╚═╝  ╚═╝╚═════╝ ',
]

// Staggered ASCII logo reveal (ms) followed by boot status lines (~760ms total, skippable anytime).
export const ASCII_REVEAL_DELAYS_MS: readonly number[] = [40, 85, 130, 175, 220, 265]

export const BOOT_STEP_DELAYS_MS: readonly number[] = [
  310, 410,
]
