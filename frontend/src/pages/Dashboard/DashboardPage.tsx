import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { usePatients } from '@/hooks/usePatients'
import { useMultiChannel } from '@/hooks/useMultiChannel'
import { StatCard } from '@/components/dashboard/StatCard'
import { Card } from '@/components/common/Card'
import { PageHeader } from '@/components/common/PageHeader'
import { SimulatedBadge } from '@/components/common/SimulatedBadge'
import { StatusBadge } from '@/components/common/StatusBadge'
import { Spinner } from '@/components/common/Spinner'
import { AnatomyViewer } from '@/components/monitoring/AnatomyViewer'
import { QualityRadar } from '@/components/charts/QualityRadar'
import { RiskGauge } from '@/components/charts/RiskGauge'
import { computeQuality } from '@/lib/quality'
import { patientService } from '@/services/patientService'
import { riskService } from '@/services/riskService'
import { useAppMode } from '@/context/AppModeContext'
import type { MonitoringSession, Patient, RiskAssessment } from '@/types'
import { useAuth } from '@/context/AuthContext'

function Icon({ d }: { d: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="h-4 w-4">
      <path d={d} />
    </svg>
  )
}

interface RecentSession { session: MonitoringSession; patient: Patient }

export default function DashboardPage() {
  const { patients, loading } = usePatients()
  const { isDemoMode } = useAppMode()
  const { user } = useAuth()
  const mc = useMultiChannel(!user?.isDemo)
  const { windowed } = mc
  const [risk, setRisk] = useState<RiskAssessment | null>(null)
  const [recent, setRecent] = useState<RecentSession[] | null>(null)
  const quality = useMemo(() => computeQuality(windowed(60).data), [windowed])
  const latestPatient = patients[1] ?? patients[0]

  useEffect(() => {
    if (user?.isDemo || !latestPatient) return
    let cancelled = false
    riskService.getForSession(`SES-${latestPatient.id}-0`, latestPatient.id).then((r) => !cancelled && setRisk(r)).catch(() => !cancelled && setRisk(null))
    return () => { cancelled = true }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [latestPatient?.id, user?.isDemo])

  useEffect(() => {
    if (user?.isDemo) { setRecent([]); return }
    if (!patients.length) return
    let cancelled = false
    Promise.all(patients.slice(0, 6).map(async (p) => (await patientService.sessions(p.id)).map((s) => ({ session: s, patient: p }))))
      .then((groups) => {
        if (cancelled) return
        const all = groups.flat().sort((a, b) => b.session.startedAt.localeCompare(a.session.startedAt))
        setRecent(all.slice(0, 5))
      })
      .catch(() => !cancelled && setRecent([]))
    return () => { cancelled = true }
  }, [patients, user?.isDemo])

  if (user?.isDemo) return (
    <div className="space-y-6">
      <PageHeader title="Overview" subtitle="Dedicated demo workspace. No patient records or session history." actions={<><SimulatedBadge label="DEMO workspace" /><Link to="/monitoring" className="btn-primary">Open monitoring</Link></>} />
      <Card className="py-16 text-center"><p className="text-lg font-semibold text-ink">No demo activity yet</p><p className="mt-2 text-sm text-ink-faint">Initialize a session in Monitoring when you are ready to begin.</p></Card>
    </div>
  )

  return (
    <div className="space-y-6">
      <PageHeader
        title="Overview"
        subtitle="Monitoring summary across active patients."
        actions={
          <>
            {isDemoMode && <SimulatedBadge label="Demo data" title="Patients, sessions and risk come from the demo data service." />}
            <Link to="/monitoring" className="btn-primary">Open monitoring</Link>
          </>
        }
      />

      <div className="grid grid-cols-2 gap-4 xl:grid-cols-4">
        <StatCard label="Active sessions" value={1} hint="Currently monitoring" tooltip="Monitoring sessions currently in progress." icon={<Icon d="M3 12h3l2-7 4 14 3-9 2 3h4" />} accent="brand" />
        <StatCard label="Registered patients" value={loading ? '—' : patients.length} hint="Total in system" tooltip="Patients registered in PREG AI." icon={<Icon d="M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8Zm-7 9a7 7 0 0 1 14 0" />} accent="secondary" />
        <StatCard label="Signal quality" value={Math.round(quality.overall)} unit="/100" hint="Mean of 5 quality axes" tooltip="Average of SNR, electrode contact, baseline stability, artifact-free share and channel coherence across all three channels." icon={<Icon d="M4 19V10m5 9V5m5 14v-7m5 7V8" />} accent="gold" />
        <StatCard label="System status" value={isDemoMode ? 'Demo' : 'Live'} hint={isDemoMode ? 'Simulated data source' : 'Connected to FastAPI'} tooltip="Whether the app shows simulated data or a live backend connection." icon={<Icon d="M12 2a10 10 0 1 0 10 10M12 2v10l6 3" />} accent="purple" />
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Card title="Electrode placement" eyebrow="Third-trimester anatomy · interactive 3D" className="min-w-0">
          <AnatomyViewer height={400} channels={quality.channels} />
        </Card>

        <Card title="Signal quality pentagon" eyebrow="Five-axis assessment · live" action={<SimulatedBadge />} className="min-w-0">
          <QualityRadar quality={quality} height={340} />
          <Link to="/signal-analysis" className="mt-3 inline-block text-xs font-medium text-brand hover:underline">Open full signal analysis →</Link>
        </Card>

        <Card title="Recent sessions" action={<Link to="/patients" className="text-xs text-brand hover:underline">All patients</Link>} className="min-w-0">
          {recent === null ? (
            <div className="flex justify-center py-10"><Spinner size={20} /></div>
          ) : recent.length === 0 ? (
            <p className="py-8 text-center text-sm text-ink-faint">No sessions recorded yet.</p>
          ) : (
            <div className="divide-y divide-border-subtle">
              {recent.map(({ session, patient }) => (
                <Link key={session.id} to={`/patients/${patient.id}`} className="-mx-2 flex items-center justify-between gap-3 rounded-xl px-2 py-3 transition-colors first:pt-2 hover:bg-surface-hover">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-ink">{patient.name}</p>
                    <p className="truncate font-mono text-[11px] text-ink-faint">
                      {session.id} · {new Date(session.startedAt).toLocaleDateString()} · {Math.round(session.durationSeconds / 60)} min
                    </p>
                  </div>
                  <StatusBadge level={patient.riskFlag} />
                </Link>
              ))}
            </div>
          )}
        </Card>

        <Card tone="violet" title="Latest risk assessment" eyebrow={risk ? `${risk.modelName} v${risk.modelVersion}` : undefined} className="min-w-0">
          {!risk ? (
            <div className="flex justify-center py-10"><Spinner size={20} /></div>
          ) : (
            <div className="flex flex-wrap items-center gap-6">
              <RiskGauge probability={risk.probability} label="preterm probability" size={200} />
              <div className="min-w-[10rem] flex-1 space-y-2">
                <StatusBadge level={risk.riskCategory} label={risk.label} />
                {latestPatient && <p className="text-sm text-ink-muted">{latestPatient.name} · {latestPatient.gestationalAgeWeeks} wks</p>}
                <p className="text-xs text-ink-faint">Assessed {new Date(risk.timestamp).toLocaleString()}</p>
                {isDemoMode && <p className="text-xs text-status-demo">Demo output — not a clinical prediction.</p>}
                <Link to="/risk-assessment" className="inline-block text-xs font-medium text-brand hover:underline">Full risk assessment →</Link>
              </div>
            </div>
          )}
        </Card>
      </div>
    </div>
  )
}
