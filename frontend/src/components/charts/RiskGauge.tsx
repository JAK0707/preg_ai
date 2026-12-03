// Semicircular probability gauge. 0–100% across a 180° arc with three bands.
export function RiskGauge({ probability, label, size = 260 }: { probability: number; label?: string; size?: number }) {
  const p = Math.min(1, Math.max(0, probability))
  const r = 90
  const cx = 110
  const cy = 110
  const pt = (frac: number, rad = r) => {
    const a = Math.PI * (1 - frac)
    return [cx + rad * Math.cos(a), cy - rad * Math.sin(a)]
  }
  const arc = (f0: number, f1: number) => {
    const [x0, y0] = pt(f0)
    const [x1, y1] = pt(f1)
    return `M ${x0} ${y0} A ${r} ${r} 0 0 1 ${x1} ${y1}`
  }
  const [nx, ny] = pt(p, r - 14)
  const tone = p > 0.85 ? 'rgb(var(--c-status-critical))' : p > 0.6 ? 'rgb(var(--c-status-warning))' : 'rgb(var(--c-status-normal))'
  return (
    <svg viewBox="0 0 220 138" style={{ width: size, maxWidth: '100%' }} role="img" aria-label={`Preterm probability ${Math.round(p * 100)} percent`}>
      <path d={arc(0, 0.6)} stroke="rgb(var(--c-status-normal) / 0.35)" strokeWidth="14" fill="none" strokeLinecap="butt" />
      <path d={arc(0.6, 0.85)} stroke="rgb(var(--c-status-warning) / 0.35)" strokeWidth="14" fill="none" />
      <path d={arc(0.85, 1)} stroke="rgb(var(--c-status-critical) / 0.35)" strokeWidth="14" fill="none" />
      <path d={arc(0, Math.max(p, 0.001))} stroke={tone} strokeWidth="14" fill="none" strokeLinecap="round" style={{ transition: 'all 0.6s ease' }} />
      <line x1={cx} y1={cy} x2={nx} y2={ny} stroke="rgb(var(--c-ink))" strokeWidth="2.5" strokeLinecap="round" style={{ transition: 'all 0.6s ease' }} />
      <circle cx={cx} cy={cy} r="5" fill="rgb(var(--c-ink))" />
      <text x={cx} y={cy + 26} textAnchor="middle" fontSize="26" fontWeight="700" fill="rgb(var(--c-ink))" style={{ fontFamily: 'Inter' }}>
        {Math.round(p * 100)}%
      </text>
      {label && (
        <text x={cx} y={cy + 40} textAnchor="middle" fontSize="8.5" fill="rgb(var(--c-ink-faint))">{label}</text>
      )}
      <text x="12" y="126" fontSize="8" fill="rgb(var(--c-ink-faint))">0</text>
      <text x="198" y="126" fontSize="8" fill="rgb(var(--c-ink-faint))">100</text>
    </svg>
  )
}
