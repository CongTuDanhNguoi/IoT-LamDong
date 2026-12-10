import Constants from 'expo-constants'
import { useCallback, useEffect, useState } from 'react'

// Điện thoại và máy tính cùng Wi-Fi: lấy IP máy tính từ chính địa chỉ mà Expo đang phát.
const host = Constants.expoConfig?.hostUri?.split(':')[0] ?? 'localhost'
export const API = process.env.EXPO_PUBLIC_API_URL ?? `http://${host}:8000`

export interface Session { token: string; role: string; name: string }
export interface Station {
  id: string; name: string; cluster: number; crop: 'coffee' | 'pepper'; danger: boolean
  ph: number; om: number; n: number; p: number; k: number; cec: number; vwc: number; ec: number; temp: number
}
export interface Alert { stationId: string; stationName: string; metric: string; level: 'warn' | 'danger'; text: string; badDays: number }
export interface Recommendation {
  doses: { el: 'N' | 'P' | 'K'; practice: number; base: number; dose: number; saving: number; parts: { label: string; value: number }[] }[]
  guards: { ok: boolean; text: string }[]
}
export interface Garden {
  id: string; name: string; station: string; ph: number; ec: number; vwc: number; temp: number
  advice?: string[]; confidence?: number; leaf?: string // HTX chỉ nhận chỉ số đất
}
export interface Message { id: number; time: string; from: string; text: string }
export interface Region {
  cluster: number; crop: 'coffee' | 'pepper'; stations: number
  doses: { el: string; dose: number; saving: number }[]; guards: string[]
}
export interface Entry { id: number; time: string; kind: string; note: string; status: 'pending' | 'approved' | 'rejected'; comment: string }
export interface LeafResult { symptoms: string[]; severity: number; model: string; time: string; crossCheck?: string[] }

// Phiên đăng nhập giữ trong bộ nhớ app. shortcut: chưa lưu bền khi đóng app.
let session: Session | null = null
export const setAppSession = (s: Session | null) => { session = s }

export class ApiError extends Error {
  status: number
  constructor(status: number, message: string) {
    super(message)
    this.status = status
  }
}

export async function request<T>(path: string, method: 'GET' | 'POST' = 'GET', body?: unknown): Promise<T> {
  const res = await fetch(API + path, {
    method,
    headers: { 'Content-Type': 'application/json', ...(session ? { Authorization: `Bearer ${session.token}` } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body),
  })
  const data = await res.json().catch(() => null)
  if (!res.ok) throw new ApiError(res.status, typeof data?.detail === 'string' ? data.detail : `Lỗi ${res.status}`)
  return data as T
}

export function useApi<T>(path: string | null) {
  const [data, setData] = useState<T | null>(null)
  const [error, setError] = useState(false)
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    if (!path) return
    let stale = false
    setError(false)
    request<T>(path).then(
      (d) => { if (!stale) setData(d) },
      () => { if (!stale) setError(true) },
    )
    return () => { stale = true }
  }, [path, attempt])

  const reload = useCallback(() => setAttempt((a) => a + 1), [])
  return { data, error, reload }
}
