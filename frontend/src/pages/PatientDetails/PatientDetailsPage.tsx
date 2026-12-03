import { Link, useNavigate, useParams } from 'react-router-dom'
import { Card } from '@/components/common/Card'
import { StatusBadge } from '@/components/common/StatusBadge'
import { Spinner } from '@/components/common/Spinner'
import { ErrorState } from '@/components/common/ErrorState'
import { monitoringService } from '@/services/monitoringService'
import { useEffect, useState } from 'react'
import { riskService } from '@/services/riskService'
import { reportService } from '@/services/reportService'
import type { Report, RiskAssessment } from '@/types'
import type { MonitoringSession, Patient } from '@/types'
import { demoSessions, findDemoPatient } from '@/pages/Patients/demoPatients'
import { patientService } from '@/services/patientService'

export default function PatientDetailsPage() {
  const { id } = useParams<{ id: string }>()
  const [patient, setPatient] = useState<Patient | null>(null)
  const [sessions, setSessions] = useState<MonitoringSession[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [demoRecord, setDemoRecord] = useState(false)
  const navigate = useNavigate()
  const [starting, setStarting] = useState(false)
  const [assessments, setAssessments] = useState<RiskAssessment[]>([])
  const [reports, setReports] = useState<Report[]>([])

  useEffect(() => {
    if (!id) return
    setLoading(true)
    setError(null)
    setDemoRecord(false)
    patientService.get(id)
      .then((record) => {
        setPatient(record)
        return patientService.sessions(id).then(setSessions).catch(() => setSessions([]))
      })
      .catch(() => {
        const record = findDemoPatient(id)
        if (record) {
          setPatient(record)
          setSessions(demoSessions(id))
          setDemoRecord(true)
        } else {
          setError('Unable to load this patient.')
        }
      })
      .finally(() => setLoading(false))
  }, [id])

  useEffect(() => {
    if (!id) return
    riskService.history(id).then(setAssessments).catch(() => setAssessments([]))
    reportService.list().then((rs) => setReports(rs.filter((r) => r.patientId === id))).catch(() => setReports([]))
  }, [id])

  if (loading) return <div className="flex justify-center py-16"><Spinner size={24} /></div>
  if (error || !patient) return <ErrorState message={error || 'Patient not found.'} />

  async function handleStartMonitoring() {
    if (!patient) return
    setStarting(true)
    try {
      const session = await monitoringService.start(patient.id)
      navigate(`/monitoring/${session.id}`)
    } finally {
      setStarting(false)
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <Link to="/patients" className="text-xs text-ink-faint hover:text-ink">← Back to Patients</Link>
      </div>

      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="flex items-center gap-3">
            <h1 className="font-display text-3xl font-bold tracking-tight text-ink">{patient.name}</h1>
            <StatusBadge level={patient.riskFlag} />
            {demoRecord && <span className="rounded-full border border-status-warning/30 bg-status-warning/10 px-2 py-0.5 text-xs text-status-warning">Demo data</span>}
          </div>
          <p className="mt-1.5 text-base text-ink-muted">
            {patient.id} · Age {patient.age} · {patient.gestationalAgeWeeks} weeks gestation · G{patient.gravida}P{patient.para}
          </p>
        </div>
        <button
          onClick={handleStartMonitoring}
          disabled={starting}
          className="btn-primary disabled:opacity-60"
        >
          {starting && <Spinner size={14} />}
          Start Monitoring
        </button>
      </div>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
        <Card title="Patient Information" className="xl:col-span-1">
          <dl className="space-y-3 text-sm">
            <div className="flex justify-between"><dt className="text-ink-faint">Assigned clinician</dt><dd className="text-ink">{patient.assignedClinician}</dd></div>
            <div className="flex justify-between"><dt className="text-ink-faint">Gravida / Para</dt><dd className="text-ink">G{patient.gravida}P{patient.para}</dd></div>
            <div className="flex justify-between"><dt className="text-ink-faint">Gestational age</dt><dd className="text-ink">{patient.gestationalAgeWeeks} weeks</dd></div>
            <div className="flex justify-between"><dt className="text-ink-faint">Trimester</dt><dd className="text-ink">{patient.gestationalAgeWeeks < 14 ? 'First' : patient.gestationalAgeWeeks < 28 ? 'Second' : 'Third'}</dd></div>
            <div className="flex justify-between"><dt className="text-ink-faint">Est. due date</dt><dd className="text-ink">{new Date(Date.now() + Math.max(0, 40 - patient.gestationalAgeWeeks) * 7 * 86_400_000).toLocaleDateString()}</dd></div>
            <div className="flex justify-between"><dt className="text-ink-faint">Last session</dt><dd className="text-ink">{patient.lastSessionAt ? new Date(patient.lastSessionAt).toLocaleDateString() : '—'}</dd></div>
          </dl>
          {patient.tags.length > 0 && (
            <div className="mt-4 flex flex-wrap gap-1.5 border-t border-border-subtle pt-4">
              {patient.tags.map((t) => (
                <span key={t} className="rounded border border-border px-2 py-0.5 text-xs capitalize text-ink-muted">{t}</span>
              ))}
            </div>
          )}
        </Card>

        <Card title="Monitoring History" className="xl:col-span-2">
          <div className="divide-y divide-border-subtle">
            {sessions.map((s) => (
              <div key={s.id} className="flex items-center justify-between py-3 first:pt-0 last:pb-0">
                <div>
                  <p className="text-sm text-ink">{new Date(s.startedAt).toLocaleString()}</p>
                  <p className="text-xs text-ink-faint">
                    Duration {Math.round(s.durationSeconds / 60)} min · {s.status}
                  </p>
                </div>
                <Link to={`/monitoring/${s.id}`} className="text-xs font-medium text-brand hover:underline">
                  View session →
                </Link>
              </div>
            ))}
            {sessions.length === 0 && <p className="py-6 text-center text-sm text-ink-faint">No monitoring sessions yet.</p>}
          </div>
        </Card>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Card title="Historical assessments" eyebrow="Preterm probability">
          {assessments.length === 0 ? (
            <p className="py-6 text-center text-sm text-ink-faint">No assessments yet.</p>
          ) : (
            <div className="divide-y divide-border-subtle">
              {assessments.map((a) => (
                <div key={a.sessionId} className="flex items-center justify-between py-3 first:pt-0 last:pb-0">
                  <div>
                    <p className="text-sm text-ink">{new Date(a.timestamp).toLocaleDateString()}</p>
                    <p className="text-xs text-ink-faint">{a.modelName} v{a.modelVersion}</p>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="font-mono text-sm text-ink">{Math.round(a.probability * 100)}%</span>
                    <StatusBadge level={a.riskCategory} label={a.label} />
                  </div>
                </div>
              ))}
            </div>
          )}
          <Link to="/risk-assessment" className="mt-3 inline-block text-xs font-medium text-brand hover:underline">Open risk assessment →</Link>
        </Card>
        <Card title="Reports">
          {reports.length === 0 ? (
            <p className="py-6 text-center text-sm text-ink-faint">No reports for this patient.</p>
          ) : (
            <div className="divide-y divide-border-subtle">
              {reports.map((r) => (
                <div key={r.id} className="flex items-center justify-between py-3 first:pt-0 last:pb-0">
                  <div>
                    <p className="font-mono text-xs text-ink">{r.sessionId}</p>
                    <p className="text-xs text-ink-faint">{new Date(r.createdAt).toLocaleDateString()} · quality {r.signalQualityScore}/100</p>
                  </div>
                  <StatusBadge level={r.riskCategory} />
                </div>
              ))}
            </div>
          )}
          <Link to="/reports" className="mt-3 inline-block text-xs font-medium text-brand hover:underline">All reports →</Link>
        </Card>
      </div>
    </div>
  )
}
