import type { ReactNode } from 'react'

const TONE = { default: '', amber: 'card-amber', violet: 'card-violet', emerald: 'card-emerald' } as const

export function Card({
  title,
  eyebrow,
  action,
  children,
  className = '',
  interactive = false,
  tone = 'default',
  onClick,
}: {
  title?: string
  eyebrow?: string
  action?: ReactNode
  children: ReactNode
  className?: string
  interactive?: boolean
  tone?: 'default' | 'amber' | 'violet' | 'emerald'
  onClick?: () => void
}) {
  return (
    <div
      onClick={onClick}
      className={`card ${TONE[tone]} p-6 transition-all duration-300 ${
        interactive
          ? 'cursor-pointer hover:-translate-y-0.5 hover:border-brand/40 hover:shadow-glow'
          : ''
      } ${className}`}
    >
      {(title || action) && (
        <div className="mb-5 flex items-start justify-between gap-3">
          <div>
            {eyebrow && <p className="text-xs text-ink-muted">{eyebrow}</p>}
            {title && <h3 className="text-base font-semibold text-ink">{title}</h3>}
          </div>
          {action}
        </div>
      )}
      {children}
    </div>
  )
}
