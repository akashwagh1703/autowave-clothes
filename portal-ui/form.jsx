import { useEffect, useId, useRef, useState } from 'react'
import { Check, Search, Trash2, Upload } from 'lucide-react'
import { errorMessage } from './lib.js'
import { useFeedback } from './context.js'

export function Field({ label, hint, error, required, htmlFor, children, className = '' }) {
  return (
    <div className={`min-w-0 ${className}`}>
      {label && (
        <label htmlFor={htmlFor} className="mb-1.5 block text-[13px] font-semibold">
          {label}{required && <span className="text-danger" aria-hidden> *</span>}
        </label>
      )}
      {children}
      {error
        ? <p id={`${htmlFor}-note`} role="alert" className="mt-1 text-[12.5px] font-medium text-danger">{error}</p>
        : hint && <p id={`${htmlFor}-note`} className="mt-1 text-[12.5px] text-muted">{hint}</p>}
    </div>
  )
}

function useControl({ hint, error }) {
  const id = useId()
  return { id, 'aria-invalid': error ? true : undefined, 'aria-describedby': error || hint ? `${id}-note` : undefined }
}

export function Input({ label, hint, error, required, prefix, className, ...rest }) {
  const control = useControl({ hint, error })
  return (
    <Field label={label} hint={hint} error={error} required={required} htmlFor={control.id} className={className}>
      <div className="relative">
        {prefix && <span className="pointer-events-none absolute inset-y-0 left-3 grid place-items-center text-muted" aria-hidden>{prefix}</span>}
        <input className={`control ${prefix ? 'pl-7' : ''}`} aria-required={required || undefined} {...control} {...rest} />
      </div>
    </Field>
  )
}

export function Textarea({ label, hint, error, required, className, ...rest }) {
  const control = useControl({ hint, error })
  return (
    <Field label={label} hint={hint} error={error} required={required} htmlFor={control.id} className={className}>
      <textarea className="control" aria-required={required || undefined} {...control} {...rest} />
    </Field>
  )
}

export function Select({ label, hint, error, required, items, placeholder, className, ...rest }) {
  const control = useControl({ hint, error })
  return (
    <Field label={label} hint={hint} error={error} required={required} htmlFor={control.id} className={className}>
      <select className="control" aria-required={required || undefined} {...control} {...rest}>
        {placeholder !== undefined && <option value="">{placeholder}</option>}
        {items.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}
      </select>
    </Field>
  )
}

export function Toggle({ label, hint, checked, onChange, disabled, compact }) {
  const button = (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={(event) => { event.stopPropagation(); onChange(!checked) }}
      className={`toggle-squash relative h-[22px] w-10 flex-none rounded-full transition-colors disabled:opacity-50 ${checked ? 'bg-teal' : 'bg-line-strong'}`}
    >
      <span className={`toggle-thumb absolute top-[3px] left-[3px] h-4 w-4 rounded-full bg-white transition-transform ${checked ? 'translate-x-[18px]' : ''}`} />
    </button>
  )
  if (compact) return button
  return (
    <div className="flex items-center justify-between gap-4 py-1.5">
      <div className="min-w-0">
        <p className="text-[13.5px] font-semibold">{label}</p>
        {hint && <p className="text-[12.5px] text-muted">{hint}</p>}
      </div>
      {button}
    </div>
  )
}

/** Uploads straight away and hands back `{ id, url }`. */
export function ImageUpload({ api, label, hint, error, value, onChange, onRemove, collection = 'general', endpoint = '/admin/media', ratio = '4 / 3', required }) {
  const input = useRef(null)
  const id = useId()
  const [busy, setBusy] = useState(false)
  const { toast } = useFeedback()

  async function pick(event) {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return
    if (file.size > 15 * 1024 * 1024) return toast('Choose an image smaller than 15 MB.', 'error')
    const body = new FormData()
    body.append('file', file)
    body.append('collection', collection)
    setBusy(true)
    try {
      const response = await api.post(endpoint, body)
      onChange(response.data.data)
    } catch (problem) {
      toast(errorMessage(problem), 'error')
    } finally {
      setBusy(false)
    }
  }

  return (
    <Field label={label} hint={hint} error={error} required={required} htmlFor={id}>
      <input ref={input} id={id} type="file" accept="image/jpeg,image/png,image/webp,image/avif" className="sr-only" onChange={pick} />
      <div className="relative overflow-hidden rounded-lg border border-dashed border-line-strong bg-well" style={{ aspectRatio: ratio }}>
        {value && <img src={value} alt="" className="h-full w-full object-cover" />}
        <button
          type="button"
          onClick={() => input.current?.click()}
          disabled={busy}
          className={`absolute inset-0 grid place-items-center text-[13px] font-semibold transition-opacity ${value ? 'bg-night/55 text-white opacity-0 hover:opacity-100 focus-visible:opacity-100' : 'text-teal-dark hover:bg-teal-soft'} ${busy ? 'opacity-100' : ''}`}
        >
          <span className="flex items-center gap-2">
            {busy ? <img src="/loader.svg" alt="" width={40} height={16} className="h-4 w-10" /> : <Upload size={17} />}
            {busy ? 'Uploading' : value ? 'Replace image' : 'Upload image'}
          </span>
        </button>
      </div>
      {value && onRemove && (
        <button type="button" className="mt-1.5 inline-flex items-center gap-1.5 text-[12.5px] font-semibold text-danger" onClick={onRemove}><Trash2 size={14} />Remove image</button>
      )}
    </Field>
  )
}

/** Type-to-find picker for long lists. `load(term)` returns rows with `id`. */
export function SearchPicker({ label, error, required, placeholder, load, selected, onSelect, render, disabled }) {
  const control = useControl({ error })
  const [term, setTerm] = useState('')
  const [open, setOpen] = useState(false)
  const [rows, setRows] = useState([])
  const [state, setState] = useState('idle')
  const [active, setActive] = useState(0)
  const loader = useRef(load)
  useEffect(() => { loader.current = load })

  useEffect(() => {
    if (!open) return undefined
    let current = true
    setState('loading')
    const timer = setTimeout(async () => {
      try {
        const next = await loader.current(term)
        if (current) { setRows(next); setActive(0); setState('ready') }
      } catch {
        if (current) setState('error')
      }
    }, 220)
    return () => { current = false; clearTimeout(timer) }
  }, [term, open])

  function choose(row) {
    onSelect(row)
    setOpen(false)
    setTerm('')
  }
  function onKeyDown(event) {
    if (event.key === 'Escape' && open) { event.stopPropagation(); setOpen(false) }
    if (event.key === 'ArrowDown') { event.preventDefault(); setOpen(true); setActive((value) => Math.min(value + 1, rows.length - 1)) }
    if (event.key === 'ArrowUp') { event.preventDefault(); setActive((value) => Math.max(value - 1, 0)) }
    if (event.key === 'Enter') { event.preventDefault(); if (open && rows[active]) choose(rows[active]) }
  }

  return (
    <Field label={label} error={error} required={required} htmlFor={control.id}>
      <div className="relative" onBlur={(event) => { if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false) }}>
        <Search size={16} className="pointer-events-none absolute top-[11px] left-3 text-muted" aria-hidden />
        <input
          className="control pl-9"
          role="combobox"
          aria-expanded={open}
          aria-controls={`${control.id}-list`}
          autoComplete="off"
          disabled={disabled}
          placeholder={placeholder}
          value={open ? term : selected || ''}
          onFocus={() => setOpen(true)}
          onChange={(event) => setTerm(event.target.value)}
          onKeyDown={onKeyDown}
          {...control}
        />
        {open && (
          <ul id={`${control.id}-list`} role="listbox" className="absolute z-20 mt-1 max-h-60 w-full overflow-y-auto rounded-lg border border-line bg-surface py-1 shadow-float">
            {state === 'loading' && <li className="px-3 py-2 text-muted">Searching…</li>}
            {state === 'error' && <li className="px-3 py-2 text-danger">Search failed. Type again to retry.</li>}
            {state === 'ready' && rows.length === 0 && <li className="px-3 py-2 text-muted">Nothing found</li>}
            {state === 'ready' && rows.map((row, index) => (
              <li key={row.id} role="option" aria-selected={index === active}>
                <button type="button" tabIndex={-1} className={`flex w-full items-center justify-between gap-3 px-3 py-2 text-left ${index === active ? 'bg-teal-soft' : ''}`} onMouseEnter={() => setActive(index)} onMouseDown={(event) => event.preventDefault()} onClick={() => choose(row)}>
                  <span className="min-w-0">{render(row)}</span>
                  {index === active && <Check size={15} className="flex-none text-teal" aria-hidden />}
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </Field>
  )
}
