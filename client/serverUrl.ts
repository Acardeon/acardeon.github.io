// An empty value selects the existing same-origin server.
export function serverOrigin(value: string | undefined, pages = false): string {
  const raw = value?.trim().replace(/\/$/, '') ?? ''
  if (!raw && !pages) return ''
  const error = 'VITE_SERVER_URL должен содержать HTTPS-адрес сервера без пути, параметров и пароля.'
  let url: URL
  try { url = new URL(raw) } catch { throw Error(error) }
  const local = ['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname)
  if (url.origin !== raw || (url.protocol !== 'https:' && !(local && !pages && url.protocol === 'http:'))
    || (pages && local)) throw Error(error)
  return url.origin
}
