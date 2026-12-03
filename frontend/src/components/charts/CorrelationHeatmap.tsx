import type { QualityResult } from '@/lib/quality'
import { CHANNEL_IDS } from '@/services/mock/mockChannels'

export function CorrelationHeatmap({ corr }: { corr: QualityResult['corr'] }) {
  return (
    <div>
      <div className="grid gap-1" style={{ gridTemplateColumns: `auto repeat(${CHANNEL_IDS.length}, minmax(0,1fr))` }}>
        <span />
        {CHANNEL_IDS.map((_, j) => (
          <span key={j} className="pb-1 text-center font-mono text-[11px] text-ink-faint">CH{j + 1}</span>
        ))}
        {corr.map((row, i) => (
          <div key={i} className="contents">
            <span className="flex items-center pr-2 font-mono text-[11px] text-ink-faint">CH{i + 1}</span>
            {row.map((cell, j) => (
              <div
                key={j}
                title={`CH${i + 1} ↔ CH${j + 1}: r = ${cell.r.toFixed(2)}${i !== j ? `, lag ${cell.lagSec.toFixed(1)} s` : ''}`}
                className="flex aspect-[5/3] items-center justify-center rounded-lg font-mono text-xs font-medium text-ink"
                style={{ background: `rgb(var(--c-brand) / ${0.08 + 0.62 * cell.r})`, border: '1px solid rgb(var(--c-brand) / 0.25)' }}
              >
                {cell.r.toFixed(2)}
              </div>
            ))}
          </div>
        ))}
      </div>
      <div className="mt-3 flex items-center gap-2 text-[10px] text-ink-faint">
        <span>0</span>
        <div className="h-1.5 flex-1 rounded-full" style={{ background: 'linear-gradient(90deg, rgb(var(--c-brand)/0.08), rgb(var(--c-brand)/0.7))' }} />
        <span>1</span>
      </div>
    </div>
  )
}
