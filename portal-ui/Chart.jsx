import { useState } from 'react'
import { date, money, number, plural } from './lib.js'

const HEIGHT = 200

/** Daily bars with a readable value on hover, tap or keyboard focus. */
export function SalesChart({ series }) {
  const [active, setActive] = useState(null)
  const max = Math.max(...series.map((row) => Number(row.revenue)), 1)
  const total = series.reduce((sum, row) => sum + Number(row.revenue), 0)
  const shown = active !== null ? series[active] : null
  const step = Math.max(1, Math.ceil(series.length / 7))

  return (
    <figure>
      <figcaption className="mb-3 flex h-10 items-end justify-between gap-3 text-[13px] text-muted" aria-live="polite">
        <span>{shown ? date(shown.day) : `${date(series[0]?.day)} – ${date(series.at(-1)?.day)}`}</span>
        <span className="tabular text-right"><b className="text-[16px] text-ink">{money(shown ? shown.revenue : total)}</b><br />{plural(shown ? shown.orders : series.reduce((sum, row) => sum + row.orders, 0), 'paid order')}</span>
      </figcaption>
      <div className="relative flex items-end gap-[2px] border-b border-line-strong sm:gap-1" style={{ height: HEIGHT }} onMouseLeave={() => setActive(null)}>
        {[0.25, 0.5, 0.75, 1].map((line) => <span key={line} className="pointer-events-none absolute inset-x-0 border-t border-line" style={{ bottom: `${line * 100}%` }} />)}
        {series.map((row, index) => (
          <button
            key={row.day}
            type="button"
            className="relative flex h-full min-w-0 flex-1 items-end"
            aria-label={`${date(row.day)}: ${money(row.revenue)}, ${plural(row.orders, 'order')}`}
            onMouseEnter={() => setActive(index)}
            onFocus={() => setActive(index)}
            onBlur={() => setActive(null)}
            onClick={() => setActive(index)}
          >
            <span
              className={`mx-auto w-full max-w-9 rounded-t-[3px] transition-[height,background-color] duration-300 ${active === index ? 'bg-brand' : 'bg-night'}`}
              style={{ height: Number(row.revenue) > 0 ? `max(3px, ${(Number(row.revenue) / max) * 100}%)` : 0 }}
            />
          </button>
        ))}
      </div>
      <div className="mt-1.5 flex justify-between text-[11.5px] text-muted" aria-hidden>
        {series.filter((_, index) => index % step === 0).map((row) => <span key={row.day}>{date(row.day).slice(0, 6)}</span>)}
      </div>
    </figure>
  )
}

/** Ranked list with proportional bars. rows: { key, label, value, note } */
export function RankedBars({ rows, format = number }) {
  const max = Math.max(...rows.map((row) => Number(row.value)), 1)
  return (
    <ul className="grid gap-3.5">
      {rows.map((row) => (
        <li key={row.key}>
          <div className="mb-1 flex justify-between gap-3">
            <span className="min-w-0 truncate font-medium">{row.label}</span>
            <span className="tabular flex-none"><b>{format(row.value)}</b>{row.note && <span className="text-muted"> · {row.note}</span>}</span>
          </div>
          <div className="h-1.5 overflow-hidden rounded-full bg-well"><div className="h-full rounded-full bg-teal" style={{ width: `${(Number(row.value) / max) * 100}%` }} /></div>
        </li>
      ))}
    </ul>
  )
}
