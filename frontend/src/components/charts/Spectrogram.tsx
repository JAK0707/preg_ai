import { useEffect, useRef } from 'react'

// Time–frequency heatmap. `z[time][freq]` is power in dB.
function colorAt(v: number): [number, number, number] {
  // navy → teal → cyan → near-white
  const stops: [number, number, number][] = [
    [8, 16, 30],
    [18, 70, 96],
    [34, 190, 205],
    [190, 250, 252],
  ]
  const p = Math.min(1, Math.max(0, v)) * (stops.length - 1)
  const i = Math.min(stops.length - 2, Math.floor(p))
  const f = p - i
  return [0, 1, 2].map((k) => Math.round(stops[i][k] + (stops[i + 1][k] - stops[i][k]) * f)) as [number, number, number]
}

export function Spectrogram({
  z,
  freq,
  times,
  maxHz = 5,
  height = 240,
}: {
  z: number[][]
  freq: number[]
  times: number[]
  maxHz?: number
  height?: number
}) {
  const ref = useRef<HTMLCanvasElement>(null)
  const bins = freq.filter((f) => f <= maxHz).length

  useEffect(() => {
    const canvas = ref.current
    if (!canvas || z.length === 0 || bins === 0) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return
    canvas.width = z.length
    canvas.height = bins
    const all = z.flatMap((col) => col.slice(1, bins))
    const sorted = [...all].sort((a, b) => a - b)
    const lo = sorted[Math.floor(sorted.length * 0.05)] ?? -60
    const hi = sorted[Math.floor(sorted.length * 0.995)] ?? 0
    const img = ctx.createImageData(z.length, bins)
    for (let x = 0; x < z.length; x++) {
      for (let k = 0; k < bins; k++) {
        const [r, g, b] = colorAt((z[x][k] - lo) / Math.max(hi - lo, 1e-6))
        const y = bins - 1 - k
        const o = (y * z.length + x) * 4
        img.data[o] = r
        img.data[o + 1] = g
        img.data[o + 2] = b
        img.data[o + 3] = 255
      }
    }
    ctx.putImageData(img, 0, 0)
  }, [z, bins])

  const span = times.length ? times[times.length - 1] - times[0] : 0
  const yTicks = Array.from({ length: Math.floor(maxHz) + 1 }, (_, i) => i)
  return (
    <div className="flex gap-2">
      <div className="relative w-9 shrink-0 font-mono text-[10px] text-ink-faint" style={{ height }}>
        {yTicks.map((hz) => (
          <span key={hz} className="absolute right-0 -translate-y-1/2" style={{ top: `${(1 - hz / maxHz) * 100}%` }}>
            {hz} Hz
          </span>
        ))}
      </div>
      <div className="min-w-0 flex-1">
        <canvas
          ref={ref}
          role="img"
          aria-label="Time-frequency spectrogram"
          className="w-full rounded-lg border border-border-subtle"
          style={{ height, imageRendering: 'auto' }}
        />
        <div className="mt-1 flex justify-between font-mono text-[10px] text-ink-faint">
          <span>-{Math.round(span)}s</span>
          <span>now</span>
        </div>
      </div>
    </div>
  )
}
