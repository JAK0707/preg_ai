import { useEffect, useMemo, useState } from 'react'
import { Bar, BarChart, CartesianGrid, Cell, Line, LineChart, Pie, PieChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { usePatients } from '@/hooks/usePatients'
import { useChartColors } from '@/hooks/useChartColors'
import { useAppMode } from '@/context/AppModeContext'
import { riskService } from '@/services/riskService'
import type { RiskAssessment } from '@/types'
import { Card } from '@/components/common/Card'
import { PageHeader } from '@/components/common/PageHeader'
import { StatusBadge } from '@/components/common/StatusBadge'
import { Spinner } from '@/components/common/Spinner'
import { ErrorState } from '@/components/common/ErrorState'
import { RiskGauge } from '@/components/charts/RiskGauge'
import { axisProps, tooltipProps } from '@/components/charts/chartStyle'

export default function RiskAssessmentPage() {
  const c = useChartColors()
  const { isDemoMode } = useAppMode()
  const { patients } = usePatients()
  const [selectedId, setSelectedId] = useState('')
  const [risk, setRisk] = useState<RiskAssessment | null>(null)
  const [history, setHistory] = useState<RiskAssessment[]>([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState(false)
  const [retry, setRetry] = useState(0)

  useEffect(() => {
    if (!selectedId && patients[0]) setSelectedId(patients[0].id)
  }, [patients, selectedId])

  useEffect(() => {
    if (!selectedId) return
    let cancelled = false
    setLoading(true)
    setError(false)
    Promise.all([riskService.getForSession(`SES-${selectedId}-latest`, selectedId), riskService.history(selectedId)])
      .then(([r, h]) => {
        if (cancelled) return
        // Most recent history entry is the current assessment, keeping gauge and trend consistent.
        setRisk(h[0] ?? r)
        setHistory(h)
      })
      .catch(() => !cancelled && setError(true))
      .finally(() => !cancelled && setLoading(false))
    return () => { cancelled = true }
  }, [selectedId, retry])

  const patient = patients.find((p) => p.id === selectedId)
  const trend = useMemo(
    () => [...history].sort((a, b) => a.timestamp.localeCompare(b.timestamp)).map((h) => ({ date: new Date(h.timestamp).toLocaleDateString(undefined, { month: 'short', day: 'numeric' }), probability: Math.round(h.probability * 100) })),
    [history],
  )
  const importance = useMemo(() => (risk ? [...risk.contributingFeatures].sort((a, b) => b.weight - a.weight).map((f) => ({ name: f.name, weight: Math.round(f.weight * 100), value: f.value })) : []), [risk])
  const hasEffects = !!risk?.contributingFeatures.some((f) => f.effect !== undefined)
  const contributions = useMemo(
    () => (risk ? risk.contributingFeatures.map((f) => ({ name: f.name, effect: Number(((f.effect ?? f.weight) * 100).toFixed(1)) })).sort((a, b) => b.effect - a.effect) : []),
    [risk],
  )
  const termProb = risk ? 1 - risk.probability : 0
  const split = risk ? [{ name: 'Preterm', value: Math.round(risk.probability * 100), fill: c.purple }, { name: 'Term', value: Math.round(termProb * 100), fill: c.brand }] : []

  return (
    <div className="space-y-6">
      <PageHeader
        title="Risk Assessment"
        subtitle="AI-assisted term vs. preterm risk estimate with the signal features behind it."
        actions={
          <select value={selectedId} onChange={(e) => setSelectedId(e.target.value)} aria-label="Patient" className="rounded-xl border border-border bg-surface-elevated px-3 py-2.5 text-sm text-ink focus:border-brand focus:outline-none">
            {patients.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select>
        }
      />

      {isDemoMode && (
        <div role="note" className="rounded-xl border border-status-demo/30 bg-status-demo/5 px-4 py-3 text-xs text-ink-muted">
          <strong className="text-status-demo">Demo output.</strong> The numbers on this page come from the demo data service. They are not predictions from a trained model and must not be read as patient results. Live mode shows whatever the backend returns.
        </div>
      )}
      <div className="rounded-xl border border-status-warning/30 bg-status-warning/5 px-4 py-3 text-xs text-ink-muted">
        <strong className="text-status-warning">Decision support, not diagnosis.</strong> PREG AI supports research and clinical decision-making. It does not replace professional medical judgment.
      </div>

      {error ? (
        <ErrorState message="Couldn’t load the risk assessment." onRetry={() => setRetry((n) => n + 1)} />
      ) : loading || !risk ? (
        <div className="flex justify-center py-20"><Spinner size={24} /></div>
      ) : (
        <>
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
            <Card tone="violet" title="Preterm birth probability" eyebrow={`Session ${risk.sessionId}`} className="min-w-0">
              <div className="flex flex-col items-center">
                <RiskGauge probability={risk.probability} label="preterm probability" size={280} />
                <StatusBadge level={risk.riskCategory} label={risk.label} />
              </div>
            </Card>

            <Card title="Term vs. preterm" eyebrow="Probability split" className="min-w-0">
              <div className="relative">
                <ResponsiveContainer width="100%" height={220}>
                  <PieChart>
                    <Pie data={split} dataKey="value" innerRadius={62} outerRadius={90} paddingAngle={3} stroke="none" isAnimationActive={false}>
                      {split.map((s) => <Cell key={s.name} fill={s.fill} />)}
                    </Pie>
                    <Tooltip {...tooltipProps(c)} formatter={(v: number) => `${v}%`} />
                  </PieChart>
                </ResponsiveContainer>
                <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
                  <p className="font-display text-3xl font-bold tabular text-ink">{split[0]?.value}%</p>
                  <p className="text-xs text-ink-faint">preterm</p>
                </div>
              </div>
              <div className="flex justify-center gap-5 text-xs text-ink-muted">
                {split.map((s) => <span key={s.name} className="flex items-center gap-1.5"><span className="h-2 w-2 rounded-full" style={{ background: s.fill }} />{s.name} {s.value}%</span>)}
              </div>
            </Card>

            <Card title="Model confidence" eyebrow={`${risk.modelName} v${risk.modelVersion}`} className="min-w-0">
              {risk.confidence !== undefined ? (
                <>
                  <p className="font-display text-5xl font-bold tabular text-ink">{Math.round(risk.confidence * 100)}<span className="text-xl text-ink-faint">%</span></p>
                  <div className="mt-4 h-2 overflow-hidden rounded-full bg-surface-elevated" role="meter" aria-valuenow={Math.round(risk.confidence * 100)} aria-valuemin={0} aria-valuemax={100} aria-label="Model confidence">
                    <div className="h-full rounded-full bg-brand transition-all duration-700" style={{ width: `${risk.confidence * 100}%` }} />
                  </div>
                  <p className="mt-3 text-xs text-ink-faint">Confidence in this prediction as reported by the model; it is not the probability of an outcome.</p>
                </>
              ) : (
                <p className="py-6 text-sm text-ink-faint">The backend did not report a confidence value for this assessment.</p>
              )}
              <dl className="mt-5 space-y-2 border-t border-border-subtle pt-4 text-sm">
                <div className="flex justify-between"><dt className="text-ink-faint">Assessed</dt><dd className="text-ink">{new Date(risk.timestamp).toLocaleString()}</dd></div>
                {patient && <div className="flex justify-between"><dt className="text-ink-faint">Gestational age</dt><dd className="text-ink">{patient.gestationalAgeWeeks} wks</dd></div>}
              </dl>
            </Card>
          </div>

          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <Card title="Historical risk trend" eyebrow="Preterm probability per assessment" className="min-w-0">
              {trend.length < 2 ? (
                <p className="py-12 text-center text-sm text-ink-faint">Not enough prior assessments for a trend.</p>
              ) : (
                <ResponsiveContainer width="100%" height={260}>
                  <LineChart data={trend} margin={{ top: 8, right: 8, bottom: 0, left: 0 }}>
                    <CartesianGrid stroke={c.grid} strokeDasharray="3 3" vertical={false} />
                    <XAxis dataKey="date" {...axisProps(c)} />
                    <YAxis domain={[0, 100]} unit="%" {...axisProps(c)} axisLine={false} width={40} />
                    <Tooltip {...tooltipProps(c)} formatter={(v: number) => [`${v}%`, 'Preterm probability']} />
                    <Line dataKey="probability" stroke={c.purple} strokeWidth={2.25} dot={{ r: 3.5, fill: c.purple }} activeDot={{ r: 5 }} isAnimationActive={false} />
                  </LineChart>
                </ResponsiveContainer>
              )}
            </Card>

            <Card title="Feature importance" eyebrow="Relative weight in the model output" className="min-w-0">
              <ResponsiveContainer width="100%" height={260}>
                <BarChart data={importance} layout="vertical" margin={{ top: 4, right: 16, bottom: 0, left: 0 }}>
                  <CartesianGrid stroke={c.grid} strokeDasharray="3 3" horizontal={false} />
                  <XAxis type="number" unit="%" {...axisProps(c)} />
                  <YAxis type="category" dataKey="name" width={130} {...axisProps(c)} axisLine={false} />
                  <Tooltip {...tooltipProps(c)} cursor={{ fill: 'rgb(var(--c-surface-hover) / 0.4)' }} formatter={(v: number, _n, p) => [`${v}% (value ${p.payload.value})`, 'Weight']} />
                  <Bar dataKey="weight" fill={c.brand} radius={[0, 8, 8, 0]} isAnimationActive={false} />
                </BarChart>
              </ResponsiveContainer>
            </Card>

            <Card title="Risk factor contributions" eyebrow={hasEffects ? 'Signed effect on the preterm estimate (pp)' : 'Magnitude only — direction not reported'} className="min-w-0">
              <ResponsiveContainer width="100%" height={260}>
                <BarChart data={contributions} layout="vertical" margin={{ top: 4, right: 16, bottom: 0, left: 0 }}>
                  <CartesianGrid stroke={c.grid} strokeDasharray="3 3" horizontal={false} />
                  <XAxis type="number" {...axisProps(c)} />
                  <YAxis type="category" dataKey="name" width={130} {...axisProps(c)} axisLine={false} />
                  <ReferenceLine x={0} stroke={c.axisLine} />
                  <Tooltip {...tooltipProps(c)} cursor={{ fill: 'rgb(var(--c-surface-hover) / 0.4)' }} formatter={(v: number) => [`${v > 0 ? '+' : ''}${v} pp`, v >= 0 ? 'Raises risk' : 'Lowers risk']} />
                  <Bar dataKey="effect" radius={4} isAnimationActive={false}>
                    {contributions.map((d) => <Cell key={d.name} fill={d.effect >= 0 ? c.purple : c.brand} />)}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
              {hasEffects && <p className="mt-2 text-xs text-ink-faint"><span className="text-purple">■</span> raises estimated risk · <span className="text-brand">■</span> lowers it</p>}
            </Card>

            <Card title="Assessment summary" className="min-w-0">
              <p className="text-sm leading-relaxed text-ink-muted">
                For <span className="text-ink">{patient?.name ?? 'this patient'}</span>{patient ? ` (${patient.gestationalAgeWeeks} weeks)` : ''}, <span className="text-ink">{risk.modelName} v{risk.modelVersion}</span> estimated a{' '}
                <span className="text-ink">{Math.round(risk.probability * 100)}%</span> preterm probability, categorised as <span className="text-ink">{risk.label}</span>
                {risk.confidence !== undefined && <> with <span className="text-ink">{Math.round(risk.confidence * 100)}%</span> reported model confidence</>}.
                {importance[0] && <> The most influential input was <span className="text-ink">{importance[0].name}</span> ({importance[0].value}).</>}
                {history.length > 1 && <> This is assessment {history.length} on record.</>}
              </p>
              <ul className="mt-4 space-y-2 border-t border-border-subtle pt-4 text-sm text-ink-muted">
                <li>• Interpret together with clinical examination and history.</li>
                <li>• Low signal quality at acquisition reduces the reliability of any estimate.</li>
                {isDemoMode && <li className="text-status-demo">• Demo mode: generated for interface demonstration only.</li>}
              </ul>
            </Card>
          </div>

          <Card title="Assessment history" eyebrow="Most recent first">
            <div className="overflow-x-auto">
              <table className="w-full min-w-[480px] text-sm">
                <thead><tr className="text-left text-xs text-ink-faint"><th className="pb-2 font-medium">Date</th><th className="pb-2 font-medium">Probability</th><th className="pb-2 font-medium">Category</th><th className="pb-2 font-medium">Model</th></tr></thead>
                <tbody>
                  {history.map((h) => (
                    <tr key={h.sessionId} className="border-t border-border-subtle">
                      <td className="py-2.5 text-ink">{new Date(h.timestamp).toLocaleDateString()}</td>
                      <td className="py-2.5 font-mono text-ink">{Math.round(h.probability * 100)}%</td>
                      <td className="py-2.5"><StatusBadge level={h.riskCategory} label={h.label} /></td>
                      <td className="py-2.5 text-ink-muted">{h.modelName} v{h.modelVersion}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        </>
      )}
    </div>
  )
}
