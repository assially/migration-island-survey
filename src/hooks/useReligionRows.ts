import { useCallback, useEffect, useState } from 'react'

import type { ReligionRow } from '../types/religion'

import { apiUrl } from '../utils/apiBase'



/** GET /api/religion（表不存在时返回空数组） */

export function useReligionRows() {
  const [rows, setRows] = useState<ReligionRow[]>([])
  const [loading, setLoading] = useState(false)
  const refresh = useCallback(async () => {
    setLoading(true)
    try {
      const res = await fetch(apiUrl('/api/religion'))
      if (!res.ok) {
        setRows([])
        return
      }
      const j = (await res.json()) as { rows?: ReligionRow[] }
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

