import { useEffect, useMemo, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { CartesianGrid, ComposedChart, Line, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { usePatients } from '@/hooks/usePatients'
import { useMultiChannel } from '@/hooks/useMultiChannel'
import { useChartColors } from '@/hooks/useChartColors'
import { useAppMode } from '@/context/AppModeContext'
import { useAuth } from '@/context/AuthContext'
import { Card } from '@/components/common/Card'
import { PageHeader } from '@/components/common/PageHeader'
import { SimulatedBadge } from '@/components/common/SimulatedBadge'
import { ConnectionIndicator } from '@/components/common/ConnectionIndicator'
import { AlertsPanel } from '@/components/dashboard/AlertsPanel'
import { LiveScope } from '@/components/charts/LiveScope'
import { axisProps, tooltipProps } from '@/components/charts/chartStyle'
import { computeQuality } from '@/lib/quality'
import { CHANNEL_COLORS, CHANNEL_IDS, generate24hTimeline } from '@/services/mock/mockChannels'
import { mockAlerts } from '@/services/mock/mockData'
import { monitoringService } from '@/services/monitoringService'
import type { ConnectionState, MonitoringSession } from '@/types'
import { demoSimulationService, type DemoEvent, type DemoReading } from '@/services/demoSimulationService'

const DOT = { good: 'bg-status-normal', fair: 'bg-status-warning', poor: 'bg-status-critical' } as const

export default function MonitoringPage() {
  const c = useChartColors()
  const { sessionId } = useParams<{ sessionId?: string }>()
  const { patients } = usePatients()
  const { isDemoMode } = useAppMode()
  const { user } = useAuth()
  const remoteDemo = Boolean(user?.isDemo)
  const [patientId, setPatientId] = useState('DEMO-PATIENT')
  const [session, setSession] = useState<MonitoringSession | null>(null)
  const [elapsed, setElapsed] = useState(0)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [streamConnection, setStreamConnection] = useState<ConnectionState>('disconnected')

  const mc = useMultiChannel(false)
  const { windowed, clear, pushExternal, setRunning } = mc
  const patient = remoteDemo ? { id: 'DEMO-PATIENT', name: 'Demo Patient', age: 28, gestationalAgeWeeks: 28, gravida: 1, para: 0, riskFlag: 'normal' as const, lastSessionAt: null, assignedClinician: 'PREG AI Demo', tags: ['DEMO'] } : patients.find((p) => p.id === (session?.patientId ?? patientId)) || patients[0]
  const live = session?.status === 'active'

  useEffect(() => {
    if (remoteDemo) return
    if (!remoteDemo && !patientId && patients[0]) setPatientId(patients[0].id)
  }, [patients, patientId, remoteDemo])

  useEffect(() => {
    if (!remoteDemo) return
    let lastSequence = 0
    const applyReading = (reading: DemoReading) => {
      if (reading.sequence <= lastSequence) return
      lastSequence = reading.sequence
      pushExternal(reading.points)
    }
    demoSimulationService.session().then((s) => { if (s) setSession(s) }).catch(() => setError('Unable to connect to the shared demo session.'))
    return demoSimulationService.subscribe((event: DemoEvent) => {
      if (event.type === 'snapshot') {
        clear()
        lastSequence = 0
        if (event.session) setSession(event.session)
        event.readings?.forEach(applyReading)
      } else if (event.type === 'session' && event.session) {
        setSession(event.session)
      } else if (event.type === 'reading' && event.reading) {
        applyReading(event.reading)
      }
    }, (state) => { setStreamConnection(state); if (state === 'connected') setError(null) })
  }, [remoteDemo, clear, pushExternal])

  // Clock only runs while the session is active.
  useEffect(() => {
    if (!live) return
    const i = setInterval(() => setElapsed((e) => e + 1), 1000)
    return () => clearInterval(i)
  }, [live])

  async function run(fn: () => Promise<MonitoringSession>, running: boolean, reset = false) {
    setBusy(true)
    setError(null)
    try {
      if (reset) setElapsed(0)
      setSession(await fn())
      if (!remoteDemo) setRunning(running)
    } catch {
      setError('The monitoring service did not respond. Please try again.')
    } finally {
      setBusy(false)
    }
  }
  const handleStart = () => patient && (remoteDemo
    ? (async () => { setBusy(true); setError(null); try { setElapsed(0); setSession(await demoSimulationService.initialize()); clear() } catch { setError('The shared demo session could not be initialized.') } finally { setBusy(false) } })()
    : run(() => monitoringService.start(patient.id), false, true))
  const handlePause = () => session && run(() => monitoringService.pause(session.id), false)
  const handleResume = () => patient && session && run(() => monitoringService.start(patient.id).then((s) => ({ ...s, id: session.id })), true)
  const handleStop = () => session && (remoteDemo ? run(() => demoSimulationService.stop(session.id), false) : run(() => monitoringService.stop(session.id), false))

  const quality = useMemo(() => computeQuality(windowed(60).data), [windowed])
  const timeline = useMemo(() => generate24hTimeline(), [])

  const mm = String(Math.floor(elapsed / 60)).padStart(2, '0')
  const ss = String(elapsed % 60).padStart(2, '0')
  const connection: ConnectionState = remoteDemo && live
    ? streamConnection === 'connected' ? 'demo' : streamConnection
    : !session ? (isDemoMode ? 'demo' : 'disconnected') : live ? (isDemoMode ? 'demo' : 'connected') : 'stale'
  const idle = !session || session.status === 'completed'

  return (
    <div className="space-y-6">
      <PageHeader
        title="Monitoring"
        subtitle={patient ? `${patient.name} · ${patient.age} years` : 'Select a patient to begin.'}
        actions={
          <>
            <SimulatedBadge />
            <ConnectionIndicator state={connection} />
          </>
        }
      />

      <Card className="!p-4">
        <div className="flex flex-wrap items-center gap-3">
          <label className="flex items-center gap-2 text-xs text-ink-faint">
            Patient
            <select
              value={session?.patientId ?? patientId}
              disabled={!idle}
              onChange={(e) => setPatientId(e.target.value)}
              className="rounded-xl border border-border bg-surface-elevated px-3 py-2 text-sm text-ink focus:border-brand focus:outline-none disabled:opacity-60"
            >
              {patients.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
            </select>
          </label>
          <div className="flex items-center gap-4 font-mono text-xs text-ink-muted">
            <span>Session <span className="text-ink">{session?.id || sessionId || '—'}</span></span>
            <span>Elapsed <span className="text-ink tabular">{mm}:{ss}</span></span>
            <span className={live ? 'text-status-normal' : session?.status === 'paused' ? 'text-status-warning' : 'text-ink-faint'}>
              {live ? '● RECORDING' : session?.status === 'paused' ? '❚❚ PAUSED' : session?.status === 'completed' ? '■ STOPPED' : '○ IDLE'}
            </span>
          </div>
          <div className="ml-auto flex items-center gap-2">
            {idle && <button onClick={handleStart} disabled={busy || !patient} className="btn-primary disabled:opacity-60">Start session</button>}
            {remoteDemo && session?.status === 'initialized' && <span className="text-xs text-status-demo">Waiting for remote START SIMULATION</span>}
            {remoteDemo && live && <span className="rounded-full bg-status-demo/10 px-2.5 py-1 font-mono text-[10px] font-semibold tracking-wide text-status-demo">DEMO · SIMULATION</span>}
            {session?.status === 'active' && <button onClick={handlePause} disabled={busy} className="btn-ghost">Pause</button>}
            {session?.status === 'paused' && <button onClick={handleResume} disabled={busy} className="btn-primary">Resume</button>}
            {session && session.status !== 'completed' && (
              <button onClick={handleStop} disabled={busy} className="inline-flex items-center rounded-xl border border-status-critical/40 px-4 py-2.5 text-sm font-medium text-status-critical transition-colors hover:bg-status-critical/10 disabled:opacity-60">
                Stop
              </button>
            )}
          </div>
        </div>
        {error && <p role="alert" className="mt-3 text-sm text-status-critical">{error}</p>}
      </Card>

      <Card
        title="Synchronized multi-channel signals"
        eyebrow="Shared time axis · last 30 s"
        action={
          <div className="flex items-center gap-3">
            {quality.channels.map((q, i) => (
              <span key={q.id} className="flex items-center gap-1.5 font-mono text-[11px] text-ink-muted" title={`CH${i + 1}: ${q.status}`}>
                <span className={`h-2 w-2 rounded-full ${live ? DOT[q.status] : 'bg-status-disconnected'}`} /> CH{i + 1}
              </span>
            ))}
          </div>
        }
      >
        <div className="relative">
          <LiveScope bufferRef={mc.bufferRef} mode="filtered" windowSec={30} laneHeight={74} amplitude={0.85} />
          {idle && (
            <div className="absolute inset-0 flex items-center justify-center rounded-xl bg-base/60 text-sm text-ink-muted backdrop-blur-[1px]">
              Start a session to stream the signal.
            </div>
          )}
        </div>
      </Card>

      <Card title="24-hour signal quality" eyebrow="10-minute bins" action={<SimulatedBadge label="Simulated day" />}>
        <ResponsiveContainer width="100%" height={280}>
          <ComposedChart data={timeline} margin={{ top: 8, right: 8, bottom: 0, left: 0 }}>
            <CartesianGrid stroke={c.grid} strokeDasharray="3 3" vertical={false} />
            <XAxis dataKey="label" interval={17} {...axisProps(c)} />
            <YAxis domain={[0, 100]} {...axisProps(c)} axisLine={false} width={42} />
            <Tooltip {...tooltipProps(c)} />
            <Line dataKey="quality" name="Signal quality" stroke={c.gold} strokeWidth={1.5} dot={false} isAnimationActive={false} />
          </ComposedChart>
        </ResponsiveContainer>
      </Card>

      <div className="grid grid-cols-1 gap-4">
        <div className="min-w-0 space-y-4">
          <AlertsPanel alerts={remoteDemo ? [] : mockAlerts} />
          <Card title="Channel status">
            <ul className="space-y-2.5">
              {quality.channels.map((q, i) => (
                <li key={q.id} className="flex items-center gap-3 text-sm">
                  <span className="h-2.5 w-2.5 rounded-full" style={{ background: CHANNEL_COLORS[CHANNEL_IDS[i]] }} />
                  <span className="w-10 font-mono text-xs text-ink-muted">CH{i + 1}</span>
                  <span className={`h-2 w-2 rounded-full ${live ? DOT[q.status] : 'bg-status-disconnected'}`} />
                  <span className="flex-1 capitalize text-ink">{live ? q.status : 'idle'}</span>
                  <span className="font-mono text-xs text-ink-faint">{q.snrDb.toFixed(1)} dB</span>
                </li>
              ))}
            </ul>
            <Link to="/signal-analysis" className="mt-3 inline-block text-xs font-medium text-brand hover:underline">Open signal analysis →</Link>
          </Card>
        </div>
      </div>
    </div>
  )
}
