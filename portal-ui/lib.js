import axios from 'axios'

/** One API client per portal; each keeps its own sign-in token. */
export function createApi(tokenKey) {
  const api = axios.create({
    baseURL: import.meta.env.VITE_API_URL || 'http://localhost:8000/api/v1',
    headers: { Accept: 'application/json' },
    timeout: 60000,
  })
  api.tokenKey = tokenKey
  api.interceptors.request.use((config) => {
    const token = localStorage.getItem(tokenKey)
    if (token) config.headers.Authorization = `Bearer ${token}`
    return config
  })
  api.interceptors.response.use(
    (response) => response,
    (error) => {
      if (error.response?.status === 401 && localStorage.getItem(tokenKey)) {
        localStorage.removeItem(tokenKey)
        const from = window.location.pathname + window.location.search
        window.location.assign(`/login?expired=1&next=${encodeURIComponent(from)}`)
      }
      return Promise.reject(error)
    },
  )
  return api
}

/** Turns any request failure into one sentence a person can act on. */
export function errorMessage(error) {
  const response = error?.response
  if (!response) {
    return error?.code === 'ECONNABORTED'
      ? 'The server took too long to answer. Please try again.'
      : 'Cannot reach the server. Check your connection and try again.'
  }
  const first = Object.values(fieldErrors(error))[0]
  if (first) return first
  if (response.status >= 500) return 'Something went wrong on the server. Please try again.'
  return response.data?.message || 'The request could not be completed.'
}

export function fieldErrors(error) {
  const errors = error?.response?.data?.errors
  if (!errors || Array.isArray(errors)) return {}
  return Object.fromEntries(Object.entries(errors).map(([key, value]) => [key, Array.isArray(value) ? value[0] : String(value)]))
}

const ZONE = 'Asia/Kolkata'
const rupees = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', minimumFractionDigits: 2 })
const wholeRupees = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 })
const plain = new Intl.NumberFormat('en-IN')
const dateFormat = new Intl.DateTimeFormat('en-IN', { timeZone: ZONE, day: '2-digit', month: 'short', year: 'numeric' })
const timeFormat = new Intl.DateTimeFormat('en-IN', { timeZone: ZONE, day: '2-digit', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' })
const isoFormat = new Intl.DateTimeFormat('en-CA', { timeZone: ZONE, year: 'numeric', month: '2-digit', day: '2-digit' })

export function money(value) {
  const amount = Number(value || 0)
  return Number.isInteger(amount) ? wholeRupees.format(amount) : rupees.format(amount)
}
export const number = (value) => plain.format(Number(value || 0))
export const plural = (count, word) => `${number(count)} ${word}${Number(count) === 1 ? '' : 's'}`
export const date = (value) => (value ? dateFormat.format(new Date(value.length === 10 ? `${value}T00:00:00+05:30` : value)) : '—')
export const dateTime = (value) => (value ? timeFormat.format(new Date(value)) : '—')

/** Calendar day in India as YYYY-MM-DD, moved by a number of days. */
export function day(offset = 0) {
  return isoFormat.format(new Date(Date.now() + offset * 86400000))
}
/** The Indian calendar day of a saved UTC time, for date inputs. */
export const toDateInput = (value) => (value ? isoFormat.format(new Date(value)) : '')

export function timeAgo(value) {
  // Notifications arrive as "YYYY-MM-DD HH:MM:SS" in Indian time.
  const iso = /^\d{4}-\d{2}-\d{2} /.test(value) ? `${value.replace(' ', 'T')}+05:30` : value
  const minutes = Math.round((Date.now() - new Date(iso).getTime()) / 60000)
  if (minutes < 1) return 'Just now'
  if (minutes < 60) return `${minutes} min ago`
  if (minutes < 1440) return `${Math.round(minutes / 60)} h ago`
  if (minutes < 10080) return `${Math.round(minutes / 1440)} d ago`
  return date(iso)
}

const LABELS = {
  pending_payment: 'Awaiting payment',
  pending_review: 'To review',
  vendor_pending: 'Waiting for vendor',
  approval_pending: 'Final approval needed',
  action_required: 'Needs another vendor',
  dispatch_pending: 'Check dispatch',
  accepted: 'Approved by vendor',
  order_help: 'Order question',
  cancellation: 'Cancellation request',
  ready_to_dispatch: 'Ready to dispatch',
  partially_shipped: 'Partly shipped',
  assigned: 'New',
}
export function humanize(value) {
  if (!value) return '—'
  if (LABELS[value]) return LABELS[value]
  const text = String(value).replace(/[._-]+/g, ' ')
  return text.charAt(0).toUpperCase() + text.slice(1)
}

/** A vendor order's status, worded for whoever is looking at it. */
const VENDOR_ORDER = {
  admin: { assigned: 'Waiting for vendor', approved: 'Approved to pack' },
  vendor: { assigned: 'New', accepted: 'Waiting for AutoWave', approved: 'Approved to pack' },
}
export const vendorOrderLabel = (status, audience) => VENDOR_ORDER[audience][status] || humanize(status)

export const options = (values) => values.map((value) => ({ value, label: humanize(value) }))

/** Downloads a file from a protected endpoint. */
export async function download(api, path, params, fallbackName = 'export.csv') {
  const response = await api.get(path, { params, responseType: 'blob' })
  const url = URL.createObjectURL(response.data)
  const link = document.createElement('a')
  link.href = url
  link.download = fallbackName
  document.body.append(link)
  link.click()
  link.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
