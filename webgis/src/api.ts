import { useEffect, useState } from 'react'

// Phiên đăng nhập lưu trên trình duyệt. shortcut: localStorage; bản thật nên dùng cookie HttpOnly.
export interface Session { token: string; role: string; name: string }
// Web và /app tách khóa, để đăng nhập trang này không ghi đè phiên của trang kia trong cùng trình duyệt.
const KEY = location.pathname.startsWith('/app') ? 'remit-session-app' : 'remit-session-web'

export function getSession(): Session | null {
  try { return JSON.parse(localStorage.getItem(KEY) ?? 'null') } catch { return null }
}

export function setSession(s: Session | null) {
  if (s) localStorage.setItem(KEY, JSON.stringify(s))
  else localStorage.removeItem(KEY)
}

export class ApiError extends Error {
  status: number
  constructor(status: number, message: string) {
    super(message)
    this.status = status
  }
}

export async function api<T>(path: string, init: RequestInit = {}): Promise<T> {
  const s = getSession()
  const headers = new Headers(init.headers)
  if (s) headers.set('Authorization', `Bearer ${s.token}`)
  if (init.body) headers.set('Content-Type', 'application/json')
  const res = await fetch(path, { ...init, headers })
  if (res.status === 401 && s) { setSession(null); location.reload() }
  if (!res.ok) {
    const body = await res.json().catch(() => null)
    throw new ApiError(res.status, typeof body?.detail === 'string' ? body.detail : `Lỗi ${res.status}`)
  }
  return res.json()
}

export const get = <T>(path: string) => api<T>(path)
export const post = <T>(path: string, body: unknown) => api<T>(path, { method: 'POST', body: JSON.stringify(body) })

// Giữ dữ liệu cũ trong lúc tải để màn hình không nhấp nháy.
export function useApi<T>(path: string) {
  const [data, setData] = useState<T | null>(null)
  const [error, setError] = useState<string | null>(null)
  useEffect(() => {
    let stale = false
    get<T>(path).then(
      (d) => { if (!stale) { setData(d); setError(null) } },
      (e) => { if (!stale) setError(e instanceof ApiError ? e.message : 'Không kết nối được máy chủ') },
    )
    return () => { stale = true }
  }, [path])
  return { data, error }
}
