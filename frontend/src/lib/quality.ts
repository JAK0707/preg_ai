import { clamp, detectContractions, mean, movingAverage, rmsEnvelope, std, variance, welch, xcorrPeak, median, type Contraction } from './dsp'
import { CHANNEL_IDS, FS, type ChannelId } from '@/services/mock/mockChannels'

export interface ChannelData {
  raw: number[]
  filtered: number[]
}
export type MultiChannelData = Record<ChannelId, ChannelData>

export type QualityStatus = 'good' | 'fair' | 'poor'
export const statusOf = (score: number): QualityStatus => (score >= 75 ? 'good' : score >= 50 ? 'fair' : 'poor')

export const AXES = ['SNR', 'Electrode contact', 'Baseline stability', 'Artifact-free', 'Channel coherence'] as const

export interface ChannelQuality {
  id: ChannelId
  snrDb: number
  rmsVal: number
  axes: number[] // same order as AXES, 0-100
  overall: number
  status: QualityStatus
  contact: number
  contactStatus: QualityStatus
  /** Share of 1-second windows by class. */
  windows: { clean: number; noisy: number; artifact: number }
}

export interface QualityResult {
  channels: ChannelQuality[]
  overallAxes: number[]
  overall: number
  corr: { r: number; lagSec: number }[][]
}

function snrDb(raw: number[], filtered: number[]): number {
  const noise = raw.map((v, i) => v - filtered[i])
  const sp = variance(filtered)
  const np = variance(noise)
  return np > 0 ? 10 * Math.log10(Math.max(sp, 1e-9) / np) : 40
}

/** Robust white-noise σ estimate from the trimmed second difference (ignores artifact spikes). */
function highFreqNoise(x: number[]): number {
  const d2: number[] = []
  for (let i = 2; i < x.length; i++) d2.push((x[i] - 2 * x[i - 1] + x[i - 2]) ** 2)
  d2.sort((a, b) => a - b)
  const keep = d2.slice(0, Math.max(1, Math.floor(d2.length * 0.9)))
  return Math.sqrt(mean(keep) / 6)
}

export function hfRatio(raw: number[]): number {
  const { freq, power } = welch(raw, FS, 64)
  let hi = 0
  let tot = 0
  for (let k = 1; k < freq.length; k++) {
    tot += power[k]
    if (freq[k] > 3) hi += power[k]
  }
  return tot > 0 ? hi / tot : 0
}

function classifyWindows(raw: number[]) {
  const diffs = raw.slice(1).map((v, i) => Math.abs(v - raw[i]))
  const med = median(diffs) || 1e-6
  const n = Math.floor(raw.length / FS)
  let artifact = 0
  let noisy = 0
  for (let w = 0; w < n; w++) {
    const seg = diffs.slice(w * FS, (w + 1) * FS)
    const mx = Math.max(...seg)
    if (mx > 12 * med && mx > 0.35) artifact++
    else if (mean(seg) > 0.09) noisy++
  }
  const total = Math.max(n, 1)
  return { artifact: artifact / total, noisy: noisy / total, clean: 1 - (artifact + noisy) / total }
}

export function computeQuality(data: MultiChannelData): QualityResult {
  const filteredEnv = CHANNEL_IDS.map((id) => rmsEnvelope(data[id].filtered, FS * 2))
  const maxLag = FS * 3

  const corr = CHANNEL_IDS.map((_, i) =>
    CHANNEL_IDS.map((__, j) => (i === j ? { r: 1, lagSec: 0 } : { r: 0, lagSec: 0 })),
  )
  for (let i = 0; i < CHANNEL_IDS.length; i++) {
    for (let j = i + 1; j < CHANNEL_IDS.length; j++) {
      const { r, lag } = xcorrPeak(filteredEnv[i], filteredEnv[j], maxLag)
      corr[i][j] = { r: Math.abs(r), lagSec: lag / FS }
      corr[j][i] = { r: Math.abs(r), lagSec: -lag / FS }
    }
  }

  const channels: ChannelQuality[] = CHANNEL_IDS.map((id, i) => {
    const { raw, filtered } = data[id]
    const snr = snrDb(raw, filtered)
    const contact = clamp(100 * (1 - highFreqNoise(raw) / 0.2))
    const drift = std(movingAverage(raw, FS * 5).slice(FS * 5))
    const baseline = clamp(100 * Math.exp(-drift / 0.2))
    const windows = classifyWindows(raw)
    const artifactScore = clamp(100 * (1 - windows.artifact * 2.5))
    const others = CHANNEL_IDS.map((_, j) => (j === i ? null : corr[i][j].r)).filter((v): v is number => v !== null)
    const coherence = clamp(mean(others) * 100)
    const snrScore = clamp(((snr + 3) / 27) * 100)
    const axes = [snrScore, contact, baseline, artifactScore, coherence]
    const overall = mean(axes)
    return {
      id,
      snrDb: snr,
      rmsVal: Math.sqrt(variance(filtered)),
      axes,
      overall,
      status: statusOf(overall),
      contact,
      contactStatus: statusOf(contact),
      windows,
    }
  })

  const overallAxes = AXES.map((_, a) => mean(channels.map((c) => c.axes[a])))
  return { channels, overallAxes, overall: mean(overallAxes), corr }
}

export interface ActivityAnalysis {
  times: number[]
  envelope: number[]
  contractions: Contraction[]
  meanDurationSec: number
  meanIntervalSec: number | null
  per10min: number
  peakIntensity: number
}

/** Uterine-activity envelope = mean RMS envelope of the filtered channels. */
export function computeActivity(data: MultiChannelData, t0 = 0): ActivityAnalysis {
  const envs = CHANNEL_IDS.map((id) => rmsEnvelope(data[id].filtered, FS * 3))
  const n = envs[0].length
  const envelope = Array.from({ length: n }, (_, i) => mean(envs.map((e) => e[i])))
  const times = Array.from({ length: n }, (_, i) => t0 + i / FS)
  const contractions = detectContractions(envelope, times)
  const meanDurationSec = contractions.length ? mean(contractions.map((c) => c.durationSec)) : 0
  const starts = contractions.map((c) => c.startSec)
  const meanIntervalSec = starts.length > 1 ? mean(starts.slice(1).map((s, i) => s - starts[i])) : null
  const windowSec = n / FS
  return {
    times,
    envelope,
    contractions,
    meanDurationSec,
    meanIntervalSec,
    per10min: windowSec > 0 ? (contractions.length / windowSec) * 600 : 0,
    peakIntensity: envelope.length ? Math.max(...envelope) : 0,
  }
}
