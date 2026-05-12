import type { FoodPayload, FoodQueryParams } from '../types/food'

function foodQueryString(params?: FoodQueryParams) {
  if (!params) return ''
  const sp = new URLSearchParams()
  if (params.island_case?.trim()) sp.set('island_case', params.island_case.trim())
  if (params.category?.trim()) sp.set('category', params.category.trim())
  if (params.keyword?.trim()) sp.set('keyword', params.keyword.trim())
  const s = sp.toString()
  return s ? `?${s}` : ''
}

export async function fetchFoodKeywords(params?: FoodQueryParams): Promise<FoodPayload> {
  const res = await fetch(`/api/food${foodQueryString(params)}`)
  if (!res.ok) {
    const t = await res.text()
    throw new Error(t || res.statusText)
  }
  return res.json() as Promise<FoodPayload>
}
