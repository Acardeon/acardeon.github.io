import { serverOrigin } from '../../serverUrl.js'

export const backend = serverOrigin(import.meta.env.VITE_SERVER_URL) || location.origin
export const split = backend !== location.origin
export const site = new URL('./', location.href).href
export const ngrok = /\.ngrok(?:-free)?\.(?:app|dev|io)$/i.test(new URL(backend).hostname)
export const tunnelHeaders: Record<string, string> = ngrok ? { 'ngrok-skip-browser-warning': '1' } : {}
const key = 'cards.session.' + backend
let token: string | undefined
try { if (split) token = sessionStorage.getItem(key) ?? undefined } catch { /* Memory-only tab. */ }
export function remember(value?: string) {
  if (!split) return
  token = value
  try {
    if (value) sessionStorage.setItem(key, value)
    else sessionStorage.removeItem(key)
  } catch { /* Reconnection in this tab still works. */ }
}
export function socketAuth() { return { compact: 1, ...(split && { token }) } }

export function api(path: string, init: RequestInit = {}) {
  if (!path.startsWith('/api/') || (location.protocol === 'https:' && !backend.startsWith('https:'))) {
    throw Error('Нужен защищённый адрес игрового сервера.')
  }
  const headers = new Headers(init.headers)
  if (ngrok) headers.set('ngrok-skip-browser-warning', '1')
  if (split && token) headers.set('Authorization', 'Bearer ' + token)
  return fetch(backend + path, {
    ...init, headers, redirect: 'error', credentials: split ? 'omit' : 'same-origin',
    signal: init.signal ?? AbortSignal.timeout(10_000),
  })
}

const verifierKey = key + '.verifier'
const hex = (bytes: Uint8Array) => Array.from(bytes, b => b.toString(16).padStart(2, '0')).join('')

export async function beginLogin(href: string) {
  const verifier = hex(crypto.getRandomValues(new Uint8Array(32)))
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier))
  sessionStorage.setItem(verifierKey, verifier)
  const url = new URL(href)
  url.searchParams.set('challenge', hex(new Uint8Array(digest)))
  location.assign(url)
}

export function loginProof() {
  if (!split || !location.hash.startsWith('#ticket=')) return
  const ticket = location.hash.slice(8)
  history.replaceState(null, '', location.pathname + location.search)
  try {
    const verifier = sessionStorage.getItem(verifierKey)
    sessionStorage.removeItem(verifierKey)
    if (verifier && /^[A-Za-z0-9_-]{43}$/.test(ticket)) return { ticket, verifier }
  } catch { /* Show the login button again. */ }
}
