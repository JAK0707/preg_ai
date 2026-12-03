// ---------------------------------------------------------------------------
// SIMULATED 3-channel EHG source (demo mode only).
//
// The backend does not yet stream three synchronized EHG channels to the
// frontend, so the multi-channel views are driven by this deterministic
// generator. Every view that consumes it is labelled "Simulated". Analytics
// (FFT, SNR, correlation, contraction detection…) are computed for real on
// the generated samples, so swapping this source for a live stream later
// requires no change to the charts.
// ---------------------------------------------------------------------------

export const FS = 20 // Hz
export const CHANNEL_IDS = ['ch1', 'ch2', 'ch3'] as const
export type ChannelId = (typeof CHANNEL_IDS)[number]

export const CHANNEL_COLORS: Record<ChannelId, string> = {
  ch1: '#22E1F0',
  ch2: '#2DD4BF',
  ch3: '#A78BFA',
}

interface Profile {
  gain: number
  lag: number
  noise: number
  drift: number
  artifactProb: number
}

const PROFILES: Record<ChannelId, Profile> = {
  ch1: { gain: 1.0, lag: 0, noise: 0.05, drift: 0.07, artifactProb: 0.1 },
  ch2: { gain: 0.85, lag: 0.7, noise: 0.07, drift: 0.09, artifactProb: 0.15 },
  ch3: { gain: 0.7, lag: 1.3, noise: 0.2, drift: 0.16, artifactProb: 0.5 },
}

const frac = (x: number) => x - Math.floor(x)
const rnd = (a: number, b: number) => frac(Math.sin(a * 12.9898 + b * 78.233) * 43758.5453)

// Time-compressed "contraction" cycle so a 30–120 s window shows activity.
const PERIOD = 38
function envelope(t: number): number {
  const k = Math.floor(t / PERIOD)
  const ph = t - k * PERIOD
  const start = 5 + rnd(k, 1) * 5
  const dur = 14 + rnd(k, 2) * 6
  const amp = 0.7 + 0.5 * rnd(k, 3)
  if (ph < start || ph > start + dur) return 0.06
  const x = (ph - start) / dur
  return 0.06 + amp * Math.sin(Math.PI * x) ** 2
}

export function sampleChannel(ch: ChannelId, t: number): { raw: number; filtered: number } {
  const idx = CHANNEL_IDS.indexOf(ch)
  const p = PROFILES[ch]
  const tt = t - p.lag
  const f0 = 0.55 + 0.2 * Math.sin(tt * 0.05)
  const filtered =
    p.gain * envelope(tt) * (0.75 * Math.sin(2 * Math.PI * f0 * tt) + 0.25 * Math.sin(2 * Math.PI * 1.3 * tt + 1))
  const drift = p.drift * Math.sin(2 * Math.PI * 0.03 * t + idx) + 0.5 * p.drift * Math.sin(2 * Math.PI * 0.011 * t + idx * 2)
  const n = Math.floor(t * FS)
  const hf = p.noise * (rnd(n, idx + 1) * 2 - 1)
  // Occasional short motion-artifact spike (≈0.3 s wide).
  const slot = Math.floor(t / 23)
  let artifact = 0
  if (rnd(slot, idx + 11) < p.artifactProb) {
    const t0 = slot * 23 + 4 + rnd(slot, idx + 21) * 14
    artifact = 1.4 * Math.exp(-(((t - t0) / 0.18) ** 2)) * (rnd(slot, idx + 31) > 0.5 ? 1 : -1)
  }
  return { raw: filtered + drift + hf + artifact, filtered }
}

// ---- 24-hour overview (simulated, 10-minute bins) -------------------------
export interface TimelineBin {
  label: string
  hour: number
  activity: number // uterine activity index (a.u.)
  contractions: number // per 10 min (simulated)
  quality: number // signal quality 0-100
}

export function generate24hTimeline(): TimelineBin[] {
  const day = Math.floor(Date.now() / 86_400_000)
  return Array.from({ length: 144 }, (_, i) => {
    const hour = i / 6
    const circadian = 0.5 + 0.5 * Math.cos(((hour - 23) / 24) * 2 * Math.PI) // peaks late evening
    const activity = 0.12 + 0.55 * circadian * (0.7 + 0.6 * rnd(i, day)) + 0.05 * rnd(i, day + 1)
    const contractions = Math.max(0, Math.round(activity * 4 + (rnd(i, day + 2) - 0.5) * 2))
    const quality = clamp01(0.9 - 0.25 * rnd(Math.floor(i / 5), day + 3) - 0.1 * rnd(i, day + 4)) * 100
    const h = Math.floor(hour)
    const m = (i % 6) * 10
    return {
      label: `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`,
      hour,
      activity: Number(activity.toFixed(3)),
      contractions,
      quality: Math.round(quality),
    }
  })
}
const clamp01 = (v: number) => Math.min(1, Math.max(0, v))
