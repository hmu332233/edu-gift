/**
 * 캡슐 언박싱 커스텀 효과음(public/sounds/*.mp3)을 Web Audio AudioBuffer로
 * 프리로드해 모바일(iOS Safari 포함)에서도 0ms 지연으로 재생한다.
 * 버퍼 로딩 전이거나 네트워크 오류 시 절제된 절차적 Web Audio 합성을 폴백으로 사용한다.
 */

type Cue = 'twist' | 'pop' | 'chime-win' | 'chime-fortune' | 'land'

const SOUND_URLS: Record<Cue, string> = {
  twist: '/sounds/twist.mp3',
  pop: '/sounds/pop.mp3',
  'chime-win': '/sounds/chime-win.mp3',
  'chime-fortune': '/sounds/chime-fortune.mp3',
  land: '/sounds/land.mp3',
}

let ctx: AudioContext | null = null
const rawCache: Partial<Record<Cue, Promise<ArrayBuffer>>> = {}
const buffers: Partial<Record<Cue, AudioBuffer>> = {}
const loading: Partial<Record<Cue, Promise<void>>> = {}

function getContext(): AudioContext | null {
  if (typeof window === 'undefined') return null
  const Ctor =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
  if (!Ctor) return null
  if (!ctx) {
    try {
      ctx = new Ctor()
    } catch {
      return null
    }
  }
  if (ctx.state === 'suspended') {
    void ctx.resume().catch(() => {})
  }
  return ctx
}

function fetchRaw(cue: Cue): Promise<ArrayBuffer> {
  if (!rawCache[cue]) {
    rawCache[cue] = fetch(SOUND_URLS[cue]).then((r) =>
      r.ok ? r.arrayBuffer() : Promise.reject(new Error(`HTTP ${r.status}`)),
    )
  }
  return rawCache[cue]!
}

function preload(c: AudioContext, cue: Cue) {
  if (buffers[cue] || loading[cue]) return
  loading[cue] = fetchRaw(cue)
    .then((ab) => c.decodeAudioData(ab.slice(0)))
    .then((buf) => {
      buffers[cue] = buf
    })
    .catch(() => {
      // 로드 실패 시 폴백 합성음을 사용한다.
    })
}

/** 화면 진입 시 MP3 바이트만 미리 받아두어 첫 탭부터 지연 없이 재생한다 */
export function prefetchSounds() {
  if (typeof window === 'undefined') return
  ;(Object.keys(SOUND_URLS) as Cue[]).forEach((cue) => {
    void fetchRaw(cue).catch(() => {})
  })
}

function playCue(c: AudioContext, cue: Cue, volume: number): boolean {
  const buf = buffers[cue]
  if (!buf) {
    preload(c, cue)
    return false
  }
  const src = c.createBufferSource()
  const gain = c.createGain()
  src.buffer = buf
  gain.gain.setValueAtTime(volume, c.currentTime)
  src.connect(gain)
  gain.connect(c.destination)
  src.start(c.currentTime)
  return true
}

/** 사용자 제스처 직후 오디오 컨텍스트 잠금을 해제하고 효과음을 디코딩한다 */
export function unlockSound() {
  const c = getContext()
  if (!c) return
  ;(Object.keys(SOUND_URLS) as Cue[]).forEach((cue) => preload(c, cue))
}

/** 확정 / 도전 캡슐 전환 시의 경쾌한 촉각 선택음 */
export function playSelect(choice: 'guaranteed' | 'chance') {
  const c = getContext()
  if (!c) return
  const now = c.currentTime
  const isChance = choice === 'chance'
  const freqs = isChance ? [587.33, 880] : [523.25]
  freqs.forEach((f, i) => {
    const t = now + i * 0.04
    const osc = c.createOscillator()
    const gain = c.createGain()
    osc.type = 'sine'
    osc.frequency.setValueAtTime(f, t)
    osc.frequency.exponentialRampToValueAtTime(f * 1.04, t + 0.09)
    gain.gain.setValueAtTime(0.0001, t)
    gain.gain.linearRampToValueAtTime(isChance ? 0.026 : 0.024, t + 0.008)
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.14)
    osc.connect(gain)
    gain.connect(c.destination)
    osc.start(t)
    osc.stop(t + 0.16)
  })
}

/** 캡슐이 비틀리며 압력이 차오르는 미세한 금속·유리 마찰음 */
export function playTwist() {
  const c = getContext()
  if (!c) return
  if (playCue(c, 'twist', 0.55)) return

  const now = c.currentTime
  const osc = c.createOscillator()
  const gain = c.createGain()
  const filter = c.createBiquadFilter()
  osc.type = 'sine'
  osc.frequency.setValueAtTime(190, now)
  osc.frequency.exponentialRampToValueAtTime(340, now + 0.36)
  filter.type = 'bandpass'
  filter.frequency.setValueAtTime(320, now)
  filter.Q.value = 3.5
  gain.gain.setValueAtTime(0.0001, now)
  gain.gain.linearRampToValueAtTime(0.022, now + 0.14)
  gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.38)
  osc.connect(filter)
  filter.connect(gain)
  gain.connect(c.destination)
  osc.start(now)
  osc.stop(now + 0.4)
}

/** 캡슐 뚜껑이 톡! 풀리는 탄력 있는 압력 해제음 */
export function playPop() {
  const c = getContext()
  if (!c) return
  if (playCue(c, 'pop', 0.65)) return

  const now = c.currentTime
  const body = c.createOscillator()
  const bodyGain = c.createGain()
  body.type = 'sine'
  body.frequency.setValueAtTime(175, now)
  body.frequency.exponentialRampToValueAtTime(520, now + 0.065)
  body.frequency.exponentialRampToValueAtTime(240, now + 0.16)
  bodyGain.gain.setValueAtTime(0.0001, now)
  bodyGain.gain.linearRampToValueAtTime(0.11, now + 0.012)
  bodyGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.19)
  body.connect(bodyGain)
  bodyGain.connect(c.destination)
  body.start(now)
  body.stop(now + 0.21)
}

/** 카드가 180° 뒤집히며 드러나는 순간의 당첨 / 연말 예언 차임 */
export function playFlip(isWin = true) {
  const c = getContext()
  if (!c) return
  if (playCue(c, isWin ? 'chime-win' : 'chime-fortune', isWin ? 0.68 : 0.64)) return

  const now = c.currentTime
  const notes = isWin ? [523.25, 659.25, 783.99, 987.77, 1174.66] : [440, 554.37, 659.25]
  notes.forEach((freq, i) => {
    const start = now + i * 0.036
    const osc = c.createOscillator()
    const gain = c.createGain()
    osc.type = i % 2 === 0 ? 'sine' : 'triangle'
    osc.frequency.setValueAtTime(freq, start)
    const peak = isWin ? 0.032 / (1 + i * 0.18) : 0.024 / (1 + i * 0.2)
    gain.gain.setValueAtTime(0.0001, start)
    gain.gain.linearRampToValueAtTime(peak, start + 0.018)
    gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.72)
    osc.connect(gain)
    gain.connect(c.destination)
    osc.start(start)
    osc.stop(start + 0.75)
  })
}

/** 카드가 정확히 안착할 때의 작은 세라믹 착지 탭 */
export function playLand() {
  const c = getContext()
  if (!c) return
  if (playCue(c, 'land', 0.45)) return

  const now = c.currentTime
  const osc = c.createOscillator()
  const gain = c.createGain()
  osc.type = 'sine'
  osc.frequency.setValueAtTime(280, now)
  osc.frequency.exponentialRampToValueAtTime(140, now + 0.08)
  gain.gain.setValueAtTime(0.0001, now)
  gain.gain.linearRampToValueAtTime(0.024, now + 0.008)
  gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.095)
  osc.connect(gain)
  gain.connect(c.destination)
  osc.start(now)
  osc.stop(now + 0.11)
}
