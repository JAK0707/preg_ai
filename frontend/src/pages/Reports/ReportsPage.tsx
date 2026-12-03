import { useEffect, useMemo, useState } from 'react'
import { downloadCsv } from '@/lib/download'
import { PageHeader } from '@/components/common/PageHeader'
import { Card } from '@/components/common/Card'
import type { Report } from '@/types'
import { reportService } from '@/services/reportService'
import { patientService } from '@/services/patientService'
import { StatusBadge } from '@/components/common/StatusBadge'
import { Spinner } from '@/components/common/Spinner'
import { useAppMode } from '@/context/AppModeContext'
import { ReportDetailDrawer } from '@/components/reports/ReportDetailDrawer'

export default function ReportsPage() {
  const [reports, setReports] = useState<Report[]>([])
  const [names, setNames] = useState<Record<string, string>>({})
  const [loading, setLoading] = useState(true)
  const [selected, setSelected] = useState<Report | null>(null)
  const { isDemoMode } = useAppMode()
  const [notice, setNotice] = useState<string | null>(null)

  useEffect(() => {
    reportService.list().then(async (rs) => {
      setReports(rs)
      const entries = await Promise.all(
        [...new Set(rs.map((r) => r.patientId))].map(async (id) => [id, (await patientService.get(id)).name] as const),
      )
      setNames(Object.fromEntries(entries))
      setLoading(false)
    })
  }, [])

  async function handleExport(e: React.MouseEvent, id: string) {
    e.stopPropagation()
    const url = await reportService.exportUrl(id)
    if (!url) {
      setNotice('PDF export needs the connected FastAPI backend. In demo mode you can still download the session summary as CSV.')
      return
    }
    window.open(url, '_blank')
  }

  const header = ['Report', 'Patient', 'Session', 'Created', 'Duration (min)', 'Signal quality (/100)', 'Risk category', 'Model']
  const rowOf = (r: Report) => [r.id, names[r.patientId] || r.patientId, r.sessionId, r.createdAt, Math.round(r.monitoringDurationSeconds / 60), r.signalQualityScore, r.riskCategory, `${r.modelName} v${r.modelVersion}`]
  const stats = useMemo(() => {
    const n = reports.length
    return {
      n,
      avgQ: n ? Math.round(reports.reduce((a, r) => a + r.signalQualityScore, 0) / n) : 0,
      flagged: reports.filter((r) => r.riskCategory !== 'normal').length,
    }
  }, [reports])

  return (
    <div className="space-y-6">
      <PageHeader
        title="Reports"
        subtitle="Session-wise summaries with signal quality and risk category. Open a row for details and the assistant."
        actions={
          <button onClick={() => downloadCsv('pregai-session-reports.csv', [header, ...reports.map(rowOf)])} disabled={!reports.length} className="btn-ghost disabled:opacity-50">
            Download all (CSV)
          </button>
        }
      />

      <div className="grid grid-cols-3 gap-4">
        <Card className="!p-4"><p className="text-xs text-ink-faint">Reports</p><p className="mt-1 font-display text-2xl font-bold text-ink">{stats.n}</p></Card>
        <Card className="!p-4"><p className="text-xs text-ink-faint">Average signal quality</p><p className="mt-1 font-display text-2xl font-bold text-ink">{stats.avgQ}<span className="text-sm text-ink-faint">/100</span></p></Card>
        <Card className="!p-4"><p className="text-xs text-ink-faint">Flagged above normal</p><p className="mt-1 font-display text-2xl font-bold text-ink">{stats.flagged}</p></Card>
      </div>

      {notice && <p role="status" className="rounded-xl border border-status-warning/30 bg-status-warning/5 px-4 py-3 text-xs text-ink-muted">{notice}</p>}

      {loading ? (
        <div className="flex justify-center py-16"><Spinner size={24} /></div>
      ) : (
        <div className="card overflow-hidden">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-border text-left text-xs text-ink-faint">
                <th className="px-4 py-3 font-medium">Patient</th>
                <th className="px-4 py-3 font-medium">Session</th>
                <th className="px-4 py-3 font-medium">Duration</th>
                <th className="px-4 py-3 font-medium">Signal Quality</th>
                <th className="px-4 py-3 font-medium">Risk</th>
                <th className="px-4 py-3 font-medium">Created</th>
                <th className="px-4 py-3 font-medium"></th>
              </tr>
            </thead>
            <tbody>
              {reports.map((r) => (
                <tr
                  key={r.id}
                  onClick={() => setSelected(r)}
                  className="cursor-pointer border-b border-border-subtle transition-colors last:border-0 hover:bg-surface-hover"
                >
                  <td className="px-4 py-3 text-ink">{names[r.patientId] || r.patientId}</td>
                  <td className="px-4 py-3 font-mono text-xs text-ink-muted">{r.sessionId}</td>
                  <td className="px-4 py-3 text-ink-muted">{Math.round(r.monitoringDurationSeconds / 60)} min</td>
                  <td className="px-4 py-3 text-ink-muted">{r.signalQualityScore}/100</td>
                  <td className="px-4 py-3"><StatusBadge level={r.riskCategory} /></td>
                  <td className="px-4 py-3 text-ink-muted">{new Date(r.createdAt).toLocaleDateString()}</td>
                  <td className="px-4 py-3 text-right">
                    <button onClick={(e) => { e.stopPropagation(); downloadCsv(`${r.sessionId}-summary.csv`, [header, rowOf(r)]) }} className="mr-3 text-xs font-medium text-brand hover:underline">
                      CSV
                    </button>
                    <button onClick={(e) => handleExport(e, r.id)} className="text-xs font-medium text-brand hover:underline">
                      PDF
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {isDemoMode && (
        <p className="text-xs text-ink-faint">
          PDF reports are generated by the FastAPI backend and are unavailable in Demo Mode. CSV summaries are built in the browser from the data shown above.
        </p>
      )}

      {selected && <ReportDetailDrawer report={selected} onClose={() => setSelected(null)} />}
    </div>
  )
}
