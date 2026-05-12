import { wgs84ToGcjLeaflet } from './mapCoords'

/** 驾车 / 公交 / 步行 / 骑行 */
export type AmapNavigationMode = 'car' | 'bus' | 'walk' | 'ride'

/**
 * 高德 URI API：路线规划页，终点为库内 WGS84 经转换后的 GCJ-02。
 * @see https://lbs.amap.com/api/uri-api/guide/travel/route
 */
export function buildAmapNavigationToUrl(
  wgsLng: number,
  wgsLat: number,
  destDisplayName: string,
  options?: { src?: string; mode?: AmapNavigationMode },
): string {
  const [gcjLat, gcjLng] = wgs84ToGcjLeaflet(wgsLat, wgsLng)
  const name = (destDisplayName.trim() || '目的地').slice(0, 100)
  const src = (options?.src ?? 'migration-island-survey').slice(0, 50)
  const mode = options?.mode ?? 'car'
  const to = `${gcjLng},${gcjLat},${name}`
  const q = new URLSearchParams()
  q.set('to', to)
  q.set('mode', mode)
  q.set('policy', '1')
  q.set('src', src)
  q.set('coordinate', 'gaode')
  q.set('callnative', '1')
  return `https://uri.amap.com/navigation?${q.toString()}`
}
