import { lazy, Suspense } from 'react'
import { Spinner } from '@/components/common/Spinner'
import type { ComponentProps } from 'react'

// Three.js is heavy — load it only when this viewer actually mounts.
const ElectrodePlacementModel = lazy(() =>
  import('./ElectrodePlacementModel').then((m) => ({ default: m.ElectrodePlacementModel })),
)

export function LazyElectrodePlacementModel(props: ComponentProps<typeof ElectrodePlacementModel>) {
  return (
    <Suspense
      fallback={
        <div
          style={{ height: props.height ?? 380 }}
          className="flex items-center justify-center rounded-2xl border border-border-subtle bg-surface-elevated"
        >
          <Spinner size={22} />
        </div>
      }
    >
      <ElectrodePlacementModel {...props} />
    </Suspense>
  )
}
