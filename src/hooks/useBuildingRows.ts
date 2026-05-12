import { useCallback, useEffect, useState } from 'react'
import type { BuildingRow } from '../types/building'
import { apiUrl } from '../utils/apiBase'

/** GET /api/building 全表（可按个案在组件内 filter） */
export function useBuildingRows() {
  const [rows, setRows] = useState<BuildingRow[]>([])
  const [loading, setLoading] = useState(false)

  const refresh = useCallback(async () => {
    setLoading(true)
    try {
      const res = await fetch(apiUrl('/api/building'))
      if (!res.ok) {
        setRows([])
        return
      }
      const j = (await res.json()) as { rows?: Record<string, unknown>[] }
      const raw = j.rows ?? []
      setRows(
        raw.map((r) => {
          const t = r.type ?? r.kind
          const type = t === 'file' || t === 'link' ? t : 'link'
          return { ...r, type } as BuildingRow
        }),
      )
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
