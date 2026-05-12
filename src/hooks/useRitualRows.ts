import { useCallback, useEffect, useState } from 'react'
import type { RitualRow } from '../types/ritual'
import { apiUrl } from '../utils/apiBase'

/** GET /api/ritual（表不存在时返回空数组） */
export function useRitualRows() {
  const [rows, setRows] = useState<RitualRow[]>([])
  const [loading, setLoading] = useState(false)

  const refresh = useCallback(async () => {
    setLoading(true)
    try {
      const res = await fetch(apiUrl('/api/ritual'))
      if (!res.ok) {
        setRows([])
        return
      }
      const j = (await res.json()) as { rows?: RitualRow[] }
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
