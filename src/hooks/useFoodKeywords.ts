import { useCallback, useEffect, useState } from 'react'
import { fetchFoodKeywords } from '../api/food'
import type { FoodPayload, FoodQueryParams } from '../types/food'

export function useFoodKeywords(enabled: boolean, query?: FoodQueryParams) {
  const [data, setData] = useState<FoodPayload | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<Error | null>(null)
  const [tick, setTick] = useState(0)

  const refetch = useCallback(() => setTick((t) => t + 1), [])

  const island = query?.island_case?.trim() ?? ''
  const cat = query?.category?.trim() ?? ''
  const kw = query?.keyword?.trim() ?? ''

  useEffect(() => {
    if (!enabled) return
    let cancel = false
    setLoading(true)
    setError(null)
    const params =
      island || cat || kw
        ? {
            ...(island ? { island_case: island } : {}),
            ...(cat ? { category: cat } : {}),
            ...(kw ? { keyword: kw } : {}),
          }
        : undefined
    fetchFoodKeywords(params)
      .then((payload) => {
        if (!cancel) setData(payload)
      })
      .catch((e) => {
        if (!cancel) setError(e instanceof Error ? e : new Error(String(e)))
      })
      .finally(() => {
        if (!cancel) setLoading(false)
      })
    return () => {
      cancel = true
    }
  }, [enabled, island, cat, kw, tick])

  return { data, loading, error, refetch }
}
