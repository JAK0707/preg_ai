import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { patientService } from '@/services/patientService'
import { PageHeader } from '@/components/common/PageHeader'
import type { Patient } from '@/types'
import { StatusBadge } from '@/components/common/StatusBadge'
import { EmptyState } from '@/components/common/EmptyState'
import { ErrorState } from '@/components/common/ErrorState'
import { Spinner } from '@/components/common/Spinner'
import type { RiskLevel } from '@/types'
import { createDemoPatient, listDemoPatients } from './demoPatients'

type SortKey = 'name' | 'gestationalAgeWeeks' | 'lastSessionAt'

export default function PatientsPage() {
  const [patients, setPatients] = useState<Patient[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [demoMode, setDemoMode] = useState(false)
  const [query, setQuery] = useState('')
  const [riskFilter, setRiskFilter] = useState<RiskLevel | 'all'>('all')
  const [sortKey, setSortKey] = useState<SortKey>('name')
  const [adding, setAdding] = useState(false)
  const navigate = useNavigate()

  const reload = useCallback(() => {
    setLoading(true)
    setError(null)
    patientService.list()
      .then((items) => { setPatients(items); setDemoMode(false) })
      .catch(() => { setPatients(listDemoPatients()); setDemoMode(true) })
      .finally(() => setLoading(false))
  }, [])

  useEffect(() => { reload() }, [reload])

  const filtered = useMemo(() => {
    let list = patients.filter((p) => p.name.toLowerCase().includes(query.toLowerCase()) || p.id.toLowerCase().includes(query.toLowerCase()))
    if (riskFilter !== 'all') list = list.filter((p) => p.riskFlag === riskFilter)
    list = [...list].sort((a, b) => {
      if (sortKey === 'name') return a.name.localeCompare(b.name)
      if (sortKey === 'gestationalAgeWeeks') return b.gestationalAgeWeeks - a.gestationalAgeWeeks
      return (b.lastSessionAt || '').localeCompare(a.lastSessionAt || '')
    })
    return list
  }, [patients, query, riskFilter, sortKey])

  return (
    <div className="space-y-5">
      <PageHeader
        title="Patients"
        subtitle={`${patients.length} patients registered`}
        actions={<button onClick={() => setAdding(true)} className="btn-primary">+ New patient</button>}
      />
      {demoMode && <p className="text-xs text-status-warning">Demo data · shown because patient records could not be loaded from the server.</p>}

      <div className="flex flex-wrap items-center gap-3">
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search by name or ID…"
          aria-label="Search patients" className="w-64 rounded-xl border border-border bg-surface-elevated px-3 py-2 text-sm text-ink placeholder:text-ink-faint focus:border-brand focus:outline-none"
        />
        <select
          value={riskFilter}
          onChange={(e) => setRiskFilter(e.target.value as RiskLevel | 'all')}
          className="rounded-xl border border-border bg-surface-elevated px-3 py-2 text-sm text-ink focus:border-brand focus:outline-none"
        >
          <option value="all">All risk levels</option>
          <option value="normal">Low</option>
          <option value="warning">Medium</option>
          <option value="critical">High</option>
        </select>
        <select
          value={sortKey}
          onChange={(e) => setSortKey(e.target.value as SortKey)}
          className="rounded-xl border border-border bg-surface-elevated px-3 py-2 text-sm text-ink focus:border-brand focus:outline-none"
        >
          <option value="name">Sort: Name</option>
          <option value="gestationalAgeWeeks">Sort: Gestational Age</option>
          <option value="lastSessionAt">Sort: Last Session</option>
        </select>
      </div>

      {loading ? (
        <div className="flex justify-center py-16"><Spinner size={24} /></div>
      ) : error ? (
        <ErrorState message={error} onRetry={reload} />
      ) : filtered.length === 0 ? (
        <EmptyState title="No patients found" description="Try adjusting your search or filters." />
      ) : (
        <div className="card overflow-hidden">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-border text-left text-xs text-ink-faint">
                <th className="px-4 py-3 font-medium">Patient</th>
                <th className="px-4 py-3 font-medium">Gestational Age</th>
                <th className="px-4 py-3 font-medium">Gravida / Para</th>
                <th className="px-4 py-3 font-medium">Clinician</th>
                <th className="px-4 py-3 font-medium">Last Session</th>
                <th className="px-4 py-3 font-medium">Risk</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((p) => (
                <tr key={p.id} onClick={() => navigate(`/patients/${p.id}`)} className="cursor-pointer border-b border-border-subtle transition-colors last:border-0 hover:bg-surface-hover">
                  <td className="px-4 py-3">
                    <Link to={`/patients/${p.id}`} className="font-medium text-ink hover:text-brand">
                      {p.name}
                    </Link>
                    <p className="text-xs text-ink-faint">{p.id} · Age {p.age}</p>
                  </td>
                  <td className="px-4 py-3 text-ink-muted">{p.gestationalAgeWeeks} wks</td>
                  <td className="px-4 py-3 text-ink-muted">G{p.gravida}P{p.para}</td>
                  <td className="px-4 py-3 text-ink-muted">{p.assignedClinician}</td>
                  <td className="px-4 py-3 text-ink-muted">
                    {p.lastSessionAt ? new Date(p.lastSessionAt).toLocaleDateString() : '—'}
                  </td>
                  <td className="px-4 py-3"><StatusBadge level={p.riskFlag} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {adding && <NewPatientDialog demoMode={demoMode} onClose={() => setAdding(false)} onCreated={(patient) => { setAdding(false); if (patient) setPatients((current) => [patient, ...current]); else reload() }} />}
    </div>
  )
}

function NewPatientDialog({ demoMode, onClose, onCreated }: { demoMode: boolean; onClose: () => void; onCreated: (patient?: Patient) => void }) {
  const [form, setForm] = useState({ name: '', age: '28', gestationalAgeWeeks: '30', gravida: '1', para: '0', assignedClinician: '' })
  const [saving, setSaving] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement>) => setForm((f) => ({ ...f, [k]: e.target.value }))

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    if (!form.name.trim()) return setErr('Please enter the patient’s name.')
    setSaving(true)
    setErr(null)
    if (demoMode) {
      onCreated(createDemoPatient({
        name: form.name.trim(), age: Number(form.age), gestationalAgeWeeks: Number(form.gestationalAgeWeeks),
        gravida: Number(form.gravida), para: Number(form.para), assignedClinician: form.assignedClinician,
      }))
      return
    }
    try {
      await patientService.create({
        name: form.name.trim(),
        age: Number(form.age),
        gestationalAgeWeeks: Number(form.gestationalAgeWeeks),
        gravida: Number(form.gravida),
        para: Number(form.para),
        assignedClinician: form.assignedClinician.trim() || undefined,
      })
      onCreated()
    } catch {
      setErr('Couldn’t create the patient. Please try again.')
      setSaving(false)
    }
  }
  const input = 'mt-1 w-full rounded-xl border border-border bg-surface-elevated px-3 py-2 text-sm text-ink focus:border-brand focus:outline-none'
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4" role="dialog" aria-modal="true" aria-label="New patient" onClick={onClose}>
      <form onSubmit={submit} onClick={(e) => e.stopPropagation()} className="card w-full max-w-md space-y-4 p-6">
        <h2 className="font-display text-xl font-bold text-ink">New patient</h2>
        <label className="block text-xs text-ink-faint">Full name<input autoFocus value={form.name} onChange={set('name')} className={input} /></label>
        <div className="grid grid-cols-2 gap-3">
          <label className="block text-xs text-ink-faint">Age<input type="number" min={14} max={60} value={form.age} onChange={set('age')} className={input} /></label>
          <label className="block text-xs text-ink-faint">Gestational age (weeks)<input type="number" min={1} max={45} value={form.gestationalAgeWeeks} onChange={set('gestationalAgeWeeks')} className={input} /></label>
          <label className="block text-xs text-ink-faint">Gravida<input type="number" min={1} value={form.gravida} onChange={set('gravida')} className={input} /></label>
          <label className="block text-xs text-ink-faint">Para<input type="number" min={0} value={form.para} onChange={set('para')} className={input} /></label>
        </div>
        <label className="block text-xs text-ink-faint">Assigned clinician (optional)<input value={form.assignedClinician} onChange={set('assignedClinician')} className={input} /></label>
        {err && <p role="alert" className="text-sm text-status-critical">{err}</p>}
        <div className="flex justify-end gap-2">
          <button type="button" onClick={onClose} className="btn-ghost">Cancel</button>
          <button type="submit" disabled={saving} className="btn-primary disabled:opacity-60">{saving ? 'Saving…' : 'Create patient'}</button>
        </div>
      </form>
    </div>
  )
}
