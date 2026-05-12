/** 与 GET /api/building 对齐：维度由 `building` 窄表合并；附件行为 `building_attachment`（type 为 file|link） */
export type BuildingAttachmentType = 'file' | 'link'

export interface BuildingRow {
  id: number
  island_case: string
  type: BuildingAttachmentType
  title: string | null
  /** 附件地址；维度专用行可为空（仅存七类字段） */
  url: string | null
  /** 地理关联 */
  geographic_relation?: string | null
  /** 文化标签 */
  cultural_tags?: string | null
  /** 形制 */
  form_style?: string | null
  /** 材料 */
  materials?: string | null
  /** 结构 */
  structure?: string | null
  /** 防御设计 */
  defensive_design?: string | null
  /** 文化符号 */
  cultural_symbols?: string | null
  /** 关联 sql/resources.sql 中 resources.id */
  resource_id?: number | null
  created_at?: string
}

export interface BuildingListPayload {
  schemaVersion: number
  rows: BuildingRow[]
}
