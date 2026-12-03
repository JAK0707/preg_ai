import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { CHANNEL_IDS, FS, sampleChannel, type ChannelId } from '@/services/mock/mockChannels'
import type { MultiChannelData } from '@/lib/quality'

// Rolling multi-channel buffer. The sample source is the simulated generator
// (see mockChannels.ts); the hook itself is source-agnostic — only `pushSample`
// would change when a live 3-channel stream becomes available.

export const BUFFER_SECONDS = 120
const CAP = BUFFER_SECONDS * FS
const T0 = Date.now()
const SIM_START = 240
const simNow = () => SIM_START + (Date.now() - T0) / 1000

export interface LiveBuffer {
  /** Absolute simulated time (s) of each sample. */
  t: number[]
  ch: Record<ChannelId, { raw: number[]; filtered: number[] }>
  /** Wall-clock ms when the newest sample was appended (for smooth scrolling). */
  lastWall: number
  running: boolean
}

function emptyBuffer(): LiveBuffer {
  const ch = {} as LiveBuffer['ch']
  for (const id of CHANNEL_IDS) ch[id] = { raw: [], filtered: [] }
  return { t: [], ch, lastWall: Date.now(), running: true }
}

function push(buf: LiveBuffer, t: number) {
  buf.t.push(t)
  for (const id of CHANNEL_IDS) {
    const s = sampleChannel(id, t)
    buf.ch[id].raw.push(s.raw)
    buf.ch[id].filtered.push(s.filtered)
  }
  if (buf.t.length > CAP) {
    buf.t.shift()
    for (const id of CHANNEL_IDS) {
      buf.ch[id].raw.shift()
      buf.ch[id].filtered.shift()
    }
  }
}

export interface MultiChannelState {
  bufferRef: React.MutableRefObject<LiveBuffer>
  /** Immutable snapshot, refreshed about twice per second. */
  data: MultiChannelData
  t: number[]
  running: boolean
  setRunning: (v: boolean) => void
  /** Slice the snapshot to the last `sec` seconds. */
  windowed: (sec: number) => { t: number[]; data: MultiChannelData }
}

export function useMultiChannel(initialRunning = true): MultiChannelState {
  const bufferRef = useRef<LiveBuffer>(null as unknown as LiveBuffer)
  if (!bufferRef.current) {
    // Prefill so charts are populated immediately (pure, StrictMode-safe).
    const buf = emptyBuffer()
    const now = simNow()
    for (let i = CAP; i > 0; i--) push(buf, now - i / FS)
    bufferRef.current = buf
  }
  const clock = useRef({ offset: 0, pausedAt: initialRunning ? 0 : Date.now() })
  const [running, setRunningState] = useState(initialRunning)
  const [version, setVersion] = useState(0)

  const setRunning = useCallback((v: boolean) => {
    setRunningState((prev) => {
      if (prev === v) return prev
      if (!v) clock.current.pausedAt = Date.now()
      else clock.current.offset += (Date.now() - clock.current.pausedAt) / 1000
      return v
    })
  }, [])

  useEffect(() => {
    bufferRef.current.running = running
    if (!running) return
    let last = bufferRef.current.t[bufferRef.current.t.length - 1]
    const id = window.setInterval(() => {
      const target = simNow() - clock.current.offset
      const buf = bufferRef.current
      let n = 0
      while (last + 1 / FS <= target && n < 40) {
        last += 1 / FS
        push(buf, last)
        n++
      }
      if (n) buf.lastWall = Date.now()
    }, 100)
    const snap = window.setInterval(() => setVersion((v) => v + 1), 500)
    return () => {
      window.clearInterval(id)
      window.clearInterval(snap)
      setVersion((v) => v + 1)
    }
  }, [running])

  const snapshot = useMemo(() => {
    const buf = bufferRef.current
    const data = {} as MultiChannelData
    for (const id of CHANNEL_IDS) data[id] = { raw: buf.ch[id].raw.slice(), filtered: buf.ch[id].filtered.slice() }
    return { data, t: buf.t.slice() }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [version])

  const windowed = useCallback(
    (sec: number) => {
      const n = Math.min(snapshot.t.length, Math.round(sec * FS))
      const data = {} as MultiChannelData
      for (const id of CHANNEL_IDS) {
        data[id] = { raw: snapshot.data[id].raw.slice(-n), filtered: snapshot.data[id].filtered.slice(-n) }
      }
      return { t: snapshot.t.slice(-n), data }
    },
    [snapshot],
  )

  return { bufferRef, data: snapshot.data, t: snapshot.t, running, setRunning, windowed }
}
