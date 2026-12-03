import { useEffect, useState } from 'react'
import { useLocation } from 'react-router-dom'
import { NAV_ITEMS } from '@/components/navigation/navItems'
import { useAppMode } from '@/context/AppModeContext'
import { ConnectionIndicator } from '@/components/common/ConnectionIndicator'
import { useAuth } from '@/context/AuthContext'
import { demoSimulationService, type DemoEvent } from '@/services/demoSimulationService'
import type { MonitoringSession } from '@/types'

export function Topbar() {
  const location = useLocation()
  const { isDemoMode } = useAppMode()
  const { user } = useAuth()
  const [session, setSession] = useState<MonitoringSession | null>(null)
  const [busy, setBusy] = useState(false)
  const [streamState, setStreamState] = useState<'connected' | 'reconnecting' | 'disconnected'>('reconnecting')
  const [controlError, setControlError] = useState<string | null>(null)
  useEffect(() => {
    if (!user?.isDemo) return
    demoSimulationService.session().then(setSession).catch(() => { setStreamState('disconnected'); setControlError('Demo service unavailable.') })
    return demoSimulationService.subscribe((event: DemoEvent) => {
      if ((event.type === 'session' || event.type === 'snapshot') && event.session) setSession(event.session)
    }, (state) => { setStreamState(state); if (state === 'connected') setControlError(null) })
  }, [user?.isDemo])
  async function toggleSimulation() {
    if (!user?.isDemo) return
    setBusy(true)
    setControlError(null)
    try {
      if (session?.status === 'active') setSession(await demoSimulationService.stop(session.id))
      else {
        const target = !session || session.status === 'completed' || session.status === 'aborted'
          ? await demoSimulationService.initialize()
          : session
        setSession(await demoSimulationService.start(target.id))
      }
    }
    catch { setControlError('Unable to change simulation state. Check the demo service connection and retry.') }
    finally { setBusy(false) }
  }
  const current = NAV_ITEMS.find((i) => location.pathname.startsWith(i.path))

  return (
    <header className="flex h-[72px] shrink-0 items-center justify-between border-b border-border bg-base/80 px-8 backdrop-blur">
      <p className="text-sm font-semibold uppercase tracking-[0.14em] text-ink">{current?.label || 'PREG AI'}</p>
      <div className="flex items-center gap-4">
        {user?.isDemo && (
          <button onClick={toggleSimulation} disabled={busy} className="rounded-xl bg-status-critical px-4 py-2 text-xs font-bold tracking-wide text-white shadow-sm transition hover:brightness-110 disabled:opacity-60">
            {session?.status === 'active' ? 'STOP SIMULATION' : 'START SIMULATION'}
          </button>
        )}
        {user?.isDemo && controlError && <span role="alert" className="text-xs text-status-critical">{controlError}</span>}
        <ConnectionIndicator state={user?.isDemo ? (streamState === 'connected' ? 'demo' : streamState) : isDemoMode ? 'demo' : 'connected'} />
        <div className="h-4 w-px bg-border" />
        <p className="font-mono text-xs text-ink-faint">
          {new Date().toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })}
        </p>
      </div>
    </header>
  )
}
