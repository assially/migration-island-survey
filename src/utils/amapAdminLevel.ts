/** 省 / 市 / 区县 / 街道（乡镇级常见落在 district 或 street；街道可能无 polyline） */
const ADMIN_POLYGON_LEVELS = new Set([
  'province',
  'city',
  'district',
  'street',
])

/**
 * 仅保留标准行政区划级别，排除国家等；level 缺省时为兼容旧数据仍接受。
 */
export function isAmapAdminPolygonLevel(level: unknown): boolean {
  const L = String(level ?? '')
    .toLowerCase()
    .trim()
  if (!L) return true
  if (L === 'country') return false
  return ADMIN_POLYGON_LEVELS.has(L)
}
