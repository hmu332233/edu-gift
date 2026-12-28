let muted = false
let ctx: AudioContext | null = null
let output: GainNode
let air: AudioBuffer

function getCtx(): AudioContext | null {
  if (muted || typeof window === 'undefined') return null
  if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return null
  if (!ctx) {
    const AC =
      window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
    if (!AC) return null
    try {
      ctx = new AC()
      const limiter = ctx.createDynamicsCompressor()
      limiter.threshold.value = -13
      limiter.knee.value = 8
      limiter.ratio.value = 6
      limiter.attack.value = 0.003
      limiter.release.value = 0.14
      output = ctx.createGain()
      output.connect(limiter).connect(ctx.destination)
      air = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * 0.32), ctx.sampleRate)
      const data = air.getChannelData(0)
      for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1
    } catch {
      ctx = null
      return null
    }
  }
  if (ctx.state === 'suspended') {
    void ctx.resume().catch(() => undefined)
  }
  return ctx
}

export function isSoundMuted(): boolean {
  return muted
}

export function toggleSoundMuted(): boolean {
  muted = !muted
  if (ctx) output.gain.setTargetAtTime(muted ? 0 : 1, ctx.currentTime, 0.006)
  return muted
}

function envelope(ac: AudioContext, start: number, duration: number, peak: number, attack = 0.004) {
  const amp = ac.createGain()
  amp.gain.setValueAtTime(0, start)
  amp.gain.linearRampToValueAtTime(peak, start + attack)
  amp.gain.exponentialRampToValueAtTime(0.0001, start + duration)
  amp.connect(output)
  return amp
}

function tone(ac: AudioContext, start: number, duration: number, peak: number, hz: number, end = hz) {
  const osc = ac.createOscillator()
  osc.frequency.setValueAtTime(hz, start)
  if (end !== hz) osc.frequency.exponentialRampToValueAtTime(end, start + duration * 0.76)
  osc.connect(envelope(ac, start, duration, peak))
  osc.start(start)
  osc.stop(start + duration)
}

// Band-limited air for the cork transient and the longer fizz behind it.
function hiss(ac: AudioContext, start: number, duration: number, peak: number, hz: number) {
  const noise = ac.createBufferSource()
  noise.buffer = air
  const filter = ac.createBiquadFilter()
  filter.type = 'bandpass'
  filter.frequency.setValueAtTime(hz, start)
  filter.frequency.exponentialRampToValueAtTime(hz * 0.46, start + duration)
  noise.connect(filter).connect(envelope(ac, start, duration, peak, 0.002))
  noise.start(start, 0, duration)
}

function mallet(ac: AudioContext, start: number, hz: number, level: number) {
  tone(ac, start, 0.48, level, hz)
  tone(ac, start, 0.085, level * 0.24, hz * 4.01)
  tone(ac, start + 0.008, 0.68, level * 0.17, hz * 2.013)
  tone(ac, start + 0.111, 0.37, level * 0.085, hz * 0.998)
}

export function playTap(level: 1 | 2) {
  const ac = getCtx()
  if (!ac) return
  const t = ac.currentTime
  const base = level === 1 ? 310 : 415
  tone(ac, t, 0.105, 0.19, 187, 62)
  tone(ac, t, 0.115, 0.16, base * 0.7, base * 1.82)
  tone(ac, t + 0.063, 0.14, 0.105, base * 1.84, base * 1.4)
  hiss(ac, t, 0.043, 0.075, 1800)
}

export function playSparkle(combo = 0) {
  const ac = getCtx()
  if (!ac) return
  const t = ac.currentTime
  const hz = [392, 440, 493.88, 587.33, 659.25, 784, 880, 987.77][combo % 8] ?? 392
  tone(ac, t, 0.094, 0.115, hz * 0.46, hz)
  mallet(ac, t + 0.022, hz * 1.5, 0.097)
}
