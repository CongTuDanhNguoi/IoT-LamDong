import { useEffect, useState } from 'react'

export async function get<T>(path: string): Promise<T> {
  const res = await fetch(path)
  if (!res.ok) throw new Error(`API ${res.status}`)
  return res.json()
}

// Giữ dữ liệu cũ trong lúc tải để màn hình không nhấp nháy.
export function useApi<T>(path: string) {
  const [data, setData] = useState<T | null>(null)
  const [error, setError] = useState(false)
  useEffect(() => {
    let stale = false
    get<T>(path).then(
      (d) => { if (!stale) { setData(d); setError(false) } },
      () => { if (!stale) setError(true) },
    )
    return () => { stale = true }
  }, [path])
  return { data, error }
}
