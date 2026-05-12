import { useCallback, useEffect, useState } from 'react'
import type { ArtRow } from '../types/art'
import { apiUrl } from '../utils/apiBase'

/** GET /api/art（表不存在时返回空数组） */
export function useArtRows() {
  const [rows, setRows] = useState<ArtRow[]>([])
  const [loading, setLoading] = useState(false)

  const refresh = useCallback(async () => {
    setLoading(true)
    try {
      const res = await fetch(apiUrl('/api/art'))
      if (!res.ok) {
        setRows([])
        return
      }
      const j = (await res.json()) as { rows?: ArtRow[] }
      setRows(j.rows ?? [])
    } catch {
      setRows([])
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void refresh()
  }, [refresh])

  return { rows, loading, refresh }
}
