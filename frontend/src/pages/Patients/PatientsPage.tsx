import { useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { patientService } from '@/services/patientService'
import { PageHeader } from '@/components/common/PageHeader'
import { usePatients } from '@/hooks/usePatients'
import { StatusBadge } from '@/components/common/StatusBadge'
import { EmptyState } from '@/components/common/EmptyState'
import { ErrorState } from '@/components/common/ErrorState'
import { Spinner } from '@/components/common/Spinner'
import { useAuth } from '@/context/AuthContext'
import type { Patient, RiskLevel } from '@/types'

type SortKey = 'name' | 'gestationalAgeWeeks' | 'lastSessionAt'

// Frontend-only examples for the admin patients list. These records are never
// sent to the API or included in the shared mock patient service.
const ADMIN_SAMPLE_PATIENTS: Patient[] = [
  {
    id: 'SAMPLE-PT-001', name: 'Aarohi Mehta', age: 29, gestationalAgeWeeks: 31,
    gravida: 2, para: 1, riskFlag: 'normal', lastSessionAt: '2026-11-29T09:30:00.000Z',
    assignedClinician: 'Dr. R. Chandran', tags: ['sample'],
  },
  {
    id: 'SAMPLE-PT-002', name: 'Ishita Rao', age: 26, gestationalAgeWeeks: 35,
    gravida: 1, para: 0, riskFlag: 'warning', lastSessionAt: '2026-11-28T14:15:00.000Z',
    assignedClinician: 'Dr. R. Chandran', tags: ['sample', 'follow-up'],
  },
  {
    id: 'SAMPLE-PT-003', name: 'Naina Kapoor', age: 33, gestationalAgeWeeks: 27,
    gravida: 3, para: 2, riskFlag: 'critical', lastSessionAt: '2026-11-27T11:00:00.000Z',
    assignedClinician: 'Dr. R. Chandran', tags: ['sample', 'high-risk'],
  },
  {
    id: 'SAMPLE-PT-004', name: 'Sara Thomas', age: 24, gestationalAgeWeeks: 22,
    gravida: 1, para: 0, riskFlag: 'normal', lastSessionAt: null,
    assignedClinician: 'Unassigned', tags: ['sample'],
  },
  {
    id: 'SAMPLE-PT-005', name: 'Diya Menon', age: 31, gestationalAgeWeeks: 29,
    gravida: 2, para: 1, riskFlag: 'warning', lastSessionAt: '2026-11-26T08:45:00.000Z',
    assignedClinician: 'Dr. R. Chandran', tags: ['sample', 'monitor'],
  },
  {
    id: 'SAMPLE-PT-006', name: 'Mira Das', age: 27, gestationalAgeWeeks: 33,
    gravida: 1, para: 0, riskFlag: 'normal', lastSessionAt: '2026-11-25T13:20:00.000Z',
    assignedClinician: 'Dr. R. Chandran', tags: ['sample'],
  },
  {
    id: 'SAMPLE-PT-007', name: 'Leela Nambiar', age: 35, gestationalAgeWeeks: 36,
    gravida: 4, para: 2, riskFlag: 'critical', lastSessionAt: '2026-11-24T10:10:00.000Z',
    assignedClinician: 'Dr. R. Chandran', tags: ['sample', 'high-risk'],
  },
  {
    id: 'SAMPLE-PT-008', name: 'Pooja Sethi', age: 23, gestationalAgeWeeks: 25,
    gravida: 1, para: 0, riskFlag: 'normal', lastSessionAt: '2026-11-23T16:00:00.000Z',
    assignedClinician: 'Unassigned', tags: ['sample'],
  },
  {
    id: 'SAMPLE-PT-009', name: 'Anika Bose', age: 30, gestationalAgeWeeks: 32,
    gravida: 2, para: 1, riskFlag: 'warning', lastSessionAt: '2026-11-22T07:35:00.000Z',
    assignedClinician: 'Dr. R. Chandran', tags: ['sample', 'follow-up'],
  },
  {
    id: 'SAMPLE-PT-010', name: 'Tara Kulkarni', age: 28, gestationalAgeWeeks: 20,
    gravida: 1, para: 0, riskFlag: 'normal', lastSessionAt: null,
    assignedClinician: 'Unassigned', tags: ['sample'],
  },
  {
    id: 'SAMPLE-PT-011', name: 'Rhea Malhotra', age: 32, gestationalAgeWeeks: 30,
    gravida: 2, para: 1, riskFlag: 'normal', lastSessionAt: '2026-11-21T12:10:00.000Z',
    assignedClinician: 'Dr. R. Chandran', tags: ['sample'],
  },
  {
    id: 'SAMPLE-PT-012', name: 'Aditi Pillai', age: 25, gestationalAgeWeeks: 34,
    gravida: 1, para: 0, riskFlag: 'warning', lastSessionAt: '2026-11-20T09:25:00.000Z',
    assignedClinician: 'Dr. R. Chandran', tags: ['sample', 'follow-up'],
  },
  {
    id: 'SAMPLE-PT-013', name: 'Zoya Khan', age: 30, gestationalAgeWeeks: 28,
    gravida: 3, para: 2, riskFlag: 'normal', lastSessionAt: '2026-11-19T15:40:00.000Z',
    assignedClinician: 'Dr. R. Chandran', tags: ['sample'],
  },
  {
    id: 'SAMPLE-PT-014', name: 'Kritika Sen', age: 27, gestationalAgeWeeks: 37,
    gravida: 2, para: 1, riskFlag: 'critical', lastSessionAt: '2026-11-18T08:00:00.000Z',
    assignedClinician: 'Dr. R. Chandran', tags: ['sample', 'high-risk'],
  },
  {
    id: 'SAMPLE-PT-015', name: 'Myra Fernandes', age: 22, gestationalAgeWeeks: 24,
    gravida: 1, para: 0, riskFlag: 'normal', lastSessionAt: null,
    assignedClinician: 'Unassigned', tags: ['sample'],
  },
  {
    id: 'SAMPLE-PT-016', name: 'Saanvi Ghosh', age: 34, gestationalAgeWeeks: 32,
    gravida: 3, para: 1, riskFlag: 'warning', lastSessionAt: '2026-11-17T13:50:00.000Z',
    assignedClinician: 'Dr. R. Chandran', tags: ['sample', 'monitor'],
  },
  {
    id: 'SAMPLE-PT-017', name: 'Ira Chawla', age: 26, gestationalAgeWeeks: 21,
    gravida: 1, para: 0, riskFlag: 'normal', lastSessionAt: '2026-11-16T10:30:00.000Z',
    assignedClinician: 'Unassigned', tags: ['sample'],
  },
  {
    id: 'SAMPLE-PT-018', name: 'Veda Iyer', age: 31, gestationalAgeWeeks: 35,
    gravida: 2, para: 1, riskFlag: 'critical', lastSessionAt: '2026-11-15T07:45:00.000Z',
    assignedClinician: 'Dr. R. Chandran', tags: ['sample', 'high-risk'],
  },
  {
    id: 'SAMPLE-PT-019', name: 'Alisha Dutta', age: 28, gestationalAgeWeeks: 26,
    gravida: 1, para: 0, riskFlag: 'normal', lastSessionAt: '2026-11-14T11:20:00.000Z',
    assignedClinician: 'Dr. R. Chandran', tags: ['sample'],
  },
  {
    id: 'SAMPLE-PT-020', name: 'Nidhi Bhat', age: 36, gestationalAgeWeeks: 38,
    gravida: 4, para: 3, riskFlag: 'warning', lastSessionAt: '2026-11-13T16:05:00.000Z',
    assignedClinician: 'Dr. R. Chandran', tags: ['sample', 'follow-up'],
  },
]

export default function PatientsPage() {
  const { user } = useAuth()
  const { patients, loading, error, reload } = usePatients()
  const [query, setQuery] = useState('')
  const [riskFilter, setRiskFilter] = useState<RiskLevel | 'all'>('all')
  const [sortKey, setSortKey] = useState<SortKey>('name')
  const [adding, setAdding] = useState(false)
  const navigate = useNavigate()
  const visiblePatients = user?.role === 'admin'
    ? [...patients, ...ADMIN_SAMPLE_PATIENTS]
    : patients

  const filtered = useMemo(() => {
    let list = visiblePatients.filter((p) => p.name.toLowerCase().includes(query.toLowerCase()) || p.id.toLowerCase().includes(query.toLowerCase()))
    if (riskFilter !== 'all') list = list.filter((p) => p.riskFlag === riskFilter)
    list = [...list].sort((a, b) => {
      if (sortKey === 'name') return a.name.localeCompare(b.name)
      if (sortKey === 'gestationalAgeWeeks') return b.gestationalAgeWeeks - a.gestationalAgeWeeks
      return (b.lastSessionAt || '').localeCompare(a.lastSessionAt || '')
    })
    return list
  }, [visiblePatients, query, riskFilter, sortKey])

  return (
    <div className="space-y-5">
      <PageHeader
        title="Patients"
        subtitle={`${visiblePatients.length} patients registered`}
        actions={<button onClick={() => setAdding(true)} className="btn-primary">+ New patient</button>}
      />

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
          <option value="normal">Normal</option>
          <option value="warning">Needs Attention</option>
          <option value="critical">Critical</option>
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
      ) : error && visiblePatients.length === 0 ? (
        <ErrorState message={error} onRetry={reload} />
      ) : (
        <>
          {filtered.length === 0 ? (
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
                <tr key={p.id} onClick={() => { if (!p.id.startsWith('SAMPLE-')) navigate(`/patients/${p.id}`) }} className={`border-b border-border-subtle transition-colors last:border-0 hover:bg-surface-hover ${p.id.startsWith('SAMPLE-') ? '' : 'cursor-pointer'}`}>
                  <td className="px-4 py-3">
                    {p.id.startsWith('SAMPLE-') ? (
                      <span className="font-medium text-ink">{p.name}</span>
                    ) : (
                      <Link to={`/patients/${p.id}`} className="font-medium text-ink hover:text-brand">{p.name}</Link>
                    )}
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
        </>
      )}
      {adding && <NewPatientDialog onClose={() => setAdding(false)} onCreated={() => { setAdding(false); reload() }} />}
    </div>
  )
}

function NewPatientDialog({ onClose, onCreated }: { onClose: () => void; onCreated: () => void }) {
  const [form, setForm] = useState({ name: '', age: '28', gestationalAgeWeeks: '30', gravida: '1', para: '0', assignedClinician: '' })
  const [saving, setSaving] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement>) => setForm((f) => ({ ...f, [k]: e.target.value }))

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    if (!form.name.trim()) return setErr('Please enter the patient’s name.')
    setSaving(true)
    setErr(null)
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
