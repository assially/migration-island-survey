/** GET /api/food 可选查询参数 */
export interface FoodQueryParams {
  island_case?: string
  category?: string
  /** 食物名/关键词，服务端按 LIKE %keyword% 匹配 */
  keyword?: string
}

/** 与 server/foodKeywordLexicon.mjs 中 FOOD_CATEGORY_ORDER 一致（筛选下拉） */
export const FOOD_CATEGORY_OPTIONS = [
  '主食类',
  '肉食/副食类',
  '豆制品/素食类',
  '节庆/仪式食品',
  '调味/饮品类',
] as const

/** 与 GET /api/food 对齐 */
export interface FoodRow {
  id?: number
  island_case: string
  keyword: string
  category: string
  hit_count: number
  /** 配图路径；未设置时为 null */
  photo_path: string | null
  /** 1=手工维护，重提取原文时保留 */
  is_manual?: number
}

export interface FoodPayload {
  schemaVersion: number
  categories: string[]
  rows: FoodRow[]
}
