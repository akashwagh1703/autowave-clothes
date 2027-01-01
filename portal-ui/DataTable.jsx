import { useEffect, useRef, useState } from 'react'
import { ArrowDown, ArrowUp, ArrowUpDown, ChevronLeft, ChevronRight, Search, SearchX, SlidersHorizontal, X } from 'lucide-react'
import { EmptyState, ErrorState } from './ui.jsx'
import { date, day, number } from './lib.js'

const PRESETS = [
  { value: 'today', label: 'Today', range: () => [day(), day()] },
  { value: '7', label: 'Last 7 days', range: () => [day(-6), day()] },
  { value: '30', label: 'Last 30 days', range: () => [day(-29), day()] },
  { value: 'month', label: 'This month', range: () => [`${day().slice(0, 8)}01`, day()] },
]

/** Quick ranges plus free dates. Dates are Indian calendar days. */
export function DateRange({ from = '', to = '', onChange, allowEmpty = true }) {
  const match = PRESETS.find((preset) => { const [start, end] = preset.range(); return start === from && end === to })
  const [custom, setCustom] = useState(false)
  const showDates = custom || (!match && Boolean(from || to))
  const value = showDates ? 'custom' : match?.value || ''

  function pick(next) {
    if (next === 'custom') return setCustom(true)
    setCustom(false)
    const preset = PRESETS.find((item) => item.value === next)
    const [start, end] = preset ? preset.range() : ['', '']
    return onChange({ from: start, to: end })
  }

  return (
    <div className="flex flex-wrap items-center gap-2">
      <select className={`control control-sm w-auto ${from || to ? 'control-on' : ''}`} aria-label="Date range" value={value} onChange={(event) => pick(event.target.value)}>
        {allowEmpty && <option value="">Any date</option>}
        {PRESETS.map((preset) => <option key={preset.value} value={preset.value}>{preset.label}</option>)}
        <option value="custom">Custom dates</option>
      </select>
      {showDates && (
        <>
          <input type="date" aria-label="From date" className="control control-sm w-[142px]" value={from} max={to || undefined} onChange={(event) => onChange({ from: event.target.value, to })} />
          <input type="date" aria-label="To date" className="control control-sm w-[142px]" value={to} min={from || undefined} onChange={(event) => onChange({ from, to: event.target.value })} />
        </>
      )}
    </div>
  )
}

function SearchInput({ value, onChange, placeholder }) {
  const [text, setText] = useState(value)
  const [open, setOpen] = useState(Boolean(value))
  const sent = useRef(value)
  const send = useRef(onChange)
  const field = useRef(null)
  useEffect(() => { send.current = onChange })

  // Follow outside changes such as "Clear all" or the Back button.
  useEffect(() => {
    if (value !== sent.current) { sent.current = value; setText(value); if (value) setOpen(true) }
  }, [value])
  useEffect(() => {
    if (text.trim() === sent.current) return undefined
    const timer = setTimeout(() => { sent.current = text.trim(); send.current(text.trim()) }, 300)
    return () => clearTimeout(timer)
  }, [text])
  useEffect(() => {
    if (open) field.current?.focus()
  }, [open])

  if (!open) {
    return (
      <button type="button" className="icon-btn border border-line bg-surface" aria-label={placeholder} onClick={() => setOpen(true)}>
        <Search size={15} />
      </button>
    )
  }

  return (
    <div className="search-expand relative min-w-0 flex-1 basis-56 sm:max-w-xs">
      <Search size={15} className="pointer-events-none absolute top-[9.5px] left-2.5 text-muted" aria-hidden />
      <input
        ref={field}
        type="text"
        inputMode="search"
        className="control control-sm px-8"
        aria-label={placeholder}
        placeholder={placeholder}
        value={text}
        onChange={(event) => setText(event.target.value)}
        onBlur={() => { if (!text.trim()) setOpen(false) }}
        onKeyDown={(event) => { if (event.key === 'Escape' && !text.trim()) setOpen(false) }}
      />
      {text && <button type="button" className="absolute top-[5px] right-1 grid h-6 w-6 place-items-center rounded text-muted hover:text-ink" aria-label="Clear search" onClick={() => setText('')}><X size={14} /></button>}
    </div>
  )
}

/**
 * Search, filters and removable chips.
 * filters: { key, label, items } for a select, or { type: 'dates' }.
 */
export function FilterBar({ list, placeholder, filters = [], children }) {
  const [open, setOpen] = useState(false)
  const { query, set, clear } = list
  const active = filters.flatMap((filter) => {
    if (filter.type === 'dates') {
      if (!query.from && !query.to) return []
      return [{ key: 'dates', text: `${query.from ? date(query.from) : 'Start'} – ${query.to ? date(query.to) : 'Today'}`, remove: () => set({ from: '', to: '' }) }]
    }
    const value = query[filter.key]
    if (!value) return []
    const label = filter.items.find((item) => String(item.value) === String(value))?.label || value
    return [{ key: filter.key, text: `${filter.label}: ${label}`, remove: () => set({ [filter.key]: '' }) }]
  })

  return (
    <div className="no-print border-b border-line px-3 py-2.5">
      <div className="flex flex-wrap items-center gap-2">
        {placeholder && <SearchInput value={query.q || ''} placeholder={placeholder} onChange={(q) => set({ q }, true)} />}
        {filters.length > 0 && (
          <button type="button" className={`btn btn-secondary btn-sm lg:hidden ${active.length ? 'control-on' : ''}`} aria-expanded={open} onClick={() => setOpen(!open)}>
            <SlidersHorizontal size={15} />Filters{active.length > 0 && ` (${active.length})`}
          </button>
        )}
        <div className={`${open ? 'flex' : 'hidden'} w-full flex-wrap items-center gap-2 lg:flex lg:w-auto`}>
          {filters.map((filter) => filter.type === 'dates'
            ? <DateRange key="dates" from={query.from} to={query.to} onChange={set} />
            : (
              <select key={filter.key} aria-label={filter.label} className={`control control-sm w-auto max-w-[190px] ${query[filter.key] ? 'control-on' : ''}`} value={query[filter.key] || ''} onChange={(event) => set({ [filter.key]: event.target.value })}>
                <option value="">{filter.any || `Any ${filter.label.toLowerCase()}`}</option>
                {filter.items.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}
              </select>
            ))}
        </div>
        {children && <div className="ml-auto flex items-center gap-2">{children}</div>}
      </div>
      {active.length > 0 && (
        <div className="mt-2 flex flex-wrap items-center gap-1.5">
          {active.map((chip) => (
            <button key={chip.key} type="button" onClick={chip.remove} aria-label={`Remove filter ${chip.text}`} className="inline-flex h-6 items-center gap-1 rounded-md bg-teal-soft pr-1.5 pl-2 text-[12.5px] font-medium text-teal-dark hover:bg-well">
              {chip.text}<X size={13} aria-hidden />
            </button>
          ))}
          <button type="button" className="px-1.5 text-[12.5px] font-semibold text-muted hover:text-ink" onClick={() => clear(['sort', 'dir', 'per_page'])}>Clear all</button>
        </div>
      )}
    </div>
  )
}

function pageNumbers(current, last) {
  const pages = new Set([1, last, current - 1, current, current + 1].filter((page) => page >= 1 && page <= last))
  const sorted = [...pages].sort((a, b) => a - b)
  return sorted.flatMap((page, index) => (index && page - sorted[index - 1] > 1 ? [`gap-${page}`, page] : [page]))
}

export function Pagination({ meta, onChange }) {
  if (!meta?.total) return null
  const { current_page: page, last_page: last, per_page: perPage, total } = meta
  const start = (page - 1) * perPage + 1
  const button = 'tabular grid h-8 min-w-8 place-items-center rounded-md px-2 text-[13px] font-semibold transition-colors disabled:opacity-35'
  return (
    <nav aria-label="Pages" className="no-print flex flex-wrap items-center justify-between gap-3 border-t border-line px-4 py-2.5 text-[13px] text-muted">
      <div className="flex items-center gap-3">
        <span className="tabular">{number(start)}–{number(Math.min(start + perPage - 1, total))} of {number(total)}</span>
        <label className="hidden items-center gap-2 sm:flex">Rows
          <select className="control control-sm w-[68px]" value={perPage} onChange={(event) => onChange({ per_page: event.target.value })}>
            {[...new Set([10, 20, 50, 100, perPage])].sort((a, b) => a - b).map((size) => <option key={size} value={size}>{size}</option>)}
          </select>
        </label>
      </div>
      {last > 1 && (
        <div className="flex items-center gap-1">
          <button type="button" className={`${button} hover:bg-well`} aria-label="Previous page" disabled={page <= 1} onClick={() => onChange({ page: page - 1 })}><ChevronLeft size={16} /></button>
          {pageNumbers(page, last).map((item) => typeof item === 'string'
            ? <span key={item} className="px-1">…</span>
            : <button key={item} type="button" aria-label={`Page ${item}`} aria-current={item === page ? 'page' : undefined} className={`${button} ${item === page ? 'bg-night text-white' : 'text-ink hover:bg-well'}`} onClick={() => onChange({ page: item })}>{item}</button>)}
          <button type="button" className={`${button} hover:bg-well`} aria-label="Next page" disabled={page >= last} onClick={() => onChange({ page: page + 1 })}><ChevronRight size={16} /></button>
        </div>
      )}
    </nav>
  )
}

function SortHeader({ column, query, onSort }) {
  if (!column.sort) return column.label
  const on = query.sort === column.sort
  const Icon = !on ? ArrowUpDown : query.dir === 'asc' ? ArrowUp : ArrowDown
  return (
    <button type="button" className={`inline-flex items-center gap-1 font-semibold hover:text-ink ${on ? 'text-teal-dark' : ''}`} onClick={() => onSort(column.sort)}>
      {column.label}<Icon size={13} aria-hidden className={on ? '' : 'opacity-50'} />
    </button>
  )
}

/**
 * columns: { key, label, render, sort, align: 'right', wide }
 *   wide: true hides the column below extra-large screens.
 * The first column is the card title on phones.
 */
export function DataTable({ list, columns, rowKey = 'id', onRowClick, actions, selection, empty }) {
  const { rows, meta, loading, error, loaded, query, set, clear, reload } = list
  const filtered = Object.keys(query).some((key) => !['page', 'per_page', 'sort', 'dir'].includes(key) && query[key])

  function sort(column) {
    const same = query.sort === column
    set({ sort: column, dir: same && query.dir !== 'asc' ? 'asc' : 'desc' })
  }

  if (error && !loaded) return <ErrorState message={error} onRetry={reload} />
  if (!loaded) {
    return <div className="grid gap-3 p-4" aria-busy="true" aria-label="Loading list">{Array.from({ length: 7 }, (_, key) => <div key={key} className="skeleton h-9" />)}</div>
  }
  if (rows.length === 0) {
    return filtered
      ? <EmptyState icon={SearchX} title="Nothing matches these filters" body="Try a different search, or clear the filters."><button type="button" className="btn btn-secondary btn-sm" onClick={() => clear()}>Clear filters</button></EmptyState>
      : <EmptyState {...empty} />
  }

  const cell = (column, row) => (column.render ? column.render(row) : row[column.key] ?? '—')
  const keys = rows.map((row) => row[rowKey])
  const allSelected = selection && keys.every((key) => selection.value.includes(key))
  const toggleAll = () => selection.onChange(allSelected ? selection.value.filter((key) => !keys.includes(key)) : [...new Set([...selection.value, ...keys])])
  const toggleOne = (key) => selection.onChange(selection.value.includes(key) ? selection.value.filter((item) => item !== key) : [...selection.value, key])
  const [first, ...others] = columns

  return (
    <div className="relative">
      {loading && <div className="load-bar" />}
      {error && <p role="alert" className="border-b border-line bg-danger-soft px-4 py-2 text-[13px] text-danger">{error} The list below may be out of date.</p>}
      <div className={`handoff-in transition-opacity ${loading ? 'opacity-60' : ''}`}>
        <div className="hidden overflow-x-auto md:block">
          <table className="data-table">
            <thead>
              <tr>
                {selection && <th className="w-10"><input type="checkbox" aria-label="Select all rows" checked={allSelected} onChange={toggleAll} /></th>}
                {columns.map((column) => (
                  <th key={column.key} scope="col" className={column.wide ? 'hidden xl:table-cell' : ''} style={{ textAlign: column.align }} aria-sort={column.sort && query.sort === column.sort ? (query.dir === 'asc' ? 'ascending' : 'descending') : undefined}>
                    <SortHeader column={column} query={query} onSort={sort} />
                  </th>
                ))}
                {actions && <th className="w-14"><span className="sr-only">Actions</span></th>}
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row[rowKey]} data-click={Boolean(onRowClick)} onClick={onRowClick && ((event) => { if (!event.target.closest('a,button,input,select,label,[role="menu"],.MuiModal-root')) onRowClick(row) })}>
                  {selection && <td><input type="checkbox" aria-label="Select row" checked={selection.value.includes(row[rowKey])} onChange={() => toggleOne(row[rowKey])} /></td>}
                  {columns.map((column, index) => (
                    <td key={column.key} className={`${column.wide ? 'hidden xl:table-cell' : ''} ${column.align === 'right' ? 'tabular' : ''}`} style={{ textAlign: column.align }}>
                      {index === 0 && onRowClick
                        ? <button type="button" className="block max-w-full text-left" onClick={() => onRowClick(row)}>{cell(column, row)}</button>
                        : cell(column, row)}
                    </td>
                  ))}
                  {actions && <td><div className="flex justify-end gap-1">{actions(row)}</div></td>}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <ul className="divide-y divide-line md:hidden">
          {rows.map((row) => (
            <li key={row[rowKey]} className="p-4">
              <div className="flex items-start gap-3">
                {selection && <input type="checkbox" className="mt-1" aria-label="Select row" checked={selection.value.includes(row[rowKey])} onChange={() => toggleOne(row[rowKey])} />}
                {onRowClick
                  ? <button type="button" className="min-w-0 flex-1 text-left" onClick={() => onRowClick(row)}>{cell(first, row)}</button>
                  : <div className="min-w-0 flex-1">{cell(first, row)}</div>}
                {actions && <div className="-mt-1 -mr-2 flex flex-none">{actions(row)}</div>}
              </div>
              <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-2">
                {others.map((column) => (
                  <div key={column.key} className="min-w-0">
                    <dt className="text-[12px] text-muted">{column.label}</dt>
                    <dd className="tabular break-words">{cell(column, row)}</dd>
                  </div>
                ))}
              </dl>
            </li>
          ))}
        </ul>
      </div>
      <Pagination meta={meta} onChange={set} />
    </div>
  )
}
