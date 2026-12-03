import { useEffect, useRef, useState } from 'react'
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom'
import gsap from 'gsap'
import { useAuth } from '@/context/AuthContext'
import { Spinner } from '@/components/common/Spinner'

const DEMO_ACCOUNTS = [
  { role: 'Dedicated remote simulation demo', email: 'demo@pregai.demo' },
  { role: 'Admin', email: 'admin@pregai.demo' },
  { role: 'Clinician', email: 'clinician@pregai.demo' },
  { role: 'Researcher', email: 'researcher@pregai.demo' },
]

export default function LoginPage() {
  const { user, login } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [status, setStatus] = useState<'idle' | 'loading' | 'error'>('idle')
  const [errorMsg, setErrorMsg] = useState('')
  const cardRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (cardRef.current) {
      gsap.fromTo(cardRef.current, { opacity: 0, y: 14 }, { opacity: 1, y: 0, duration: 0.6, ease: 'power2.out' })
    }
  }, [])

  if (user) {
    const from = (location.state as { from?: Location })?.from?.pathname || '/dashboard'
    return <Navigate to={from} replace />
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setStatus('loading')
    setErrorMsg('')
    try {
      await login(email, password)
      navigate('/dashboard', { replace: true })
    } catch (err) {
      setStatus('error')
      setErrorMsg(
        err instanceof Error && err.message === 'INVALID_CREDENTIALS'
          ? 'Incorrect email or password. Please try again.'
          : 'Unable to reach the authentication service. The backend may be unavailable.',
      )
    }
  }

  return (
    <div className="relative flex min-h-screen items-center justify-center overflow-hidden bg-base px-4">
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_50%_0%,rgb(var(--c-brand)/0.12),transparent_55%)]" aria-hidden />
      <div className="relative w-full max-w-md">
        <div className="mb-8 flex flex-col items-center gap-3 text-center">
          <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-brand-fade text-brand shadow-glow-sm">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="h-5 w-5">
              <path d="M3 14h3l2-6 4 12 3-9 2 3h4" />
            </svg>
          </div>
          <div>
            <h1 className="font-display text-3xl font-bold text-ink">PREG AI</h1>
            <p className="mt-1 text-sm text-ink-muted">EHG-based pregnancy monitoring platform</p>
          </div>
        </div>

        <div ref={cardRef} className="card p-7">
          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="mb-1.5 block text-xs font-medium text-ink-muted">Email</label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="clinician@pregai.demo"
                className="w-full rounded-xl border border-border bg-surface-elevated px-3 py-2 text-sm text-ink placeholder:text-ink-faint focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/20"
              />
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-medium text-ink-muted">Password</label>
              <input
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="w-full rounded-xl border border-border bg-surface-elevated px-3 py-2 text-sm text-ink placeholder:text-ink-faint focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/20"
              />
            </div>

            {status === 'error' && (
              <div className="rounded-xl border border-status-critical/30 bg-status-critical/10 px-3 py-2 text-xs text-status-critical">
                {errorMsg}
              </div>
            )}

            <button
              type="submit"
              disabled={status === 'loading'}
              className="btn-primary w-full disabled:opacity-60"
            >
              {status === 'loading' && <Spinner size={14} />}
              {status === 'loading' ? 'Signing in…' : 'Sign in'}
            </button>
          </form>
        </div>

        <div className="mt-5 rounded-xl border border-border-subtle bg-surface/50 p-3">
          <p className="mb-2 text-[11px] font-medium uppercase tracking-wide text-ink-faint">Demo accounts (password: demo1234)</p>
          <div className="space-y-1">
            {DEMO_ACCOUNTS.map((a) => (
              <button
                key={a.email}
                type="button"
              onClick={() => { setEmail(a.email); setPassword('demo1234') }}
                className="flex w-full items-center justify-between rounded px-2 py-1 text-left text-xs text-ink-muted transition-colors hover:bg-surface-hover hover:text-ink"
              >
                <span>{a.role}</span>
                <span className="font-mono text-[11px] text-ink-faint">{a.email}</span>
              </button>
            ))}
          </div>
        </div>
        <Link to="/" className="mt-6 block text-center text-xs text-ink-faint hover:text-ink">← Back to home</Link>
      </div>
    </div>
  )
}
