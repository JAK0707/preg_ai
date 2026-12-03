import { useState } from 'react'
import { ELECTRODE_POINTS } from './electrodePoints'
import { LazyElectrodePlacementModel } from './LazyElectrodePlacementModel'
import type { ViewPreset, ChannelStatusInfo } from './ElectrodePlacementModel'
import type { ChannelQuality } from '@/lib/quality'
import { CHANNEL_COLORS, type ChannelId } from '@/services/mock/mockChannels'
import { Segmented } from '@/components/common/PageHeader'

function Toggle({ on, onChange, label }: { on: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      onClick={() => onChange(!on)}
      className="flex items-center gap-2 rounded-xl border border-border px-3 py-1.5 text-xs font-medium text-ink-muted transition-colors hover:text-ink"
    >
      <span className={`relative h-4 w-7 rounded-full transition-colors ${on ? 'bg-brand' : 'bg-border'}`}>
        <span className={`absolute top-0.5 h-3 w-3 rounded-full bg-white transition-all ${on ? 'left-3.5' : 'left-0.5'}`} />
      </span>
      {label}
    </button>
  )
}

const DOT = { good: 'bg-status-normal', fair: 'bg-status-warning', poor: 'bg-status-critical' } as const

export function AnatomyViewer({ height = 400, channels, showList = true }: { height?: number; channels?: ChannelQuality[]; showList?: boolean }) {
  const [electrodes, setElectrodes] = useState(true)
  const [fetus, setFetus] = useState(true)
  const [view, setView] = useState<ViewPreset>('angle')
  const [auto, setAuto] = useState(false)

  const status: Partial<Record<ChannelId, ChannelStatusInfo>> = {}
  channels?.forEach((c) => (status[c.id] = { status: c.status, snrDb: c.snrDb, contact: c.contact }))

  return (
    <div>
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <Segmented<ViewPreset>
          label="Camera view"
          value={view}
          onChange={setView}
          options={[{ value: 'front', label: 'Front' }, { value: 'side', label: 'Side' }, { value: 'angle', label: '3/4' }]}
        />
        <Toggle on={electrodes} onChange={setElectrodes} label="Electrode placement" />
        <Toggle on={fetus} onChange={setFetus} label="Fetal visualization" />
        <Toggle on={auto} onChange={setAuto} label="Auto-rotate" />
      </div>
      <LazyElectrodePlacementModel height={height} showElectrodes={electrodes} showFetus={fetus} view={view} autoRotate={auto} channelStatus={status} />
      {showList && (
        <ul className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-4">
          {ELECTRODE_POINTS.map((pt) => {
            const st = status[pt.id as ChannelId]
            return (
              <li key={pt.id} className="flex items-center gap-2 rounded-xl border border-border-subtle px-2.5 py-2 text-xs">
                <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[10px] font-bold text-base" style={{ background: pt.role === 'reference' ? '#F4F7FA' : CHANNEL_COLORS[pt.id as ChannelId] }}>
                  {pt.short}
                </span>
                <span className="min-w-0 flex-1 truncate text-ink-muted" title={pt.location}>{pt.role === 'reference' ? 'Reference' : `CH${pt.short}`}</span>
                {pt.role === 'signal' && <span className={`h-2 w-2 rounded-full ${st ? DOT[st.status] : 'bg-status-disconnected'}`} aria-label={st ? `${st.status} signal` : 'no data'} />}
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}
