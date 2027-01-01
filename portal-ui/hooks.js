import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { errorMessage, fieldErrors } from './lib.js'
import { useFeedback } from './context.js'

/** Loads one resource. Old answers never overwrite newer ones. */
export function useFetch(api, path, params) {
  const [state, setState] = useState({ data: null, loading: Boolean(path), error: '' })
  const [version, setVersion] = useState(0)
  const key = JSON.stringify(params || {})

  useEffect(() => {
    if (!path) return undefined
    const controller = new AbortController()
    setState((current) => ({ ...current, loading: true, error: '' }))
    api.get(path, { params: JSON.parse(key), signal: controller.signal })
      .then((response) => setState({ data: response.data.data, loading: false, error: '' }))
      .catch((error) => {
        if (!controller.signal.aborted) setState((current) => ({ ...current, loading: false, error: errorMessage(error) }))
      })
    return () => controller.abort()
  }, [api, path, key, version])

  const reload = useCallback(() => setVersion((value) => value + 1), [])
  const setData = useCallback((data) => setState((current) => ({ ...current, data })), [])
  return { ...state, reload, setData }
}

/**
 * A server-side list whose search, filters, sort and page live in the address
 * bar, so Back, refresh and shared links always show the same list.
 */
export function useList(api, path, defaults) {
  const [searchParams, setSearchParams] = useSearchParams()
  const [state, setState] = useState({ rows: [], meta: {}, loading: true, error: '', loaded: false })
  const [version, setVersion] = useState(0)
  const defaultKey = JSON.stringify(defaults || {})
  const query = useMemo(() => ({ ...JSON.parse(defaultKey), ...Object.fromEntries(searchParams) }), [defaultKey, searchParams])
  const key = JSON.stringify(query)

  const set = useCallback((patch, replace = false) => {
    setSearchParams((current) => {
      const next = new URLSearchParams(current)
      if (!('page' in patch)) next.delete('page')
      for (const [name, value] of Object.entries(patch)) {
        if (value === '' || value === null || value === undefined) next.delete(name)
        else next.set(name, String(value))
      }
      return next
    }, { replace })
  }, [setSearchParams])

  useEffect(() => {
    const controller = new AbortController()
    setState((current) => ({ ...current, loading: true, error: '' }))
    api.get(path, { params: JSON.parse(key), signal: controller.signal })
      .then((response) => {
        const meta = response.data.meta || {}
        // The last row of the last page was removed: step back to a real page.
        if (meta.current_page > meta.last_page) {
          set({ page: meta.last_page > 1 ? meta.last_page : '' }, true)
          return
        }
        setState({ rows: response.data.data || [], meta, loading: false, error: '', loaded: true })
      })
      .catch((error) => {
        if (!controller.signal.aborted) setState((current) => ({ ...current, loading: false, error: errorMessage(error) }))
      })
    return () => controller.abort()
  }, [api, path, key, version, set])

  const clear = useCallback((keep = []) => {
    setSearchParams((current) => new URLSearchParams([...current].filter(([name]) => keep.includes(name))))
  }, [setSearchParams])
  const reload = useCallback(() => setVersion((value) => value + 1), [])
  return { ...state, query, set, clear, reload }
}

/** Form state with server errors shown on the right field and no double submits. */
export function useForm(initial) {
  const [values, setValues] = useState(initial)
  const [errors, setErrors] = useState({})
  const [saving, setSaving] = useState(false)
  const [dirty, setDirty] = useState(false)
  const busy = useRef(false)
  const { toast } = useFeedback()

  const set = useCallback((name, value) => {
    setValues((current) => ({ ...current, [name]: typeof value === 'function' ? value(current[name]) : value }))
    setErrors((current) => (current[name] ? { ...current, [name]: undefined } : current))
    setDirty(true)
  }, [])

  const reset = useCallback((next) => {
    setValues(next)
    setErrors({})
    setDirty(false)
  }, [])

  const bind = (name) => ({
    name,
    value: values[name] ?? '',
    error: errors[name],
    onChange: (event) => set(name, event.target.value),
  })
  const toggle = (name) => ({ checked: Boolean(values[name]), onChange: (checked) => set(name, checked) })

  const submit = (save, validate) => async (event) => {
    event?.preventDefault()
    if (busy.current) return
    const element = event?.currentTarget
    const problems = Object.fromEntries(Object.entries(validate?.(values) || {}).filter(([, message]) => message))
    if (Object.keys(problems).length) {
      setErrors(problems)
      // The message sits next to the field, so go there. A toast is only for problems that have no visible field.
      requestAnimationFrame(() => {
        const invalid = element?.querySelector?.('[aria-invalid="true"]')
        if (invalid) invalid.focus()
        else toast(Object.values(problems)[0], 'error')
      })
      return
    }
    busy.current = true
    setSaving(true)
    setErrors({})
    try {
      await save(values)
      setDirty(false)
    } catch (error) {
      setErrors(fieldErrors(error))
      toast(errorMessage(error), 'error')
    } finally {
      busy.current = false
      setSaving(false)
    }
  }

  return { values, set, setValues, reset, errors, setErrors, bind, toggle, submit, saving, dirty }
}

/** Runs one action at a time and reports the result. Returns the response, or null on failure. */
export function useAction() {
  const [busy, setBusy] = useState('')
  const lock = useRef(false)
  const { toast } = useFeedback()
  const run = useCallback(async (name, action, success) => {
    if (lock.current) return null
    lock.current = true
    setBusy(name)
    try {
      const response = await action()
      const message = success ?? response?.data?.message
      if (message) toast(message)
      return response ?? true
    } catch (error) {
      toast(errorMessage(error), 'error')
      return null
    } finally {
      lock.current = false
      setBusy('')
    }
  }, [toast])
  return { busy, run }
}

/** Warns before the tab is closed with unsaved work. */
export function useUnsavedWarning(active) {
  useEffect(() => {
    if (!active) return undefined
    const warn = (event) => event.preventDefault()
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [active])
}
