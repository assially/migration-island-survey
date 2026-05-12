import type { LocationsPayload } from '../types/location'

export async function fetchLocations(): Promise<LocationsPayload> {
  const res = await fetch('/api/locations')
  if (!res.ok) {
    let detail = `${res.status} ${res.statusText}`
    try {
      const j = (await res.json()) as { error?: string }
      if (j?.error) detail = j.error
    } catch {
      /* ignore */
    }
    throw new Error(`加载地理位置数据失败: ${detail}`)
  }
  return res.json() as Promise<LocationsPayload>
}
