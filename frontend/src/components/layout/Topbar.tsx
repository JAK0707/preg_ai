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
          <button
            type="button"
            onClick={toggleSimulation}
            disabled={busy}
            title={session?.status === 'active' ? 'Stop simulation' : 'Start simulation'}
            aria-label={session?.status === 'active' ? 'Stop simulation' : 'Start simulation'}
            aria-busy={busy}
            className={`inline-flex h-11 w-11 items-center justify-center rounded-full border border-red-300/30 text-white shadow-[0_0_12px_rgba(239,68,68,0.35)] transition-all duration-200 ease-out hover:scale-105 hover:shadow-[0_0_20px_rgba(239,68,68,0.5)] active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-300 focus-visible:ring-offset-2 focus-visible:ring-offset-base disabled:cursor-wait disabled:opacity-60 ${session?.status === 'active' ? 'bg-red-800 hover:bg-red-700' : 'bg-red-600 hover:bg-red-500'}`}
          >
            {session?.status === 'active' ? (
              <svg viewBox="0 0 24 24" className="h-5 w-5" aria-hidden="true">
                <rect x="7.5" y="7.5" width="9" height="9" rx="1.25" fill="currentColor" />
              </svg>
            ) : (
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true" className="h-5 w-5">
                <path d="M2.5 8.8a15 15 0 0 1 19 0" />
                <path d="M5.5 12.8a10 10 0 0 1 13 0" />
                <path d="M8.7 16.5a5 5 0 0 1 6.6 0" />
                <circle cx="12" cy="20" r="1" fill="currentColor" stroke="none" />
              </svg>
            )}
          </button>
        )}
        {user?.isDemo && controlError && <span role="alert" className="sr-only">{controlError}</span>}
        <ConnectionIndicator state={user?.isDemo ? (streamState === 'connected' ? 'demo' : streamState) : isDemoMode ? 'demo' : 'connected'} />
        <div className="h-4 w-px bg-border" />
        <p className="font-mono text-xs text-ink-faint">
          {new Date().toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })}
        </p>
      </div>
    </header>
  )
}
