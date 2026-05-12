import { useCallback, useEffect, useState } from 'react'
import { fetchIslandCases, invalidateIslandCasesCache } from '../api/islandCases'
import type { IslandCasesPayload } from '../types/islandCase'

export function useIslandCases() {
  const [data, setData] = useState<IslandCasesPayload | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<Error | null>(null)
  const [tick, setTick] = useState(0)
  const refetch = useCallback(() => {
    invalidateIslandCasesCache()
    setTick((t) => t + 1)
  }, [])

  useEffect(() => {
    let cancelled = false
    setLoading(true)
    fetchIslandCases()
      .then((payload) => {
        if (!cancelled) {
          setData(payload)
          setError(null)
        }
      })
      .catch((e: unknown) => {
        if (!cancelled)
          setError(e instanceof Error ? e : new Error(String(e)))
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [tick])

  return { data, loading, error, refetch }
}
