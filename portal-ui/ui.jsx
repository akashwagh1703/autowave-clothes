import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import Dialog from '@mui/material/Dialog'
import Drawer from '@mui/material/Drawer'
import Menu from '@mui/material/Menu'
import MenuItem from '@mui/material/MenuItem'
import Tooltip from '@mui/material/Tooltip'
import { AlertTriangle, ArrowLeft, ImageOff, Inbox, MoreVertical, RefreshCw, X } from 'lucide-react'
import { humanize } from './lib.js'

export function Button({ variant = 'primary', size, icon: Icon, loading, children, className = '', to, type = 'button', disabled, ...rest }) {
  const [fill, setFill] = useState(0)
  useEffect(() => {
    if (!loading) { setFill(0); return undefined }
    setFill(16)
    const timer = setInterval(() => setFill((value) => Math.min(88, value + 10)), 160)
    return () => clearInterval(timer)
  }, [loading])
  const classes = `btn btn-${variant} ${size === 'sm' ? 'btn-sm' : ''} ${loading ? 'btn-progress' : ''} ${className}`
  const content = (
    <>
      {loading ? <img src="/loader.svg" alt="" width={40} height={16} className="h-4 w-10" aria-hidden /> : Icon && <Icon size={16} aria-hidden />}
      {children}
    </>
  )
  if (to) return <Link to={to} className={classes} {...rest}>{content}</Link>
  return <button type={type} className={classes} style={loading ? { '--btn-fill': `${fill}%` } : undefined} disabled={disabled || loading} aria-busy={loading || undefined} {...rest}>{content}</button>
}

export function HoldButton({ children, className = '', variant = 'danger', size, disabled, onHold, type = 'button' }) {
  const [progress, setProgress] = useState(0)
  const holding = useRef(false)
  const started = useRef(0)
  const frame = useRef(0)
  const button = useRef(null)

  function stop() {
    holding.current = false
    cancelAnimationFrame(frame.current)
    setProgress(0)
  }
  function tick(now) {
    if (!holding.current) return
    const next = Math.min(1, (now - started.current) / 850)
    setProgress(next)
    if (next >= 1) {
      holding.current = false
      setProgress(0)
      if (type === 'submit') button.current?.form?.requestSubmit()
      else onHold?.()
      return
    }
    frame.current = requestAnimationFrame(tick)
  }
  function start() {
    if (disabled || holding.current) return
    holding.current = true
    started.current = performance.now()
    frame.current = requestAnimationFrame(tick)
  }
  useEffect(() => () => cancelAnimationFrame(frame.current), [])

  return (
    <button
      ref={button}
      type="button"
      disabled={disabled}
      className={`btn btn-${variant} ${size === 'sm' ? 'btn-sm' : ''} hold-btn ${className}`}
      style={{ '--hold': `${progress * 100}%` }}
      onPointerDown={(event) => { if (event.button === 0) start() }}
      onPointerUp={stop}
      onPointerLeave={stop}
      onPointerCancel={stop}
      onKeyDown={(event) => { if (event.key === ' ' || event.key === 'Enter') { event.preventDefault(); start() } }}
      onKeyUp={(event) => { if (event.key === ' ' || event.key === 'Enter') stop() }}
      onClick={(event) => event.preventDefault()}
    >
      {progress > 0.08 ? 'Keep holding' : children}
    </button>
  )
}

export function IconButton({ icon: Icon, label, size = 17, className = '', ...rest }) {
  return (
    <Tooltip title={label}>
      <span className="inline-flex">
        <button type="button" className={`icon-btn ${className}`} aria-label={label} {...rest}><Icon size={size} aria-hidden /></button>
      </span>
    </Tooltip>
  )
}

const TONES = {
  good: 'bg-good-soft text-good',
  warn: 'bg-warn-soft text-warn',
  bad: 'bg-danger-soft text-danger',
  info: 'bg-info-soft text-info',
  teal: 'bg-teal-soft text-night',
  plain: 'bg-well text-muted',
}
const STATUS_TONE = {
  published: 'good', active: 'good', paid: 'good', delivered: 'good', approved: 'good', refunded: 'good', processed: 'good', accepted: 'teal', selected: 'good',
  pending: 'warn', pending_payment: 'warn', requested: 'warn', assigned: 'warn', draft: 'warn', initiated: 'warn', created: 'warn', ready_to_dispatch: 'info', offered: 'warn',
  confirmed: 'info', processing: 'info', packing: 'info', shipped: 'info', partially_shipped: 'info', dispatched: 'info', received: 'info',
  pending_review: 'warn', approval_pending: 'warn', dispatch_pending: 'warn', vendor_pending: 'info', in_fulfilment: 'info', completed: 'good',
  action_required: 'bad', rejected: 'bad', suspended: 'bad', blocked: 'bad', failed: 'bad', overdue: 'bad',
  cancelled: 'plain', archived: 'plain', inactive: 'plain', declined: 'plain',
}

export function Badge({ tone = 'plain', children }) {
  return <span className={`inline-flex items-center rounded-md px-2 py-0.5 text-[12px] font-semibold whitespace-nowrap ${TONES[tone]}`}>{children}</span>
}
export function Status({ value, label }) {
  return <Badge tone={STATUS_TONE[value] || 'plain'}>{label || humanize(value)}</Badge>
}

export function PageHeader({ title, subtitle, back, children }) {
  return (
    <header className="mb-5 flex flex-wrap items-center gap-x-4 gap-y-3">
      {back && <Link to={back} className="icon-btn no-print -ml-1 border border-line bg-surface" aria-label="Go back"><ArrowLeft size={17} /></Link>}
      <div className="min-w-0 flex-1 basis-52">
        <h1 className="text-[21px] leading-tight">{title}</h1>
        {subtitle && <div className="mt-1 text-[13.5px] text-muted">{subtitle}</div>}
      </div>
      {children && <div className="no-print flex flex-wrap items-center gap-2">{children}</div>}
    </header>
  )
}

export function Panel({ title, action, children, className = '', flush }) {
  return (
    <section className={`panel ${className}`}>
      {title && (
        <div className="flex min-h-[50px] items-center justify-between gap-3 border-b border-line px-4 py-2">
          <h2 className="text-[14.5px]">{title}</h2>
          {action}
        </div>
      )}
      <div className={flush ? '' : 'p-4'}>{children}</div>
    </section>
  )
}

export function Stat({ icon: Icon, label, value, note, to, tone = 'teal' }) {
  const body = (
    <>
      <span className={`hidden h-10 w-10 flex-none place-items-center rounded-lg sm:grid ${TONES[tone]}`}><Icon size={19} aria-hidden /></span>
      <span className="min-w-0">
        <span className="block text-[13px] text-muted">{label}</span>
        <span className="tabular block truncate text-[20px] leading-tight font-bold">{value}</span>
        {note && <span className="mt-0.5 block text-[12.5px] text-muted">{note}</span>}
      </span>
    </>
  )
  const classes = 'panel flex items-start gap-3 p-3.5 sm:items-center sm:p-4'
  return to
    ? <Link to={to} className={`${classes} transition-colors hover:border-teal`}>{body}</Link>
    : <div className={classes}>{body}</div>
}

export function Details({ items, columns = 2 }) {
  return (
    <dl className={`grid gap-x-6 gap-y-3 ${columns === 2 ? 'sm:grid-cols-2' : ''}`}>
      {items.filter(Boolean).map(([label, value]) => (
        <div key={label} className="min-w-0">
          <dt className="text-[12.5px] text-muted">{label}</dt>
          <dd className="font-medium break-words">{value || value === 0 ? value : '—'}</dd>
        </div>
      ))}
    </dl>
  )
}

export function Tabs({ value, onChange, items, label }) {
  const list = useRef(null)
  const [pill, setPill] = useState({ left: 8, width: 0 })

  useLayoutEffect(() => {
    const root = list.current
    const active = root?.querySelector('[aria-selected="true"]')
    if (!root || !active) return
    setPill({ left: active.offsetLeft, width: active.offsetWidth })
  }, [value, items])

  return (
    <div ref={list} role="tablist" aria-label={label} className="tab-glide no-print relative flex gap-1 overflow-x-auto border-b border-line px-2">
      <span className="tab-pill" style={{ transform: `translateX(${pill.left}px)`, width: pill.width }} aria-hidden="true" />
      {items.map((item) => {
        const selected = item.value === value
        return (
          <button
            key={item.value}
            type="button"
            role="tab"
            aria-selected={selected}
            onClick={() => onChange(item.value)}
            className={`relative z-[1] flex h-[44px] items-center gap-2 px-3 text-[13.5px] whitespace-nowrap transition-colors ${selected ? 'font-semibold text-teal-dark' : 'text-muted hover:text-ink'}`}
          >
            {item.label}
            {item.count > 0 && <span className={`tabular rounded-md px-1.5 text-[12px] font-semibold ${selected ? 'bg-teal-soft' : 'bg-well'}`}>{item.count}</span>}
          </button>
        )
      })}
    </div>
  )
}

export function Thumb({ src, alt = '', size = 44 }) {
  const [failed, setFailed] = useState(false)
  return (
    <span className="grid flex-none place-items-center overflow-hidden rounded-lg border border-line bg-well text-muted" style={{ width: size, height: size }}>
      {src && !failed
        ? <img src={src} alt={alt} loading="lazy" className="h-full w-full object-cover" onError={() => setFailed(true)} />
        : <ImageOff size={16} aria-hidden />}
    </span>
  )
}

export function EmptyState({ icon: Icon = Inbox, title, body, children }) {
  return (
    <div className="grid justify-items-center px-6 py-12 text-center">
      <span className="mb-3 grid h-12 w-12 place-items-center rounded-full bg-teal-soft text-teal"><Icon size={22} aria-hidden /></span>
      <p className="font-semibold">{title}</p>
      {body && <p className="mt-1 max-w-sm text-[13.5px] text-muted">{body}</p>}
      {children && <div className="mt-4 flex flex-wrap justify-center gap-2">{children}</div>}
    </div>
  )
}

export function ErrorState({ message, onRetry }) {
  return (
    <div role="alert" className="grid justify-items-center px-6 py-12 text-center">
      <span className="mb-3 grid h-12 w-12 place-items-center rounded-full bg-danger-soft text-danger"><AlertTriangle size={22} aria-hidden /></span>
      <p className="font-semibold">This could not be loaded</p>
      <p className="mt-1 max-w-sm text-[13.5px] text-muted">{message}</p>
      {onRetry && <Button variant="secondary" size="sm" icon={RefreshCw} className="mt-4" onClick={onRetry}>Try again</Button>}
    </div>
  )
}

export function WaveLoader({ compact = false }) {
  return <img src="/loader.svg" alt="" width={compact ? 72 : 120} height={compact ? 29 : 48} className={compact ? 'h-7 w-auto' : 'h-12 w-auto'} />
}

export function PageSkeleton() {
  return (
    <div className="grid min-h-[40vh] place-items-center" aria-busy="true" aria-label="Loading">
      <WaveLoader />
    </div>
  )
}

/** Shows loading, error or content for a `useFetch` result. */
export function Loaded({ state, children, skeleton }) {
  if (state.data) return children(state.data)
  if (state.error) return <div className="panel"><ErrorState message={state.error} onRetry={state.reload} /></div>
  return skeleton || <PageSkeleton />
}

export function Notice({ tone = 'warn', title, children, action }) {
  return (
    <div className={`flex flex-wrap items-center gap-3 rounded-lg px-4 py-3 text-[13.5px] ${TONES[tone]}`}>
      <AlertTriangle size={17} className="flex-none" aria-hidden />
      <div className="min-w-0 flex-1 basis-56">
        {title && <p className="font-semibold">{title}</p>}
        {children && <div>{children}</div>}
      </div>
      {action}
    </div>
  )
}

function OverlayHeader({ id, title, subtitle, onClose }) {
  return (
    <div className="flex items-start gap-3 border-b border-line px-5 py-4">
      <div className="min-w-0 flex-1">
        <h2 id={id} className="text-[16.5px] leading-snug">{title}</h2>
        {subtitle && <div className="mt-0.5 text-[13px] text-muted">{subtitle}</div>}
      </div>
      <button type="button" className="icon-btn -mt-1 -mr-2" aria-label="Close" onClick={onClose}><X size={18} /></button>
    </div>
  )
}

function OverlayBody({ onSubmit, children, footer }) {
  const Tag = onSubmit ? 'form' : 'div'
  return (
    <Tag className="flex min-h-0 flex-1 flex-col" onSubmit={onSubmit} noValidate={onSubmit ? true : undefined}>
      <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4">{children}</div>
      {footer && <div className="flex flex-wrap justify-end gap-2 border-t border-line bg-well px-5 py-3">{footer}</div>}
    </Tag>
  )
}

/** Centred dialog for short tasks. Pass onSubmit to make it a form. */
export function Modal({ open, onClose, title, subtitle, children, footer, onSubmit, width = 'sm', locked }) {
  const close = locked ? () => undefined : onClose
  return (
    <Dialog open={open} onClose={close} maxWidth={width} fullWidth aria-labelledby="modal-title">
      <OverlayHeader id="modal-title" title={title} subtitle={subtitle} onClose={close} />
      <OverlayBody onSubmit={onSubmit} footer={footer}>{children}</OverlayBody>
    </Dialog>
  )
}

/** Right-hand panel for record details and longer forms; the list stays in view. */
export function SidePanel({ open, onClose, title, subtitle, children, footer, onSubmit, width = 520, locked }) {
  const close = locked ? () => undefined : onClose
  return (
    <Drawer anchor="right" open={open} onClose={close} slotProps={{ paper: { sx: { width: '100%', maxWidth: width }, 'aria-labelledby': 'panel-title', role: 'dialog' } }}>
      <OverlayHeader id="panel-title" title={title} subtitle={subtitle} onClose={close} />
      <OverlayBody onSubmit={onSubmit} footer={footer}>{children}</OverlayBody>
    </Drawer>
  )
}

/** Three-dot menu for row actions. */
export function ActionMenu({ items, label = 'More actions' }) {
  const [anchor, setAnchor] = useState(null)
  const visible = items.filter(Boolean)
  if (!visible.length) return null
  return (
    <>
      <button type="button" className="icon-btn" aria-label={label} aria-haspopup="menu" onClick={(event) => setAnchor(event.currentTarget)}><MoreVertical size={17} /></button>
      <Menu anchorEl={anchor} open={Boolean(anchor)} onClose={() => setAnchor(null)} anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }} transformOrigin={{ vertical: 'top', horizontal: 'right' }} transitionDuration={180} slotProps={{ paper: { className: 'origin-menu' } }}>
        {visible.map(({ icon: Icon, label: text, danger, onClick, disabled }) => (
          <MenuItem key={text} disabled={disabled} sx={danger ? { color: 'error.main' } : undefined} onClick={() => { setAnchor(null); onClick() }}>
            {Icon && <Icon size={16} aria-hidden />}{text}
          </MenuItem>
        ))}
      </Menu>
    </>
  )
}

/** Vertical list of dated events. */
export function Timeline({ items }) {
  return (
    <ol className="grid gap-4">
      {items.map((item, index) => (
        <li key={item.key} className="relative pl-6">
          <span className={`absolute top-1.5 left-0 h-2.5 w-2.5 rounded-full ${index === 0 ? 'bg-teal' : 'bg-line-strong'}`} />
          {index < items.length - 1 && <span className="absolute top-5 bottom-[-14px] left-[4.5px] w-px bg-line" />}
          <p className="font-semibold">{item.title}</p>
          {item.body && <p className="text-[13px] text-muted">{item.body}</p>}
          <p className="text-[12.5px] text-muted">{item.time}</p>
        </li>
      ))}
    </ol>
  )
}
