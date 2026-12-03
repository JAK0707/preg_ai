import { useEffect, useRef } from 'react'
import { CHANNEL_COLORS, CHANNEL_IDS, FS, type ChannelId } from '@/services/mock/mockChannels'
import type { LiveBuffer } from '@/hooks/useMultiChannel'
import { useTheme } from '@/context/ThemeContext'

export type ScopeMode = 'raw' | 'filtered' | 'both'

// Canvas oscilloscope: one lane per channel, shared (synchronized) time axis,
// redrawn every animation frame so the trace scrolls smoothly between the
// buffer's 10 Hz updates. Reads the live buffer by ref — no React re-renders.
export function LiveScope({
  bufferRef,
  channels = [...CHANNEL_IDS],
  mode = 'both',
  windowSec = 30,
  laneHeight = 84,
  amplitude = 1.6,
}: {
  bufferRef: React.MutableRefObject<LiveBuffer>
  channels?: ChannelId[]
  mode?: ScopeMode
  windowSec?: number
  laneHeight?: number
  amplitude?: number
}) {
  const wrapRef = useRef<HTMLDivElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const { theme } = useTheme()
  const height = Math.max(channels.length, 1) * laneHeight + 22

  useEffect(() => {
    const wrap = wrapRef.current
    const canvas = canvasRef.current
    if (!wrap || !canvas) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return
    const dark = theme === 'dark'
    const grid = dark ? 'rgba(148,170,182,0.12)' : 'rgba(30,36,48,0.10)'
    const text = dark ? '#647582' : '#8B93A1'
    const rawColor = dark ? 'rgba(155,170,182,0.45)' : 'rgba(91,100,114,0.5)'
    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches

    let width = wrap.clientWidth
    const dpr = Math.min(window.devicePixelRatio || 1, 2)
    function resize() {
      width = wrap!.clientWidth
      canvas!.width = width * dpr
      canvas!.height = height * dpr
      canvas!.style.width = `${width}px`
      canvas!.style.height = `${height}px`
    }
    resize()
    const ro = new ResizeObserver(resize)
    ro.observe(wrap)

    let frame = 0
    const labelW = 34
    function draw() {
      frame = requestAnimationFrame(draw)
      const buf = bufferRef.current
      const n = buf.t.length
      ctx!.setTransform(dpr, 0, 0, dpr, 0, 0)
      ctx!.clearRect(0, 0, width, height)
      if (n < 2) return
      const live = buf.running && !reduce ? Math.min((Date.now() - buf.lastWall) / 1000, 0.15) : 0
      const tEnd = buf.t[n - 1] + live
      // Expand the visible time range as samples arrive, so a new session
      // fills the chart immediately instead of appearing as a tiny trace at
      // the far right of an empty 30-second window.
      const visibleWindowSec = Math.min(windowSec, Math.max(1, tEnd - buf.t[0]))
      const tStart = tEnd - visibleWindowSec
      const plotW = width - labelW
      const x = (t: number) => labelW + ((t - tStart) / visibleWindowSec) * plotW

      // time grid
      ctx!.font = '10px JetBrains Mono, monospace'
      ctx!.textBaseline = 'alphabetic'
      const step = visibleWindowSec <= 5 ? 1 : visibleWindowSec <= 20 ? 2 : visibleWindowSec <= 60 ? 5 : 10
      for (let tk = Math.ceil(tStart / step) * step; tk <= tEnd; tk += step) {
        const gx = x(tk)
        ctx!.strokeStyle = grid
        ctx!.lineWidth = 1
        ctx!.beginPath()
        ctx!.moveTo(gx, 0)
        ctx!.lineTo(gx, height - 18)
        ctx!.stroke()
        ctx!.fillStyle = text
        ctx!.fillText(`-${Math.round(tEnd - tk)}s`, gx - 10, height - 5)
      }

      channels.forEach((id, lane) => {
        const top = lane * laneHeight
        const mid = top + laneHeight / 2
        const scale = (laneHeight / 2 - 6) / amplitude
        ctx!.strokeStyle = grid
        ctx!.beginPath()
        ctx!.moveTo(labelW, mid)
        ctx!.lineTo(width, mid)
        ctx!.stroke()
        ctx!.fillStyle = CHANNEL_COLORS[id]
        ctx!.font = '600 11px JetBrains Mono, monospace'
        ctx!.fillText(`CH${CHANNEL_IDS.indexOf(id) + 1}`, 2, mid + 4)

        const series: [number[], string, number][] = []
        if (mode !== 'filtered') series.push([buf.ch[id].raw, rawColor, 1])
        if (mode !== 'raw') series.push([buf.ch[id].filtered, CHANNEL_COLORS[id], 1.6])
        ctx!.save()
        ctx!.beginPath()
        ctx!.rect(labelW, top, plotW, laneHeight)
        ctx!.clip()
        for (const [arr, color, lw] of series) {
          ctx!.strokeStyle = color
          ctx!.lineWidth = lw
          ctx!.lineJoin = 'round'
          ctx!.beginPath()
          let started = false
          const first = Math.max(0, n - Math.ceil(windowSec * FS) - 2)
          for (let i = first; i < n; i++) {
            const px = x(buf.t[i])
            const py = mid - Math.max(-amplitude, Math.min(amplitude, arr[i])) * scale
            if (!started) {
              ctx!.moveTo(px, py)
              started = true
            } else ctx!.lineTo(px, py)
          }
          ctx!.stroke()
        }
        ctx!.restore()
      })
    }
    draw()
    return () => {
      cancelAnimationFrame(frame)
      ro.disconnect()
    }
  }, [bufferRef, channels, mode, windowSec, laneHeight, amplitude, height, theme])

  return (
    <div ref={wrapRef} className="w-full" role="img" aria-label="Real-time multi-channel biosignal waveform">
      <canvas ref={canvasRef} />
    </div>
  )
}
