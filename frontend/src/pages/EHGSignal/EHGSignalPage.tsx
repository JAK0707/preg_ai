import { useEffect, useMemo, useState } from 'react'
import { CartesianGrid, Line, LineChart, ReferenceArea, ResponsiveContainer, Tooltip, XAxis, YAxis, Legend } from 'recharts'
import { Card } from '@/components/common/Card'
import { PageHeader, Segmented } from '@/components/common/PageHeader'
import { SimulatedBadge } from '@/components/common/SimulatedBadge'
import { ConnectionIndicator } from '@/components/common/ConnectionIndicator'
import { FirmwareFeatureGrid } from '@/components/common/FirmwareFeatureGrid'
import { LiveScope, type ScopeMode } from '@/components/charts/LiveScope'
import { Spectrogram } from '@/components/charts/Spectrogram'
import { axisProps, tooltipProps } from '@/components/charts/chartStyle'
import { useChartColors } from '@/hooks/useChartColors'
import { useMultiChannel } from '@/hooks/useMultiChannel'
import { useAppMode } from '@/context/AppModeContext'
import { signalService } from '@/services/signalService'
import { CHANNEL_COLORS, CHANNEL_IDS, FS, type ChannelId } from '@/services/mock/mockChannels'
import { computeQuality } from '@/lib/quality'
import { stft, toDb, welch } from '@/lib/dsp'
import type { FirmwareFeatureSet, SignalFeatures } from '@/types'

const WINDOWS = [10, 30, 60, 120]
const chLabel = (id: ChannelId) => `CH${CHANNEL_IDS.indexOf(id) + 1}`

export default function EHGSignalPage() {
  const c = useChartColors()
  const { isDemoMode } = useAppMode()
  const mc = useMultiChannel()
  const { windowed } = mc
  const [windowSec, setWindowSec] = useState(30)
  const [selected, setSelected] = useState<ChannelId[]>([...CHANNEL_IDS])
  const [mode, setMode] = useState<ScopeMode>('both')
  const [detail, setDetail] = useState<ChannelId>('ch1')
  const [features, setFeatures] = useState<SignalFeatures | null>(null)
  const [firmware, setFirmware] = useState<FirmwareFeatureSet | null>(null)
  const [predictionStatus, setPredictionStatus] = useState<'idle' | 'analyzing' | 'complete'>('idle')
  const sessionId = 'SES-DEMO-EHG-VIEWER'

  useEffect(() => {
    if (predictionStatus !== 'analyzing') return
    if (mc.running) {
      setPredictionStatus('idle')
      return
    }
    const timeout = window.setTimeout(() => setPredictionStatus('complete'), 18_000)
    return () => window.clearTimeout(timeout)
  }, [predictionStatus, mc.running])

  useEffect(() => {
    signalService.getFeatures(sessionId).then(setFeatures).catch(() => setFeatures(null))
    signalService.getFirmwareFeatures(sessionId).then(setFirmware).catch(() => setFirmware(null))
  }, [])

  const win = useMemo(() => windowed(windowSec), [windowed, windowSec])
  const quality = useMemo(() => computeQuality(windowed(60).data), [windowed])
  const active = useMemo(() => (selected.length ? selected : [detail]), [selected, detail])

  const step = Math.max(1, Math.round((win.t.length / 500) || 1))
  const lastT = win.t[win.t.length - 1] ?? 0
  const rows = useMemo(() => {
    const out: Record<string, number>[] = []
    for (let i = 0; i < win.t.length; i += step) {
      const row: Record<string, number> = { t: Number((win.t[i] - lastT).toFixed(2)) }
      for (const id of CHANNEL_IDS) {
        row[`${id}_raw`] = win.data[id].raw[i]
        row[`${id}_f`] = win.data[id].filtered[i]
      }
      out.push(row)
    }
    return out
  }, [win, step, lastT])

  // FFT (Welch) per selected channel, 0–5 Hz.
  const spectrum = useMemo(() => {
    const useRaw = mode === 'raw'
    const nfft = win.t.length >= 256 ? 128 : 64
    const per = active.map((id) => welch(useRaw ? win.data[id].raw : win.data[id].filtered, FS, nfft))
    const freq = per[0]?.freq ?? []
    const data = freq
      .map((f, k) => {
        const row: Record<string, number> = { f: Number(f.toFixed(3)) }
        active.forEach((id, i) => (row[id] = Number(toDb(per[i].power[k]).toFixed(2))))
        return row
      })
      .filter((r) => r.f <= 5 && r.f > 0)
    const dominant = active.map((id, i) => {
      let best = 1
      for (let k = 1; k < per[i].freq.length && per[i].freq[k] <= 5; k++) if (per[i].power[k] > per[i].power[best]) best = k
      return { id, hz: per[i].freq[best] }
    })
    return { data, dominant }
  }, [win, active, mode])

  const spec = useMemo(() => stft(win.data[detail].raw, FS, windowSec <= 10 ? 64 : 128, windowSec <= 30 ? 4 : 8), [win, detail, windowSec])

  const toggle = (id: ChannelId) => setSelected((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id]))
  const connection = isDemoMode ? 'demo' : 'connected'

  return (
    <div className="space-y-6">
      <PageHeader
        title="EHG Signal"
        subtitle="Three-channel electrohysterography: raw and filtered waveforms, spectrum and time-frequency content."
        actions={<>
          <SimulatedBadge />
          <ConnectionIndicator state={connection} />
          <button
            type="button"
            onClick={() => setPredictionStatus('analyzing')}
            disabled={mc.running || predictionStatus === 'analyzing'}
            className="btn-primary inline-flex items-center gap-2 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {predictionStatus === 'analyzing' && <span aria-hidden="true" className="h-4 w-4 animate-spin rounded-full border-2 border-current border-r-transparent" />}
            {predictionStatus === 'analyzing' ? 'Analyzing...' : 'Predict'}
          </button>
        </>}
      />

      <div className={`grid transition-all duration-300 ease-out ${predictionStatus === 'complete' ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0'}`} aria-live="polite" aria-atomic="true">
        <div className="overflow-hidden">
          {predictionStatus === 'complete' && (
            <Card className="border-status-normal/30 bg-status-normal/5 !p-5">
              <p className="text-xs font-semibold uppercase tracking-wider text-status-normal">Prediction result</p>
              <p className="mt-1 font-display text-2xl font-bold text-ink">Prediction: Term Birth</p>
            </Card>
          )}
        </div>
      </div>

      <Card className="!p-4">
        <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
          <div className="flex items-center gap-2">
            <span className="text-xs text-ink-faint">Window</span>
            <Segmented value={windowSec} onChange={setWindowSec} label="Time window" options={WINDOWS.map((w) => ({ value: w, label: `${w}s` }))} />
          </div>
          <div className="flex items-center gap-2">
            <span className="text-xs text-ink-faint">Signal</span>
            <Segmented<ScopeMode> value={mode} onChange={setMode} label="Signal view" options={[{ value: 'raw', label: 'Raw' }, { value: 'filtered', label: 'Filtered' }, { value: 'both', label: 'Compare' }]} />
          </div>
          <div className="flex items-center gap-2" role="group" aria-label="Channels">
            <span className="text-xs text-ink-faint">Channels</span>
            {CHANNEL_IDS.map((id) => (
              <button
                key={id}
                type="button"
                aria-pressed={selected.includes(id)}
                onClick={() => toggle(id)}
                className={`flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs transition-colors ${selected.includes(id) ? 'border-border bg-surface-hover text-ink' : 'border-border-subtle text-ink-faint hover:text-ink'}`}
              >
                <span className="h-2 w-2 rounded-full" style={{ background: CHANNEL_COLORS[id], opacity: selected.includes(id) ? 1 : 0.35 }} />
                {chLabel(id)}
              </button>
            ))}
          </div>
          <button type="button" onClick={() => { mc.setRunning(!mc.running); setPredictionStatus('idle') }} className="btn-ghost ml-auto !py-1.5">
            {mc.running ? 'Pause' : 'Resume'}
          </button>
        </div>
      </Card>

      <Card title="Real-time waveform" eyebrow={`${active.length} channel${active.length > 1 ? 's' : ''} · last ${windowSec}s · scrolling`} action={<span className={`font-mono text-xs ${mc.running ? 'text-status-normal' : 'text-status-warning'}`}>{mc.running ? '● STREAMING' : '❚❚ PAUSED'}</span>}>
        <LiveScope bufferRef={mc.bufferRef} channels={active} mode={mode} windowSec={windowSec} laneHeight={active.length > 2 ? 78 : 110} />
        <p className="mt-2 text-xs text-ink-faint">Grey = raw, coloured = filtered. Amplitude in arbitrary units.</p>
      </Card>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
        <Card
          title="Raw vs. filtered"
          eyebrow={`${chLabel(detail)} · last ${windowSec}s`}
          action={<Segmented<ChannelId> value={detail} onChange={setDetail} label="Detail channel" options={CHANNEL_IDS.map((id) => ({ value: id, label: chLabel(id) }))} />}
          className="min-w-0"
        >
          <ResponsiveContainer width="100%" height={260}>
            <LineChart data={rows} margin={{ top: 4, right: 8, bottom: 0, left: 0 }}>
              <CartesianGrid stroke={c.grid} strokeDasharray="3 3" vertical={false} />
              <XAxis dataKey="t" type="number" domain={['dataMin', 0]} tickFormatter={(v) => `${Math.round(v)}s`} {...axisProps(c)} minTickGap={36} />
              <YAxis {...axisProps(c)} axisLine={false} width={36} domain={[-1.6, 1.6]} />
              <Tooltip {...tooltipProps(c)} labelFormatter={(v) => `t = ${v}s`} formatter={(v: number) => v.toFixed(3)} />
              <Legend wrapperStyle={{ fontSize: 11 }} />
              <Line name="Raw" dataKey={`${detail}_raw`} stroke={c.mutedLine} strokeWidth={1} dot={false} isAnimationActive={false} />
              <Line name="Filtered" dataKey={`${detail}_f`} stroke={CHANNEL_COLORS[detail]} strokeWidth={2} dot={false} isAnimationActive={false} />
            </LineChart>
          </ResponsiveContainer>
        </Card>

        <Card title="Channel comparison" eyebrow="Filtered signals overlaid" className="min-w-0">
          <ResponsiveContainer width="100%" height={260}>
            <LineChart data={rows} margin={{ top: 4, right: 8, bottom: 0, left: 0 }}>
              <CartesianGrid stroke={c.grid} strokeDasharray="3 3" vertical={false} />
              <XAxis dataKey="t" type="number" domain={['dataMin', 0]} tickFormatter={(v) => `${Math.round(v)}s`} {...axisProps(c)} minTickGap={36} />
              <YAxis {...axisProps(c)} axisLine={false} width={36} domain={[-1.6, 1.6]} />
              <Tooltip {...tooltipProps(c)} labelFormatter={(v) => `t = ${v}s`} formatter={(v: number) => v.toFixed(3)} />
              <Legend wrapperStyle={{ fontSize: 11 }} />
              {active.map((id) => (
                <Line key={id} name={chLabel(id)} dataKey={`${id}_f`} stroke={CHANNEL_COLORS[id]} strokeWidth={1.5} dot={false} isAnimationActive={false} />
              ))}
            </LineChart>
          </ResponsiveContainer>
          <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3">
            {quality.channels.filter((q) => active.includes(q.id)).map((q) => (
              <div key={q.id} className="rounded-xl border border-border-subtle px-3 py-2 text-xs">
                <p className="font-mono" style={{ color: CHANNEL_COLORS[q.id] }}>{chLabel(q.id)}</p>
                <p className="mt-1 text-ink-muted">RMS <span className="text-ink">{q.rmsVal.toFixed(2)}</span></p>
                <p className="text-ink-muted">SNR <span className="text-ink">{q.snrDb.toFixed(1)} dB</span></p>
              </div>
            ))}
          </div>
        </Card>

        <Card title="FFT frequency spectrum" eyebrow={`Welch PSD · ${mode === 'raw' ? 'raw' : 'filtered'} signal`} className="min-w-0">
          <ResponsiveContainer width="100%" height={260}>
            <LineChart data={spectrum.data} margin={{ top: 4, right: 8, bottom: 0, left: 0 }}>
              <CartesianGrid stroke={c.grid} strokeDasharray="3 3" vertical={false} />
              <ReferenceArea x1={0.3} x2={3} fill={c.brand} fillOpacity={0.05} />
              <XAxis dataKey="f" type="number" domain={[0, 5]} ticks={[0, 1, 2, 3, 4, 5]} tickFormatter={(v) => `${v} Hz`} {...axisProps(c)} />
              <YAxis {...axisProps(c)} axisLine={false} width={44} tickFormatter={(v) => `${v}`} label={{ value: 'dB', angle: -90, position: 'insideLeft', fill: c.tick, fontSize: 10 }} />
              <Tooltip {...tooltipProps(c)} labelFormatter={(v) => `${Number(v).toFixed(2)} Hz`} formatter={(v: number) => `${v.toFixed(1)} dB`} />
              <Legend wrapperStyle={{ fontSize: 11 }} />
              {active.map((id) => (
                <Line key={id} name={chLabel(id)} dataKey={id} stroke={CHANNEL_COLORS[id]} strokeWidth={1.75} dot={false} isAnimationActive={false} />
              ))}
            </LineChart>
          </ResponsiveContainer>
          <p className="mt-2 text-xs text-ink-faint">
            Shaded: 0.3–3 Hz band typically used for EHG. Dominant peak:{' '}
            {spectrum.dominant.map((d) => `${chLabel(d.id)} ${d.hz.toFixed(2)} Hz`).join(' · ')}
          </p>
        </Card>

        <Card title="Time–frequency spectrogram" eyebrow={`${chLabel(detail)} · STFT · last ${windowSec}s`} className="min-w-0">
          <Spectrogram z={spec.z} freq={spec.freq} times={spec.times} maxHz={5} height={260} />
          <p className="mt-2 text-xs text-ink-faint">Brighter = higher power. Channel follows the “Raw vs. filtered” selector.</p>
        </Card>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <Card title="Signal quality">
          <dl className="space-y-3 text-sm">
            <Row label="Overall score" value={`${Math.round(quality.overall)}/100`} />
            {quality.channels.map((q) => (
              <Row key={q.id} label={`${chLabel(q.id)} · SNR`} value={`${q.snrDb.toFixed(1)} dB · ${q.status}`} />
            ))}
          </dl>
        </Card>
        <Card title="Processing">
          <dl className="space-y-3 text-sm">
            <Row label="Filter type" value={features?.filterType || '—'} />
            <Row label="Filter order" value={features ? String(features.filterOrder) : '—'} />
            <Row label="Processing delay" value={features ? `${features.processingDelayMs.toFixed(1)} ms` : '—'} />
            <Row label="Phase lag" value={features?.phaseLagMs != null ? `${features.phaseLagMs} ms` : 'Not available'} />
          </dl>
        </Card>
        <Card title="Session metadata">
          <dl className="space-y-3 text-sm">
            <Row label="Sampling rate" value={`${FS} Hz (windowed / downsampled)`} />
            <Row label="Buffer" value="120 s rolling" />
            <Row label="Channels" value="3 signal + 1 reference" />
            <Row label="Source" value={isDemoMode ? 'Demo simulator' : 'Simulated (live 3-ch stream pending)'} />
          </dl>
        </Card>
      </div>

      <Card title="Extracted features" eyebrow="Current ESP32 firmware feature set">
        {firmware ? <FirmwareFeatureGrid features={firmware} /> : <p className="text-sm text-ink-faint">Loading…</p>}
      </Card>
    </div>
  )
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between gap-3 border-b border-border-subtle pb-2.5 last:border-0 last:pb-0">
      <dt className="text-ink-faint">{label}</dt>
      <dd className="text-right capitalize text-ink">{value}</dd>
    </div>
  )
}
