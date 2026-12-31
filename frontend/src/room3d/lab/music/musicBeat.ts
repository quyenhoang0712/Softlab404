/** Follows how hard the bass hits, 0 to 1, whatever the song's own loudness. */
export function createBeat() {
  let peak = 0
  let average = 0
  let beat = 0
  /** `bass` is the energy there is now, `dt` the seconds since the last call. */
  return (bass: number, dt: number): number => {
    // The loudest of the last seconds is a full hit.
    peak = Math.max(bass, peak * Math.exp(-dt / 4))
    // Too faint to be music: a silent stretch must not be blown up into a beat.
    if (peak < 1e-4) return (beat = 0)
    const level = bass / peak
    average += (level - average) * (1 - Math.exp(-dt / 0.5))
    // What stands out over the hum of a held bass note counts: up at once, down like a cone let go.
    const floor = 0.75 * average
    const hit = Math.min(1, Math.max(0, (level - floor) / (1 - floor)))
    beat = Math.max(hit, beat * Math.exp(-dt / 0.09))
    return beat
  }
}

export interface BeatMeter {
  /** The beat now, 0 to 1. */
  read: () => number
  stop: () => void
}

type Capturing = HTMLAudioElement & { captureStream?: () => MediaStream }

/**
 * Listens in on a playing song. Null where the browser cannot copy its sound (Safari, Firefox): routing the song itself
 * through Web Audio would work there too, but then the song falls silent whenever the browser suspends that.
 */
export function listenTo(audio: HTMLAudioElement, ctx: AudioContext | null): BeatMeter | null {
  const stream = ctx && (audio as Capturing).captureStream?.()
  if (!ctx || !stream?.getAudioTracks().length) return null
  const source = ctx.createMediaStreamSource(stream)
  const analyser = ctx.createAnalyser()
  analyser.fftSize = 1024
  analyser.smoothingTimeConstant = 0.2
  source.connect(analyser)
  const bins = new Float32Array(analyser.frequencyBinCount)
  // The kick and the bass: about 40 to 170 Hz.
  const hertz = ctx.sampleRate / analyser.fftSize
  const from = Math.max(1, Math.round(40 / hertz)), to = Math.max(from, Math.round(170 / hertz))
  const beat = createBeat()
  let last = performance.now()
  return {
    read: () => {
      analyser.getFloatFrequencyData(bins)
      let bass = 0
      for (let i = from; i <= to; i++) bass += 10 ** (bins[i] / 20)
      const now = performance.now()
      const dt = Math.min(0.25, (now - last) / 1000)
      last = now
      return beat(bass, dt)
    },
    stop: () => {
      source.disconnect()
      stream.getTracks().forEach(track => track.stop())
    },
  }
}
