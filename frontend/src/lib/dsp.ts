// Small, dependency-free DSP helpers used by the signal views. Everything
// here is real computation on whatever samples it is given.

export function mean(x: ArrayLike<number>): number {
  let s = 0
  for (let i = 0; i < x.length; i++) s += x[i]
  return x.length ? s / x.length : 0
}
export function variance(x: ArrayLike<number>): number {
  const m = mean(x)
  let s = 0
  for (let i = 0; i < x.length; i++) s += (x[i] - m) ** 2
  return x.length ? s / x.length : 0
}
export const std = (x: ArrayLike<number>) => Math.sqrt(variance(x))
export function rms(x: ArrayLike<number>): number {
  let s = 0
  for (let i = 0; i < x.length; i++) s += x[i] * x[i]
  return x.length ? Math.sqrt(s / x.length) : 0
}
export const clamp = (v: number, lo = 0, hi = 100) => Math.min(hi, Math.max(lo, v))

export function median(x: ArrayLike<number>): number {
  const a = Array.from(x).sort((p, q) => p - q)
  return a.length ? a[Math.floor(a.length / 2)] : 0
}

export function movingAverage(x: ArrayLike<number>, n: number): number[] {
  const out = new Array<number>(x.length)
  let acc = 0
  for (let i = 0; i < x.length; i++) {
    acc += x[i]
    if (i >= n) acc -= x[i - n]
    out[i] = acc / Math.min(i + 1, n)
  }
  return out
}

/** Sliding RMS envelope (window in samples). */
export function rmsEnvelope(x: ArrayLike<number>, n: number): number[] {
  const sq = new Array<number>(x.length)
  for (let i = 0; i < x.length; i++) sq[i] = x[i] * x[i]
  return movingAverage(sq, n).map(Math.sqrt)
}

/** In-place radix-2 FFT. Length must be a power of two. */
export function fft(re: Float64Array, im: Float64Array): void {
  const n = re.length
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1
    for (; j & bit; bit >>= 1) j ^= bit
    j ^= bit
    if (i < j) {
      ;[re[i], re[j]] = [re[j], re[i]]
      ;[im[i], im[j]] = [im[j], im[i]]
    }
  }
  for (let len = 2; len <= n; len <<= 1) {
    const ang = (-2 * Math.PI) / len
    const wr = Math.cos(ang)
    const wi = Math.sin(ang)
    for (let i = 0; i < n; i += len) {
      let cr = 1
      let ci = 0
      for (let k = 0; k < len / 2; k++) {
        const a = i + k
        const b = a + len / 2
        const tr = re[b] * cr - im[b] * ci
        const ti = re[b] * ci + im[b] * cr
        re[b] = re[a] - tr
        im[b] = im[a] - ti
        re[a] += tr
        im[a] += ti
        const ncr = cr * wr - ci * wi
        ci = cr * wi + ci * wr
        cr = ncr
      }
    }
  }
}

const hannCache = new Map<number, Float64Array>()
function hann(n: number): Float64Array {
  let w = hannCache.get(n)
  if (!w) {
    w = new Float64Array(n)
    for (let i = 0; i < n; i++) w[i] = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / (n - 1))
    hannCache.set(n, w)
  }
  return w
}

/** Power spectrum (linear) of one segment: mean removed, Hann windowed. */
function segmentPower(seg: ArrayLike<number>, nfft: number): Float64Array {
  const re = new Float64Array(nfft)
  const im = new Float64Array(nfft)
  const w = hann(nfft)
  const m = mean(seg)
  let wss = 0
  for (let i = 0; i < nfft; i++) {
    re[i] = ((seg[i] ?? m) - m) * w[i]
    wss += w[i] * w[i]
  }
  fft(re, im)
  const out = new Float64Array(nfft / 2)
  for (let k = 0; k < nfft / 2; k++) out[k] = (re[k] * re[k] + im[k] * im[k]) / wss
  return out
}

export function freqAxis(fs: number, nfft: number): number[] {
  return Array.from({ length: nfft / 2 }, (_, k) => (k * fs) / nfft)
}

/** Welch PSD estimate (50% overlap). Returns linear power per bin. */
export function welch(x: ArrayLike<number>, fs: number, nfft = 128): { freq: number[]; power: number[] } {
  const hop = nfft / 2
  const acc = new Float64Array(nfft / 2)
  let count = 0
  for (let s = 0; s + nfft <= x.length; s += hop) {
    const seg = Array.prototype.slice.call(x, s, s + nfft) as number[]
    const p = segmentPower(seg, nfft)
    for (let k = 0; k < acc.length; k++) acc[k] += p[k]
    count++
  }
  return { freq: freqAxis(fs, nfft), power: Array.from(acc, (v) => (count ? v / count : 0)) }
}

export const toDb = (p: number) => 10 * Math.log10(Math.max(p, 1e-12))

/** Short-time Fourier transform in dB: z[timeIndex][freqIndex]. */
export function stft(x: ArrayLike<number>, fs: number, nfft = 128, hop = 8) {
  const z: number[][] = []
  const times: number[] = []
  for (let s = 0; s + nfft <= x.length; s += hop) {
    const seg = Array.prototype.slice.call(x, s, s + nfft) as number[]
    z.push(Array.from(segmentPower(seg, nfft), toDb))
    times.push((s + nfft / 2) / fs)
  }
  return { z, times, freq: freqAxis(fs, nfft) }
}

export function pearson(a: ArrayLike<number>, b: ArrayLike<number>): number {
  const n = Math.min(a.length, b.length)
  if (n < 2) return 0
  const ma = mean(a)
  const mb = mean(b)
  let sab = 0
  let saa = 0
  let sbb = 0
  for (let i = 0; i < n; i++) {
    const da = a[i] - ma
    const db = b[i] - mb
    sab += da * db
    saa += da * da
    sbb += db * db
  }
  const d = Math.sqrt(saa * sbb)
  return d > 0 ? sab / d : 0
}

/** Peak absolute normalized cross-correlation within ±maxLag samples. */
export function xcorrPeak(a: ArrayLike<number>, b: ArrayLike<number>, maxLag: number) {
  const n = Math.min(a.length, b.length)
  const ma = mean(a)
  const mb = mean(b)
  let saa = 0
  let sbb = 0
  for (let i = 0; i < n; i++) {
    saa += (a[i] - ma) ** 2
    sbb += (b[i] - mb) ** 2
  }
  const denom = Math.sqrt(saa * sbb)
  if (denom === 0) return { r: 0, lag: 0 }
  let best = 0
  let bestLag = 0
  for (let lag = -maxLag; lag <= maxLag; lag += 2) {
    let s = 0
    for (let i = Math.max(0, -lag); i < Math.min(n, n - lag); i++) s += (a[i] - ma) * (b[i + lag] - mb)
    const r = s / denom
    if (Math.abs(r) > Math.abs(best)) {
      best = r
      bestLag = lag
    }
  }
  return { r: best, lag: bestLag }
}

export interface Contraction {
  startSec: number
  endSec: number
  durationSec: number
  peak: number
}

/** Threshold-based contraction detection on an activity envelope. */
export function detectContractions(env: number[], times: number[], minDurSec = 5): Contraction[] {
  if (env.length < 4) return []
  const peak = Math.max(...env)
  const thr = Math.max(0.4 * peak, 0.12)
  const out: Contraction[] = []
  let start = -1
  for (let i = 0; i <= env.length; i++) {
    const on = i < env.length && env[i] >= thr
    if (on && start < 0) start = i
    if (!on && start >= 0) {
      const dur = times[i - 1] - times[start]
      if (dur >= minDurSec) {
        out.push({ startSec: times[start], endSec: times[i - 1], durationSec: dur, peak: Math.max(...env.slice(start, i)) })
      }
      start = -1
    }
  }
  return out
}
