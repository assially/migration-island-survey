/** 与 GET /api/resources 及表 `resources` 对齐 */
export interface ResourceRow {
  id: number
  island_case: string
  category: string
  subcategory: string | null
  title: string
  url: string
  /** link=外部链接，file=附件存储 */
  resource_type: string
  created_at?: string
}
