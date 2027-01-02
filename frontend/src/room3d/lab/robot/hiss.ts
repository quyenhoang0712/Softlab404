import { audioContext } from '../chime'

/** The sound of the gun, and of sandpaper: noise through a filter. Start it from a press: browsers allow no sound before. */
export function createHiss() {
  let playing: { source: AudioBufferSourceNode; gain: GainNode } | null = null
  let noise: AudioBuffer | null = null
  const stop = () => {
    if (!playing) return
    const { source, gain } = playing, now = source.context.currentTime
    gain.gain.cancelScheduledValues(now)
    gain.gain.setTargetAtTime(0, now, 0.03)
    source.stop(now + 0.2)
    playing = null
  }
  return {
    get on() { return playing !== null },
    start(rough: boolean) {
      stop()
      const ctx = audioContext()
      if (!ctx) return
      if (!noise) {
        noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate)
        const data = noise.getChannelData(0)
        for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1
      }
      const source = ctx.createBufferSource(), filter = ctx.createBiquadFilter(), gain = ctx.createGain()
      source.buffer = noise
      source.loop = true
      filter.type = 'bandpass'
      filter.frequency.value = rough ? 1300 : 5200
      filter.Q.value = 0.6
      gain.gain.setValueAtTime(0, ctx.currentTime)
      gain.gain.linearRampToValueAtTime(rough ? 0.05 : 0.035, ctx.currentTime + 0.05)
      source.connect(filter).connect(gain).connect(ctx.destination)
      source.start()
      playing = { source, gain }
    },
    stop,
  }
}
