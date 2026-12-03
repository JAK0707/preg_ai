import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { usePatients } from '@/hooks/usePatients'
import { useMultiChannel } from '@/hooks/useMultiChannel'
import { useAppMode } from '@/context/AppModeContext'
import { useAuth } from '@/context/AuthContext'
import { Card } from '@/components/common/Card'
import { PageHeader } from '@/components/common/PageHeader'
import { ConnectionIndicator } from '@/components/common/ConnectionIndicator'
import { LiveScope } from '@/components/charts/LiveScope'
import { CHANNEL_COLORS, CHANNEL_IDS } from '@/services/mock/mockChannels'
import { monitoringService } from '@/services/monitoringService'
import type { ConnectionState, MonitoringSession } from '@/types'
import { demoSimulationService, type DemoEvent, type DemoReading } from '@/services/demoSimulationService'

export default function MonitoringPage() {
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
  const patient = remoteDemo ? null : patients.find((p) => p.id === (session?.patientId ?? patientId)) || patients[0]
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
  const handleStart = () => patient && run(() => monitoringService.start(patient.id), false, true)
  const handlePause = () => session && run(() => monitoringService.pause(session.id), false)
  const handleResume = () => patient && session && run(() => monitoringService.start(patient.id).then((s) => ({ ...s, id: session.id })), true)
  const handleStop = () => session && (remoteDemo ? run(() => demoSimulationService.stop(session.id), false) : run(() => monitoringService.stop(session.id), false))

  const mm = String(Math.floor(elapsed / 60)).padStart(2, '0')
  const ss = String(elapsed % 60).padStart(2, '0')
  const connection: ConnectionState = remoteDemo
    ? live ? (streamConnection === 'connected' ? 'demo' : streamConnection) : streamConnection === 'connected' ? 'disconnected' : streamConnection
    : !session ? (isDemoMode ? 'demo' : 'disconnected') : live ? (isDemoMode ? 'demo' : 'connected') : 'disconnected'
  const idle = !session || session.status === 'completed'

  return (
    <div className="space-y-6">
      <PageHeader
        title="Monitoring"
        subtitle={remoteDemo ? 'Shared demo stream · readings appear when the signal icon is active.' : patient ? `${patient.name} · ${patient.age} years` : 'Select a patient to begin.'}
        actions={
          <ConnectionIndicator state={connection} />
        }
      />

      <Card className="!p-4">
        <div className="flex flex-wrap items-center gap-3">
          {!remoteDemo && <label className="flex items-center gap-2 text-xs text-ink-faint">
            Patient
            <select
              value={session?.patientId ?? patientId}
              disabled={!idle}
              onChange={(e) => setPatientId(e.target.value)}
              className="rounded-xl border border-border bg-surface-elevated px-3 py-2 text-sm text-ink focus:border-brand focus:outline-none disabled:opacity-60"
            >
              {patients.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
            </select>
          </label>}
          <div className="flex items-center gap-4 font-mono text-xs text-ink-muted">
            <span>Session <span className="text-ink">{session?.id || sessionId || '—'}</span></span>
            <span>Elapsed <span className="text-ink tabular">{mm}:{ss}</span></span>
            <span className={live ? 'text-status-normal' : session?.status === 'paused' ? 'text-status-warning' : 'text-ink-faint'}>
              {live ? '● RECORDING' : session?.status === 'paused' ? '❚❚ PAUSED' : session?.status === 'completed' ? '■ STOPPED' : '○ IDLE'}
            </span>
          </div>
          <div className="ml-auto flex items-center gap-2">
            {idle && !remoteDemo && <button onClick={handleStart} disabled={busy || !patient} className="btn-primary disabled:opacity-60">Start session</button>}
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
      >
        <div className="relative">
          <LiveScope bufferRef={mc.bufferRef} mode="filtered" windowSec={30} laneHeight={74} amplitude={0.85} />
          {(!live || windowed(30).t.length === 0) && (
            <div className="absolute inset-0 flex items-center justify-center rounded-xl bg-base/90 text-sm text-ink-muted">
              {remoteDemo ? 'Click the signal icon above to start the shared stream.' : 'No signal data received for this session.'}
            </div>
          )}
        </div>
      </Card>

      <div className="grid grid-cols-1 gap-4">
        <div className="min-w-0 space-y-4">
          {live && <Card title="Channel status">
            <ul className="space-y-2.5">
              {CHANNEL_IDS.map((id, i) => (
                <li key={id} className="flex items-center gap-3 text-sm">
                  <span className="h-2.5 w-2.5 rounded-full" style={{ background: CHANNEL_COLORS[id] }} />
                  <span className="w-10 font-mono text-xs text-ink-muted">CH{i + 1}</span>
                  <span className="flex-1 text-ink">Receiving signal</span>
                </li>
              ))}
            </ul>
            <Link to="/signal-analysis" className="mt-3 inline-block text-xs font-medium text-brand hover:underline">Open signal analysis →</Link>
          </Card>}
        </div>
      </div>
    </div>
  )
}
