import type { useChartColors } from '@/hooks/useChartColors'

type Colors = ReturnType<typeof useChartColors>

export const axisProps = (c: Colors) => ({
  stroke: c.tick,
  tick: { fontSize: 10, fontFamily: 'JetBrains Mono', fill: c.tick },
  tickLine: false,
  axisLine: { stroke: c.axisLine },
})

export const tooltipProps = (c: Colors) => ({
  contentStyle: {
    background: c.tooltipBg,
    border: `1px solid ${c.tooltipBorder}`,
    borderRadius: 12,
    fontSize: 12,
    boxShadow: '0 8px 24px rgba(0,0,0,0.25)',
  },
  labelStyle: { color: c.tooltipLabel, marginBottom: 4 },
  itemStyle: { padding: 0 },
})
