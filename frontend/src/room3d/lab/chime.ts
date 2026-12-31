let ctx: AudioContext | null = null

/** Call from a click: browsers only let a page make sound once the visitor has pressed something. */
export function primeChime(): void {
  if (typeof window === 'undefined' || !window.AudioContext) return
  ctx ??= new window.AudioContext()
  if (ctx.state === 'suspended') void ctx.resume().catch(() => {})
}

/** The room's one audio context for its small sounds; null where there is no sound. Call from a click. */
export function audioContext(): AudioContext | null {
  primeChime()
  return ctx
}

/** Three soft bell notes, about a second. */
export function ringChime(): void {
  primeChime()
  if (!ctx) return
  const now = ctx.currentTime
  ;[659.25, 783.99, 1046.5].forEach((pitch, i) => {
    const at = now + i * 0.18
    const osc = ctx!.createOscillator()
    const gain = ctx!.createGain()
    osc.type = 'sine'
    osc.frequency.value = pitch
    gain.gain.setValueAtTime(0.0001, at)
    gain.gain.linearRampToValueAtTime(0.16, at + 0.015)
    gain.gain.exponentialRampToValueAtTime(0.0001, at + 0.8)
    osc.connect(gain)
    gain.connect(ctx!.destination)
    osc.start(at)
    osc.stop(at + 0.85)
  })
}
