/** 与表 `location` 及 GET /api/locations 对齐 */

export interface LocationRow {
  island_case: string
  migration_type: string | null
  location_text: string
  /** 省级：省 / 自治区 / 直辖市（含特别行政区省级口径） */
  province: string | null
  /** 省级下一级（自治州/地区/盟/地级市/州/市辖区/自治县等），字段名历史沿用 */
  prefecture_city: string | null
  center_lng: number | string | null
  center_lat: number | string | null
  uncertainty_km: number | string | null
  bbox_west: number | string | null
  bbox_south: number | string | null
  bbox_east: number | string | null
  bbox_north: number | string | null
  extent_summary: string | null
  parse_method: string | null
  admin_shadow_name: string | null
  admin_shadow_level: string | null
  boundary_geojson: string | null
  sort_order: number
}

export interface LocationsPayload {
  schemaVersion: number
  locations: LocationRow[]
}
