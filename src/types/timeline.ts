/** WGS84，与 plot_lat/plot_lng 一致 */
export interface PlotPoint {
  lat: number
  lng: number
}

export interface TimelineSegment {
  id: number
  sort_order: number
  start_year: number | null
  end_year: number | null
  open_end: boolean
  dynasty_label: string | null
  geographic_location: string
  stage_description: string
  plot_lat: number | null
  plot_lng: number | null
  /** 该时段叙事中多点（服务端 inferPlotPathAndLabels） */
  plot_path?: PlotPoint[]
  /** 与 plot_path 一一对应的地点标签 */
  plot_labels?: string[]
  /** 与 plot_path 同序：行政区边界 GeoJSON Feature 字符串，缺省或 null 表示未匹配到边界 */
  plot_boundaries?: (string | null)[]
  /** 地点串中各关键词对应的行政区面（与 plot_boundaries 按 adcode 去重合并展示，类似 location 地图阴影） */
  plot_place_shadows?: string[]
}

export interface TimelineCase {
  island_case: string
  immigration_type: string | null
  segments: TimelineSegment[]
}

export interface TimelinePayload {
  schemaVersion: number
  cases: TimelineCase[]
}
