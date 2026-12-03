import { useState } from 'react'
import { PolarAngleAxis, PolarGrid, PolarRadiusAxis, Radar, RadarChart, ResponsiveContainer, Tooltip, Legend } from 'recharts'
import { AXES, type QualityResult } from '@/lib/quality'
import { CHANNEL_COLORS, CHANNEL_IDS } from '@/services/mock/mockChannels'
import { useChartColors } from '@/hooks/useChartColors'
import { tooltipProps } from './chartStyle'

// The 5-axis signal-quality pentagon. Overall = mean across channels;
// per-channel polygons can be overlaid.
export function QualityRadar({ quality, height = 320, showChannelToggle = true }: { quality: QualityResult; height?: number; showChannelToggle?: boolean }) {
  const c = useChartColors()
  const [shown, setShown] = useState<Record<string, boolean>>({})
  const data = AXES.map((axis, a) => {
    const row: Record<string, string | number> = { axis, overall: Math.round(quality.overallAxes[a]) }
    quality.channels.forEach((ch) => (row[ch.id] = Math.round(ch.axes[a])))
    return row
  })

  return (
    <div>
      <div style={{ height }}>
        <ResponsiveContainer width="100%" height="100%">
          <RadarChart data={data} outerRadius="72%" margin={{ top: 8, right: 24, bottom: 8, left: 24 }}>
            <PolarGrid stroke={c.grid} />
            <PolarAngleAxis dataKey="axis" tick={{ fontSize: 11, fill: c.tick }} />
            <PolarRadiusAxis angle={90} domain={[0, 100]} tickCount={5} tick={{ fontSize: 9, fill: c.tick }} axisLine={false} />
            <Radar name="Overall" dataKey="overall" stroke={c.brand} fill={c.brand} fillOpacity={0.22} strokeWidth={2.25} isAnimationActive={false} />
            {CHANNEL_IDS.filter((id) => shown[id]).map((id) => (
              <Radar key={id} name={`CH${CHANNEL_IDS.indexOf(id) + 1}`} dataKey={id} stroke={CHANNEL_COLORS[id]} fill={CHANNEL_COLORS[id]} fillOpacity={0.06} strokeWidth={1.5} strokeDasharray="4 3" isAnimationActive={false} />
            ))}
            <Tooltip {...tooltipProps(c)} />
            <Legend wrapperStyle={{ fontSize: 11 }} />
          </RadarChart>
        </ResponsiveContainer>
      </div>
      {showChannelToggle && (
        <div className="mt-2 flex flex-wrap items-center justify-center gap-2" role="group" aria-label="Overlay channels">
          {CHANNEL_IDS.map((id, i) => (
            <button
              key={id}
              type="button"
              aria-pressed={!!shown[id]}
              onClick={() => setShown((s) => ({ ...s, [id]: !s[id] }))}
              className={`flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs transition-colors ${
                shown[id] ? 'border-border bg-surface-hover text-ink' : 'border-border-subtle text-ink-faint hover:text-ink'
              }`}
            >
              <span className="h-2 w-2 rounded-full" style={{ background: CHANNEL_COLORS[id] }} />
              CH{i + 1}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
