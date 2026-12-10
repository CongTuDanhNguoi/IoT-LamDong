import Constants from 'expo-constants'
import { useCallback, useEffect, useState } from 'react'

// Điện thoại và máy tính cùng Wi-Fi: lấy IP máy tính từ chính địa chỉ mà Expo đang phát.
const host = Constants.expoConfig?.hostUri?.split(':')[0] ?? 'localhost'
export const API = process.env.EXPO_PUBLIC_API_URL ?? `http://${host}:8000`

export interface Station {
  id: string; name: string; cluster: number; crop: 'coffee' | 'pepper'; danger: boolean
  ph: number; om: number; n: number; p: number; k: number; cec: number; vwc: number; ec: number; temp: number
}
export interface Alert { stationId: string; stationName: string; metric: string; level: 'warn' | 'danger'; text: string; badDays: number }
export interface Recommendation {
  doses: { el: 'N' | 'P' | 'K'; practice: number; base: number; dose: number; saving: number; parts: { label: string; value: number }[] }[]
  guards: { ok: boolean; text: string }[]
}

export function useApi<T>(path: string) {
  const [data, setData] = useState<T | null>(null)
  const [error, setError] = useState(false)
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    let stale = false
    setError(false)
    fetch(API + path)
      .then((r) => (r.ok ? r.json() : Promise.reject(r.status)))
      .then((d) => { if (!stale) setData(d) })
      .catch(() => { if (!stale) setError(true) })
    return () => { stale = true }
  }, [path, attempt])

  const reload = useCallback(() => setAttempt((a) => a + 1), [])
  return { data, error, reload }
}
