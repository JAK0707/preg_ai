import { Link } from 'react-router-dom'

export default function NotFoundPage() {
  return (
    <div className="flex h-screen flex-col items-center justify-center gap-3 bg-base text-center">
      <p className="font-display text-2xl font-semibold text-ink">Page not found</p>
      <p className="text-sm text-ink-muted">The page you're looking for doesn't exist.</p>
      <Link to="/dashboard" className="btn-primary mt-2">
        Back to Dashboard
      </Link>
    </div>
  )
}
