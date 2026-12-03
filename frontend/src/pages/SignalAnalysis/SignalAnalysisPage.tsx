import { useMemo } from 'react'
import { Area, AreaChart, Bar, BarChart, CartesianGrid, Cell, Legend, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { Card } from '@/components/common/Card'
import { PageHeader } from '@/components/common/PageHeader'
import { SimulatedBadge } from '@/components/common/SimulatedBadge'
import { QualityRadar } from '@/components/charts/QualityRadar'
import { CorrelationHeatmap } from '@/components/charts/CorrelationHeatmap'
import { axisProps, tooltipProps } from '@/components/charts/chartStyle'
import { useChartColors } from '@/hooks/useChartColors'
import { useMultiChannel } from '@/hooks/useMultiChannel'
import { AXES, computeQuality, type MultiChannelData, type QualityStatus } from '@/lib/quality'
import { CHANNEL_COLORS, CHANNEL_IDS, FS } from '@/services/mock/mockChannels'

const AXIS_HELP = [
  'Filtered-signal power relative to everything else in the raw trace.',
  'Low high-frequency noise indicates good skin–electrode coupling.',
  'Slow baseline drift over the window (lower drift is better).',
  'Share of 1-second windows free of abrupt motion artifacts.',
  'Peak envelope correlation with the other channels (±3 s lag).',
]
const STATUS_BG: Record<QualityStatus, string> = { good: 'bg-status-normal', fair: 'bg-status-warning', poor: 'bg-status-critical' }
const chLabel = (i: number) => `CH${i + 1}`

function sliceData(data: MultiChannelData, startFromEnd: number, len: number): MultiChannelData {
  const out = {} as MultiChannelData
  for (const id of CHANNEL_IDS) {
    const n = data[id].raw.length
    out[id] = { raw: data[id].raw.slice(n - startFromEnd - len, n - startFromEnd), filtered: data[id].filtered.slice(n - startFromEnd - len, n - startFromEnd) }
  }
  return out
}

export default function SignalAnalysisPage() {
  const c = useChartColors()
  const mc = useMultiChannel()
  const { windowed } = mc
  const quality = useMemo(() => computeQuality(windowed(60).data), [windowed])

  // Rolling 30 s windows (step 10 s) across the 120 s buffer → stability & trend.
  const bucket = Math.floor((mc.t[mc.t.length - 1] ?? 0) / 5)
  const trend = useMemo(() => {
    const out: Record<string, number | string>[] = []
    const len = 30 * FS
    const total = mc.t.length
    for (let off = 0; off + len <= total; off += 10 * FS) {
      const q = computeQuality(sliceData(mc.data, off, len))
      const row: Record<string, number | string> = { label: off === 0 ? 'now' : `-${off / FS}s`, off, overall: Math.round(q.overall) }
      q.channels.forEach((ch) => (row[ch.id] = Math.round(ch.axes[2])))
      out.push(row)
    }
    return out.reverse()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bucket])

  const snrData = quality.channels.map((q, i) => ({ name: chLabel(i), snr: Number(q.snrDb.toFixed(1)), id: q.id }))
  const dist = quality.channels.map((q, i) => ({
    name: chLabel(i),
    Clean: Math.round(q.windows.clean * 100),
    'High-frequency noise': Math.round(q.windows.noisy * 100),
    'Motion artifact': Math.round(q.windows.artifact * 100),
  }))

  return (
    <div className="space-y-6">
      <PageHeader
        title="Signal Analysis"
        subtitle="Quality of the EHG acquisition: five-axis assessment, per-channel SNR, contact, stability and cross-channel coherence."
        actions={<SimulatedBadge />}
      />

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-5">
        <Card className="min-w-0 xl:col-span-3" title="Signal quality pentagon" eyebrow="Overall (mean of channels) with optional per-channel overlay">
          <QualityRadar quality={quality} height={420} />
        </Card>
        <Card className="min-w-0 xl:col-span-2" title="Quality breakdown" eyebrow="Last 60 s">
          <div className="mb-5 flex items-end gap-3">
            <p className="font-display text-5xl font-bold tabular text-ink">{Math.round(quality.overall)}</p>
            <p className="pb-1.5 text-sm text-ink-faint">/ 100 overall</p>
          </div>
          <ul className="space-y-4">
            {AXES.map((axis, a) => (
              <li key={axis}>
                <div className="flex items-baseline justify-between text-sm">
                  <span className="text-ink">{axis}</span>
                  <span className="font-mono text-ink">{Math.round(quality.overallAxes[a])}</span>
                </div>
                <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-surface-elevated">
                  <div className="h-full rounded-full bg-brand transition-all duration-500" style={{ width: `${quality.overallAxes[a]}%` }} />
                </div>
                <p className="mt-1 text-xs text-ink-faint">{AXIS_HELP[a]}</p>
              </li>
            ))}
          </ul>
        </Card>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Card title="SNR per channel" eyebrow="Filtered power vs. residual (dB)" className="min-w-0">
          <ResponsiveContainer width="100%" height={250}>
            <BarChart data={snrData} margin={{ top: 8, right: 8, bottom: 0, left: 0 }}>
              <CartesianGrid stroke={c.grid} strokeDasharray="3 3" vertical={false} />
              <XAxis dataKey="name" {...axisProps(c)} />
              <YAxis {...axisProps(c)} axisLine={false} width={40} unit=" dB" />
              <ReferenceLine y={0} stroke={c.axisLine} />
              <Tooltip {...tooltipProps(c)} formatter={(v: number) => `${v} dB`} cursor={{ fill: 'rgb(var(--c-surface-hover) / 0.4)' }} />
              <Bar dataKey="snr" name="SNR" radius={[8, 8, 0, 0]} isAnimationActive={false}>
                {snrData.map((d) => <Cell key={d.id} fill={CHANNEL_COLORS[d.id]} />)}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </Card>

        <Card title="Electrode contact quality" eyebrow="Estimated from high-frequency noise" className="min-w-0">
          <ul className="space-y-3">
            {quality.channels.map((q, i) => (
              <li key={q.id} className="flex items-center gap-3">
                <span className="w-9 font-mono text-xs" style={{ color: CHANNEL_COLORS[q.id] }}>{chLabel(i)}</span>
                <div className="h-2 flex-1 overflow-hidden rounded-full bg-surface-elevated">
                  <div className={`h-full rounded-full ${STATUS_BG[q.contactStatus]} transition-all duration-500`} style={{ width: `${q.contact}%` }} />
                </div>
                <span className="w-10 text-right font-mono text-xs text-ink">{Math.round(q.contact)}%</span>
                <span className="w-12 text-xs capitalize text-ink-muted">{q.contactStatus}</span>
              </li>
            ))}
            <li className="flex items-center gap-3 border-t border-border-subtle pt-3">
              <span className="w-9 font-mono text-xs text-ink">REF</span>
              <p className="flex-1 text-xs text-ink-faint">Reference electrode contact isn’t measurable from the three signal channels.</p>
            </li>
          </ul>
        </Card>

        <Card title="Signal stability over time" eyebrow="Baseline-stability score · rolling 30 s windows" className="min-w-0">
          <ResponsiveContainer width="100%" height={250}>
            <LineChart data={trend} margin={{ top: 8, right: 8, bottom: 0, left: 0 }}>
              <CartesianGrid stroke={c.grid} strokeDasharray="3 3" vertical={false} />
              <XAxis dataKey="label" {...axisProps(c)} />
              <YAxis domain={[0, 100]} {...axisProps(c)} axisLine={false} width={34} />
              <Tooltip {...tooltipProps(c)} />
              <Legend wrapperStyle={{ fontSize: 11 }} />
              {CHANNEL_IDS.map((id, i) => (
                <Line key={id} name={chLabel(i)} dataKey={id} stroke={CHANNEL_COLORS[id]} strokeWidth={1.75} dot={false} isAnimationActive={false} />
              ))}
            </LineChart>
          </ResponsiveContainer>
        </Card>

        <Card title="Signal quality trend" eyebrow="Overall score · rolling 30 s windows" className="min-w-0">
          <ResponsiveContainer width="100%" height={250}>
            <AreaChart data={trend} margin={{ top: 8, right: 8, bottom: 0, left: 0 }}>
              <defs>
                <linearGradient id="qt" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor={c.brand} stopOpacity={0.35} />
                  <stop offset="100%" stopColor={c.brand} stopOpacity={0} />
                </linearGradient>
              </defs>
              <CartesianGrid stroke={c.grid} strokeDasharray="3 3" vertical={false} />
              <XAxis dataKey="label" {...axisProps(c)} />
              <YAxis domain={[0, 100]} {...axisProps(c)} axisLine={false} width={34} />
              <Tooltip {...tooltipProps(c)} />
              <Area name="Overall quality" dataKey="overall" stroke={c.brand} strokeWidth={2} fill="url(#qt)" isAnimationActive={false} />
            </AreaChart>
          </ResponsiveContainer>
        </Card>

        <Card title="Artifact / noise distribution" eyebrow="Share of 1-second windows, last 60 s" className="min-w-0">
          <ResponsiveContainer width="100%" height={250}>
            <BarChart data={dist} layout="vertical" margin={{ top: 4, right: 12, bottom: 0, left: 0 }} stackOffset="expand">
              <CartesianGrid stroke={c.grid} strokeDasharray="3 3" horizontal={false} />
              <XAxis type="number" tickFormatter={(v) => `${Math.round(v * 100)}%`} {...axisProps(c)} />
              <YAxis type="category" dataKey="name" {...axisProps(c)} axisLine={false} width={40} />
              <Tooltip {...tooltipProps(c)} formatter={(v: number) => `${v}%`} cursor={{ fill: 'rgb(var(--c-surface-hover) / 0.4)' }} />
              <Legend wrapperStyle={{ fontSize: 11 }} />
              <Bar dataKey="Clean" stackId="a" fill={c.good} isAnimationActive={false} />
              <Bar dataKey="High-frequency noise" stackId="a" fill={c.warn} isAnimationActive={false} />
              <Bar dataKey="Motion artifact" stackId="a" fill={c.bad} isAnimationActive={false} />
            </BarChart>
          </ResponsiveContainer>
        </Card>

        <Card title="Channel correlation" eyebrow="Peak activity-envelope correlation (±3 s lag)" className="min-w-0">
          <CorrelationHeatmap corr={quality.corr} />
          <p className="mt-3 text-xs text-ink-faint">Hover a cell for the correlation and the lag at which it peaks.</p>
        </Card>
      </div>
    </div>
  )
}
