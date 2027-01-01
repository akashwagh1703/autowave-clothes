import { Component, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { BrowserRouter, NavLink, Navigate, Outlet, Route, Routes, useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import { StyledEngineProvider, ThemeProvider } from '@mui/material/styles'
import Drawer from '@mui/material/Drawer'
import Popover from '@mui/material/Popover'
import Tooltip from '@mui/material/Tooltip'
import { Bell, CheckCircle2, ChevronDown, CircleAlert, Eye, EyeOff, KeyRound, LogOut, Menu as MenuIcon, PanelLeftClose, PanelLeftOpen, X } from 'lucide-react'
import { theme } from './theme.js'
import { errorMessage, timeAgo } from './lib.js'
import { FeedbackContext, SessionContext, useFeedback, useSession } from './context.js'
import { useForm } from './hooks.js'
import { Button, EmptyState, ErrorState, HoldButton, Modal, PageSkeleton } from './ui.jsx'
import { Input } from './form.jsx'

function FeedbackProvider({ children }) {
  const [toasts, setToasts] = useState([])
  const [question, setQuestion] = useState(null)
  const [shown, setShown] = useState(null)
  const counter = useRef(0)

  const dismiss = useCallback((id) => setToasts((current) => current.filter((item) => item.id !== id)), [])
  const toast = useCallback((message, tone = 'success') => {
    const id = ++counter.current
    setToasts((current) => [...current.filter((item) => item.message !== message).slice(-2), { id, message, tone }])
    setTimeout(() => dismiss(id), tone === 'error' ? 7000 : 3500)
  }, [dismiss])
  const confirm = useCallback((options) => new Promise((resolve) => {
    setShown(options)
    setQuestion({ resolve })
  }), [])
  const answer = (value) => { question?.resolve(value); setQuestion(null) }
  const value = useMemo(() => ({ toast, confirm }), [toast, confirm])

  return (
    <FeedbackContext.Provider value={value}>
      {children}
      <Modal
        open={Boolean(question)}
        onClose={() => answer(false)}
        title={shown?.title}
        width="xs"
        footer={<>
          <Button variant="secondary" onClick={() => answer(false)}>{shown?.cancel || 'Go back'}</Button>
          {shown?.danger
            ? <HoldButton onHold={() => answer(true)}>{shown?.action || 'Continue'}</HoldButton>
            : <Button variant="primary" onClick={() => answer(true)}>{shown?.action || 'Continue'}</Button>}
        </>}
      >
        <p className="text-muted">{shown?.body}</p>
      </Modal>
      <div className="no-print pointer-events-none fixed inset-x-4 top-3 z-[2000] grid justify-items-center gap-2" aria-live="polite">
        {toasts.map((item) => (
          <div key={item.id} role={item.tone === 'error' ? 'alert' : 'status'} className="toast pointer-events-auto flex w-full max-w-sm items-start gap-3 rounded-lg bg-night px-4 py-3 text-[13.5px] font-medium text-white shadow-float">
            {item.tone === 'error' ? <CircleAlert size={18} className="mt-px flex-none text-brand" /> : <CheckCircle2 size={18} className="mt-px flex-none text-teal" />}
            <span className="min-w-0 flex-1">{item.message}</span>
            <button type="button" aria-label="Dismiss" className="flex-none opacity-70 hover:opacity-100" onClick={() => dismiss(item.id)}><X size={16} /></button>
          </div>
        ))}
      </div>
    </FeedbackContext.Provider>
  )
}

/** A crash in one page must not blank the whole portal. */
class PageBoundary extends Component {
  state = { failed: false }
  static getDerivedStateFromError() { return { failed: true } }
  render() {
    return this.state.failed
      ? <div className="panel"><ErrorState message="This page ran into a problem. Reload it to continue." onRetry={() => window.location.reload()} /></div>
      : this.props.children
  }
}

function Logo({ compact, dark }) {
  const plate = dark ? 'rounded-lg bg-white px-1.5 py-1' : ''
  return (
    <span className={`flex items-center ${plate}`}>
      {compact
        ? <img src="/icon.png" alt="AutoWave Clothes" width={32} height={32} className="h-8 w-8 object-contain" />
        : <img src="/logo.png" alt="AutoWave Clothes" width={148} height={74} className="h-12 w-auto object-contain" />}
    </span>
  )
}

function PasswordInput(props) {
  const [visible, setVisible] = useState(false)
  return (
    <div className="relative">
      <Input {...props} type={visible ? 'text' : 'password'} />
      <button type="button" className="icon-btn absolute top-[27px] right-0.5" aria-label={visible ? 'Hide password' : 'Show password'} onClick={() => setVisible(!visible)}>{visible ? <EyeOff size={16} /> : <Eye size={16} />}</button>
    </div>
  )
}

function LoginPage({ api, config }) {
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const [problem, setProblem] = useState('')
  const form = useForm({ email: '', password: '' })
  const next = params.get('next')
  const target = next?.startsWith('/') && !next.startsWith('//') && !next.startsWith('/login') ? next : '/'
  if (localStorage.getItem(api.tokenKey)) return <Navigate to={target} replace />

  const save = form.submit(async (values) => {
    setProblem('')
    try {
      const response = await api.post(config.loginPath, values)
      localStorage.setItem(api.tokenKey, response.data.data.token)
    } catch (error) {
      setProblem(errorMessage(error))
      return
    }
    navigate(target, { replace: true })
  }, (values) => ({
    email: /^\S+@\S+\.\S+$/.test(values.email) ? '' : 'Enter your email address.',
    password: values.password ? '' : 'Enter your password.',
  }))

  return (
    <main className="grid min-h-screen lg:grid-cols-[1fr_1.1fr]">
      <section className="hidden flex-col justify-between bg-night p-12 text-white lg:flex">
        <Logo dark />
        <div className="max-w-md">
          <h1 className="text-[34px] leading-tight">{config.headline}</h1>
          <p className="mt-4 text-[15px] text-white/80">{config.intro}</p>
        </div>
        <p className="text-[13px] text-white/70">{config.loginNote}</p>
      </section>
      <section className="grid place-items-center px-5 py-10">
        <form onSubmit={save} noValidate className="page-enter w-full max-w-[370px]">
          <div className="mb-8 lg:hidden"><Logo /></div>
          <h2 className="text-[24px]">Sign in</h2>
          <p className="mt-1 mb-6 text-muted">{config.name}</p>
          {(problem || params.get('expired')) && (
            <p role="alert" className={`mb-4 rounded-lg px-3 py-2.5 text-[13.5px] font-medium ${problem ? 'bg-danger-soft text-danger' : 'bg-warn-soft text-warn'}`}>{problem || 'Your session ended. Please sign in again.'}</p>
          )}
          <div className="grid gap-4">
            <Input label="Email" type="email" autoComplete="username" autoFocus {...form.bind('email')} />
            <PasswordInput label="Password" autoComplete="current-password" {...form.bind('password')} />
            <Button type="submit" loading={form.saving} className="h-[42px] w-full">Sign in</Button>
          </div>
        </form>
      </section>
    </main>
  )
}

function ChangePassword({ api, open, onClose }) {
  const empty = { current_password: '', password: '', password_confirmation: '' }
  const form = useForm(empty)
  const { toast } = useFeedback()
  const close = () => { form.reset(empty); onClose() }
  const save = form.submit(async (values) => {
    const response = await api.put('/auth/password', values)
    toast(response.data.message)
    close()
  }, (values) => ({
    current_password: values.current_password ? '' : 'Enter your current password.',
    password: values.password.length >= 8 ? '' : 'Use at least 8 characters.',
    password_confirmation: values.password === values.password_confirmation ? '' : 'The two passwords do not match.',
  }))
  return (
    <Modal open={open} onClose={close} title="Change password" width="xs" onSubmit={save} locked={form.saving} footer={<><Button variant="secondary" onClick={close}>Cancel</Button><Button type="submit" loading={form.saving}>Change password</Button></>}>
      <div className="grid gap-4">
        <PasswordInput label="Current password" autoComplete="current-password" {...form.bind('current_password')} />
        <PasswordInput label="New password" hint="At least 8 characters" autoComplete="new-password" {...form.bind('password')} />
        <PasswordInput label="Repeat new password" autoComplete="new-password" {...form.bind('password_confirmation')} />
      </div>
    </Modal>
  )
}

function Notifications({ api, linkFor }) {
  const [anchor, setAnchor] = useState(null)
  const [state, setState] = useState({ rows: [], unread: 0, error: '' })
  const navigate = useNavigate()

  const load = useCallback(() => api.get('/notifications')
    .then((response) => setState({ rows: response.data.data || [], unread: response.data.meta?.unread || 0, error: '' }))
    .catch((error) => setState((current) => ({ ...current, error: errorMessage(error) }))), [api])

  useEffect(() => {
    load()
    const timer = setInterval(() => { if (!document.hidden) load() }, 60000)
    return () => clearInterval(timer)
  }, [load])

  function open(row) {
    if (!row.read_at) {
      setState((current) => ({ ...current, unread: Math.max(0, current.unread - 1), rows: current.rows.map((item) => (item.id === row.id ? { ...item, read_at: new Date().toISOString() } : item)) }))
      api.post(`/notifications/${row.id}/read`).catch(load)
    }
    const target = linkFor(row)
    if (target) { setAnchor(null); navigate(target) }
  }
  function readAll() {
    setState((current) => ({ ...current, unread: 0, rows: current.rows.map((item) => ({ ...item, read_at: item.read_at || new Date().toISOString() })) }))
    api.post('/notifications/read-all').catch(load)
  }

  return (
    <>
      <button type="button" className="icon-btn relative" aria-label={`Notifications${state.unread ? `, ${state.unread} unread` : ''}`} onClick={(event) => { setAnchor(event.currentTarget); load() }}>
        <Bell size={18} />
        {state.unread > 0 && <span className="tabular absolute -top-0.5 -right-0.5 grid h-[17px] min-w-[17px] place-items-center rounded-full bg-danger px-1 text-[10.5px] font-bold text-white">{state.unread > 99 ? '99+' : state.unread}</span>}
      </button>
      <Popover open={Boolean(anchor)} anchorEl={anchor} onClose={() => setAnchor(null)} anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }} transformOrigin={{ vertical: 'top', horizontal: 'right' }} transitionDuration={180} slotProps={{ paper: { className: 'origin-menu', sx: { width: 370, maxWidth: 'calc(100vw - 24px)', mt: 1 } } }}>
        <div className="flex items-center justify-between border-b border-line px-4 py-2.5">
          <h2 className="text-[14.5px]">Notifications</h2>
          {state.unread > 0 && <Button variant="ghost" size="sm" onClick={readAll}>Mark all read</Button>}
        </div>
        <div className="max-h-[420px] overflow-y-auto">
          {state.error && <p className="px-4 py-3 text-[13px] text-danger">{state.error}</p>}
          {!state.error && state.rows.length === 0 && <EmptyState icon={Bell} title="No notifications yet" />}
          {state.rows.map((row) => (
            <button key={row.id} type="button" onClick={() => open(row)} className="flex w-full gap-3 border-b border-line px-4 py-3 text-left last:border-0 hover:bg-well">
              <span className={`mt-1.5 h-2 w-2 flex-none rounded-full ${row.read_at ? 'bg-transparent' : 'bg-brand'}`} />
              <span className="min-w-0">
                <span className={`block text-[13.5px] ${row.read_at ? 'font-medium' : 'font-bold'}`}>{row.title}</span>
                <span className="block text-[13px] text-muted">{row.body}</span>
                <span className="block text-[12px] text-muted">{timeAgo(row.created_at)}</span>
              </span>
            </button>
          ))}
        </div>
      </Popover>
    </>
  )
}

function Navigation({ groups, compact, onNavigate, dark }) {
  const { can, counters } = useSession()
  return (
    <nav aria-label="Main menu" className={`flex-1 overflow-y-auto px-3 pb-4 ${dark ? 'nav-dark' : 'nav-light'}`}>
      {groups.map((group) => {
        const items = group.items.filter((item) => !item.permission || can(item.permission))
        if (!items.length) return null
        return (
          <div key={group.label} className="mt-4 first:mt-1">
            {compact
              ? <div className={`mx-2 mb-2 border-t ${dark ? 'border-night-soft' : 'border-line'}`} />
              : <p className={`mb-1 px-[11px] text-[12px] font-semibold ${dark ? 'text-[#b7cce0]' : 'text-muted'}`}>{group.label}</p>}
            <ul className="grid gap-0.5">
              {items.map(({ to, label, icon: Icon, counter }) => {
                const count = counter ? counters[counter] || 0 : 0
                return (
                  <li key={to}>
                    <Tooltip title={compact ? label : ''} placement="right">
                      <NavLink to={to} end={to === '/'} onClick={onNavigate} className={`nav-link ${compact ? 'justify-center' : ''}`} aria-label={count ? `${label}, ${count} waiting` : label}>
                        <Icon size={18} strokeWidth={1.9} aria-hidden />
                        {!compact && <span className="flex-1 truncate">{label}</span>}
                        {count > 0 && (compact
                          ? <span className="absolute top-1.5 right-2.5 h-2 w-2 rounded-full bg-brand" />
                          : <span className="tabular grid h-5 min-w-5 place-items-center rounded-md bg-danger px-1.5 text-[11.5px] font-bold text-white">{count}</span>)}
                      </NavLink>
                    </Tooltip>
                  </li>
                )
              })}
            </ul>
          </div>
        )
      })}
    </nav>
  )
}

function Layout({ api, config }) {
  const { user, signOut, refreshCounters } = useSession()
  const [compact, setCompact] = useState(() => localStorage.getItem('aw_menu_compact') === '1')
  const [mobileOpen, setMobileOpen] = useState(false)
  const [account, setAccount] = useState(null)
  const [passwordOpen, setPasswordOpen] = useState(false)
  const { pathname } = useLocation()
  const dark = config.dark

  useEffect(() => {
    window.scrollTo(0, 0)
    refreshCounters()
  }, [pathname, refreshCounters])

  function toggleCompact() {
    localStorage.setItem('aw_menu_compact', compact ? '0' : '1')
    setCompact(!compact)
  }
  const initials = user.name?.split(/\s+/).slice(0, 2).map((part) => part[0]).join('').toUpperCase()
  const side = dark ? 'bg-night' : 'bg-surface border-r border-line'

  return (
    <div className="min-h-screen lg:flex">
      <a href="#content" className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:rounded-lg focus:bg-white focus:px-4 focus:py-2">Skip to content</a>
      <aside className={`no-print sticky top-0 hidden h-screen flex-none flex-col transition-[width] duration-200 lg:flex ${side} ${compact ? 'w-[72px]' : 'w-[244px]'}`}>
        <div className={`flex h-16 flex-none items-center ${compact ? 'justify-center' : 'px-4'}`}><Logo compact={compact} dark={dark} /></div>
        <Navigation groups={config.menu} compact={compact} dark={dark} />
      </aside>
      <Drawer open={mobileOpen} onClose={() => setMobileOpen(false)} slotProps={{ paper: { sx: { width: 270, bgcolor: dark ? '#002349' : '#fff' } } }}>
        <div className="flex h-16 flex-none items-center justify-between px-4">
          <Logo dark={dark} />
          <button type="button" className={`icon-btn ${dark ? 'text-white' : ''}`} aria-label="Close menu" onClick={() => setMobileOpen(false)}><X size={19} /></button>
        </div>
        <Navigation groups={config.menu} dark={dark} onNavigate={() => setMobileOpen(false)} />
      </Drawer>

      <div className="min-w-0 flex-1">
        <header className="no-print sticky top-0 z-30 flex h-16 items-center gap-2 border-b border-line bg-surface px-4 lg:px-6">
          <button type="button" className="icon-btn lg:hidden" aria-label="Open menu" onClick={() => setMobileOpen(true)}><MenuIcon size={20} /></button>
          <button type="button" className="icon-btn toggle-squash -ml-2 hidden lg:inline-grid" aria-label={compact ? 'Expand menu' : 'Collapse menu'} onClick={toggleCompact}>{compact ? <PanelLeftOpen size={18} /> : <PanelLeftClose size={18} />}</button>
          <img src="/mark.png" alt="" width={72} height={22} className="h-6 w-auto max-w-[4.5rem] object-contain lg:hidden" />
          <span className="min-w-0 truncate font-semibold">{config.name}</span>
          <div className="ml-auto flex items-center gap-1.5">
            {config.headerExtra}
            <Notifications api={api} linkFor={config.notificationLink} />
            <button type="button" className="ml-1 flex items-center gap-2 rounded-lg p-1 pr-2 hover:bg-well" aria-haspopup="dialog" onClick={(event) => setAccount(event.currentTarget)}>
              {user.image
                ? <img src={user.image} alt="" className="h-8 w-8 rounded-md border border-line object-contain" />
                : <span className="grid h-8 w-8 place-items-center rounded-md bg-night text-[12.5px] font-bold text-white">{initials}</span>}
              <span className="hidden max-w-[150px] truncate text-[13.5px] font-semibold sm:block">{user.title || user.name}</span>
              <ChevronDown size={15} className="text-muted" aria-hidden />
            </button>
          </div>
        </header>
        <Popover open={Boolean(account)} anchorEl={account} onClose={() => setAccount(null)} anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }} transformOrigin={{ vertical: 'top', horizontal: 'right' }} slotProps={{ paper: { sx: { width: 240, mt: 1 } } }}>
          <div className="border-b border-line px-4 py-3">
            <p className="truncate font-semibold">{user.name}</p>
            <p className="truncate text-[13px] text-muted">{user.email}</p>
          </div>
          <div className="p-1.5">
            <button type="button" className="flex h-9 w-full items-center gap-2.5 rounded-lg px-2.5 text-left hover:bg-well" onClick={() => { setAccount(null); setPasswordOpen(true) }}><KeyRound size={16} />Change password</button>
            <button type="button" className="flex h-9 w-full items-center gap-2.5 rounded-lg px-2.5 text-left text-danger hover:bg-danger-soft" onClick={signOut}><LogOut size={16} />Sign out</button>
          </div>
        </Popover>
        <ChangePassword api={api} open={passwordOpen} onClose={() => setPasswordOpen(false)} />
        <main id="content" key={pathname} className="page-enter mx-auto max-w-[1360px] px-4 py-6 lg:px-6">
          <PageBoundary><Suspense fallback={<PageSkeleton />}><Outlet /></Suspense></PageBoundary>
        </main>
      </div>
    </div>
  )
}

function SessionGate({ api, config }) {
  const [user, setUser] = useState(null)
  const [error, setError] = useState('')
  const [attempt, setAttempt] = useState(0)
  const [counters, setCounters] = useState({})
  const location = useLocation()
  const navigate = useNavigate()
  const signedIn = Boolean(localStorage.getItem(api.tokenKey))

  useEffect(() => {
    if (!signedIn) return undefined
    let current = true
    setError('')
    api.get('/auth/me')
      .then((response) => { if (current) setUser(config.readUser(response.data.data)) })
      .catch((problem) => { if (current) setError(errorMessage(problem)) })
    return () => { current = false }
  }, [api, config, signedIn, attempt])

  const refreshCounters = useCallback(() => {
    api.get(config.countersPath).then((response) => setCounters(response.data.data || {})).catch(() => undefined)
  }, [api, config])
  const signOut = useCallback(async () => {
    await api.post('/auth/logout').catch(() => undefined)
    localStorage.removeItem(api.tokenKey)
    navigate('/login', { replace: true })
  }, [api, navigate])
  const value = useMemo(() => ({
    user, counters, refreshCounters, signOut,
    can: (permission) => Boolean(user?.isSuper || user?.permissions?.includes(permission)),
  }), [user, counters, refreshCounters, signOut])

  if (!signedIn) return <Navigate to={`/login${location.pathname === '/' ? '' : `?next=${encodeURIComponent(location.pathname + location.search)}`}`} replace />
  if (error) {
    return (
      <main className="grid min-h-screen place-items-center p-4"><div className="panel w-full max-w-md">
        <ErrorState message={error} onRetry={() => setAttempt((count) => count + 1)} />
        <p className="pb-6 text-center"><Button variant="ghost" size="sm" onClick={signOut}>Sign out</Button></p>
      </div></main>
    )
  }
  if (!user) return <main className="grid min-h-screen place-items-center"><PageSkeleton /></main>
  return <SessionContext.Provider value={value}><Layout api={api} config={config} /></SessionContext.Provider>
}

/** Wraps a portal: providers, sign-in, session, layout. `children` are its routes. */
export function Portal({ api, config, children }) {
  return (
    <StyledEngineProvider injectFirst>
      <ThemeProvider theme={theme}>
        <BrowserRouter>
          <FeedbackProvider>
            <Routes>
              <Route path="/login" element={<LoginPage api={api} config={config} />} />
              <Route element={<SessionGate api={api} config={config} />}>{children}</Route>
            </Routes>
          </FeedbackProvider>
        </BrowserRouter>
      </ThemeProvider>
    </StyledEngineProvider>
  )
}
