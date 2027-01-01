const API = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000/api/v1'

export function getToken() {
  if (typeof window === 'undefined') return null
  return localStorage.getItem('aw_customer_token')
}

export function getGuestToken() {
  if (typeof window === 'undefined') return null
  let token = localStorage.getItem('aw_guest_token')
  if (!token) {
    token = crypto.randomUUID()
    localStorage.setItem('aw_guest_token', token)
  }
  return token
}

export async function api(path: string, options: RequestInit = {}) {
  const headers = new Headers(options.headers)
  headers.set('Accept', 'application/json')
  if (!(options.body instanceof FormData)) headers.set('Content-Type', 'application/json')
  const token = getToken()
  if (token) headers.set('Authorization', `Bearer ${token}`)
  const guest = getGuestToken()
  if (guest) headers.set('X-Guest-Token', guest)
  const res = await fetch(`${API}${path}`, { ...options, headers, cache: 'no-store' })
  const json = await res.json()
  if (!res.ok) {
    const firstError = json.errors ? Object.values(json.errors).flat().find(Boolean) : null
    throw new Error(String(firstError || json.message || 'Request failed'))
  }
  return json
}
