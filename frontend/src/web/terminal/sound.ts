class SoftlabSoundEngine {
  private ctx: AudioContext | null = null
  private enabled = false
  private activeNodes: Set<AudioNode> = new Set()

  setEnabled(next: boolean): void {
    this.enabled = next
    if (next) {
      this.ensureContext()
    } else {
      this.stopAll()
    }
  }

  private ensureContext(): AudioContext | null {
    if (!this.enabled || typeof window === 'undefined') return null
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
    if (!AudioCtx) return null
    if (!this.ctx) {
      this.ctx = new AudioCtx()
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => {})
    }
    return this.ctx
  }

  private track(node: AudioNode): void {
    this.activeNodes.add(node)
  }

  private untrack(node: AudioNode): void {
    this.activeNodes.delete(node)
    try {
      node.disconnect()
    } catch {
      // Ignore already disconnected node.
    }
  }

  playKeystroke(): void {
    const ctx = this.ensureContext()
    if (!ctx) return
    const now = ctx.currentTime
    const osc = ctx.createOscillator()
    const gain = ctx.createGain()
    osc.type = 'triangle'
    osc.frequency.setValueAtTime(1150, now)
    osc.frequency.exponentialRampToValueAtTime(340, now + 0.016)
    gain.gain.setValueAtTime(0.022, now)
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.018)
    osc.connect(gain)
    gain.connect(ctx.destination)
    this.track(osc)
    osc.onended = () => {
      this.untrack(osc)
      this.untrack(gain)
    }
    osc.start(now)
    osc.stop(now + 0.02)
  }

  playConnect(): void {
    const ctx = this.ensureContext()
    if (!ctx) return
    const now = ctx.currentTime
    const freqs = [330, 440]
    freqs.forEach((f, idx) => {
      const osc = ctx.createOscillator()
      const gain = ctx.createGain()
      const start = now + idx * 0.075
      osc.type = 'sine'
      osc.frequency.setValueAtTime(f, start)
      gain.gain.setValueAtTime(0.0001, start)
      gain.gain.linearRampToValueAtTime(0.032, start + 0.015)
      gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.14)
      osc.connect(gain)
      gain.connect(ctx.destination)
      this.track(osc)
      osc.onended = () => {
        this.untrack(osc)
        this.untrack(gain)
      }
      osc.start(start)
      osc.stop(start + 0.15)
    })
  }

  playStageCue(stepFreq = 523.25): void {
    const ctx = this.ensureContext()
    if (!ctx) return
    const now = ctx.currentTime
    const osc = ctx.createOscillator()
    const gain = ctx.createGain()
    osc.type = 'sine'
    osc.frequency.setValueAtTime(stepFreq, now)
    gain.gain.setValueAtTime(0.0001, now)
    gain.gain.linearRampToValueAtTime(0.018, now + 0.02)
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.18)
    osc.connect(gain)
    gain.connect(ctx.destination)
    this.track(osc)
    osc.onended = () => {
      this.untrack(osc)
      this.untrack(gain)
    }
    osc.start(now)
    osc.stop(now + 0.19)
  }

  playRoomReveal(): void {
    const ctx = this.ensureContext()
    if (!ctx) return
    const now = ctx.currentTime
    const notes = [220, 277.18, 329.63]
    notes.forEach(freq => {
      const osc = ctx.createOscillator()
      const gain = ctx.createGain()
      osc.type = 'sine'
      osc.frequency.setValueAtTime(freq, now)
      gain.gain.setValueAtTime(0.0001, now)
      gain.gain.linearRampToValueAtTime(0.022, now + 0.22)
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 1.05)
      osc.connect(gain)
      gain.connect(ctx.destination)
      this.track(osc)
      osc.onended = () => {
        this.untrack(osc)
        this.untrack(gain)
      }
      osc.start(now)
      osc.stop(now + 1.1)
    })
  }

  stopAll(): void {
    for (const node of this.activeNodes) {
      try {
        if ('stop' in node && typeof (node as AudioScheduledSourceNode).stop === 'function') {
          ;(node as AudioScheduledSourceNode).stop()
        }
      } catch {
        // Ignore already stopped sources.
      }
      try {
        node.disconnect()
      } catch {
        // Ignore already disconnected nodes.
      }
    }
    this.activeNodes.clear()
  }
}

export const softlabSound = new SoftlabSoundEngine()
