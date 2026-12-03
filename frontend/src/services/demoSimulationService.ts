import type { MonitoringSession } from '@/types'
import { API_BASE_URL } from '@/constants'

export interface DemoReading {
  sessionId: string
  sequence: number
  generatedAt: string
  pattern: 'NORMAL' | 'WARNING' | 'CRITICAL'
  severity: 'normal' | 'warning' | 'critical'
  points: { t: number; channel: number; raw: number; filtered: number }[]
  value: number
  alert: string | null
}
export interface DemoEvent { type: string; session?: MonitoringSession & { pattern?: string }; reading?: DemoReading; readings?: DemoReading[] }

const base = API_BASE_URL.replace(/\/api\/?$/, '')
const token = () => localStorage.getItem('pregai_token') || ''
async function request<T>(path: string, body?: unknown): Promise<T> {
  const response = await fetch(`${base}/api/demo${path}`, { method: body ? 'POST' : 'GET', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token()}` }, body: body ? JSON.stringify(body) : undefined })
  if (!response.ok) throw new Error((await response.json().catch(() => ({}))).detail || 'Demo service unavailable')
  return response.json()
}

export const demoSimulationService = {
  session: () => request<MonitoringSession | null>('/session'),
  initialize: () => request<MonitoringSession>('/session', {}),
  start: (sessionId: string) => request<MonitoringSession>('/start', { sessionId }),
  stop: (sessionId: string) => request<MonitoringSession>('/stop', { sessionId }),
  subscribe(onEvent: (event: DemoEvent) => void, onState: (state: 'connected' | 'reconnecting' | 'disconnected') => void) {
    let socket: WebSocket | undefined
    let closed = false
    let retry = 500
    let timer: number | undefined
    const connect = () => {
      if (closed) return
      const url = `${base.replace(/^http/, 'ws')}/api/demo/stream?token=${encodeURIComponent(token())}`
      socket = new WebSocket(url)
      socket.onopen = () => { retry = 500; onState('connected') }
      socket.onmessage = (message) => { try { onEvent(JSON.parse(message.data) as DemoEvent) } catch { /* Ignore malformed frames. */ } }
      socket.onerror = () => { onState('reconnecting'); socket?.close() }
      socket.onclose = () => { if (!closed) { onState('reconnecting'); timer = window.setTimeout(connect, retry); retry = Math.min(retry * 2, 10000) } }
    }
    connect()
    return () => { closed = true; if (timer) window.clearTimeout(timer); socket?.close() }
  },
}
