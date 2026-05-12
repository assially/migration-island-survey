/** 与后端 `/api/island-cases` 及原 `public/data/island-cases.json` 结构对齐 */
export const CASE_NAME_KEY = '汉族移民岛典型案例' as const
export const MIGRATION_TYPE_KEY = '移民类型' as const
export const LOCATION_KEY = '地理位置信息' as const
export const HISTORY_KEY = '历史脉络梳理' as const

export type DimensionKey =
  | typeof CASE_NAME_KEY
  | typeof MIGRATION_TYPE_KEY
  | typeof LOCATION_KEY
  | typeof HISTORY_KEY
  | '饮食'
  | '建筑'
  | '语言'
  | '服饰'
  | '人生仪礼'
  | '岁时节庆'
  | '艺术'
  | '宗教信仰'
  | '生计方式'

export type IslandCaseRow = Partial<Record<DimensionKey, string | null>> &
  Record<typeof CASE_NAME_KEY, string>

export interface IslandCasesPayload {
  schemaVersion: number
  dimensions: DimensionKey[]
  cases: IslandCaseRow[]
}
