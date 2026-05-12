/** 与前端 `IslandCasesPayload` / `island-cases.json` 列顺序一致 */
export const DIMENSIONS_ORDER = [
  '汉族移民岛典型案例',
  '移民类型',
  '地理位置信息',
  '历史脉络梳理',
  '饮食',
  '建筑',
  '语言',
  '服饰',
  '人生仪礼',
  '岁时节庆',
  '艺术',
  '宗教信仰',
  '生计方式',
]

const UI_KEYS = new Set(DIMENSIONS_ORDER)

/** dimension_key（英文或中文）→ 前端列名 */
const KEY_TO_UI = {
  HISTORY: '历史脉络梳理',
  HISTORY_NARRATIVE: '历史脉络梳理',
  DIET: '饮食',
  ARCHITECTURE: '建筑',
  LANGUAGE: '语言',
  CLOTHING: '服饰',
  LIFE_RITUAL: '人生仪礼',
  FESTIVAL: '岁时节庆',
  ART: '艺术',
  RELIGION: '宗教信仰',
  LIVELIHOOD: '生计方式',
}

export function resolveDimensionColumn(dimension_key, dimension_label) {
  if (dimension_key != null && UI_KEYS.has(String(dimension_key))) {
    return String(dimension_key)
  }
  const raw = String(dimension_key ?? '')
  const up = raw.toUpperCase().replace(/\s+/g, '_')
  if (KEY_TO_UI[up]) return KEY_TO_UI[up]
  if (dimension_label != null && UI_KEYS.has(String(dimension_label))) {
    return String(dimension_label)
  }
  return null
}

export function rowToCaseWide(row) {
  return {
    汉族移民岛典型案例: row.case_name,
    移民类型: row.migration_type ?? null,
    地理位置信息: row.location_text ?? null,
    历史脉络梳理: row.history_text ?? null,
    饮食: row.diet_text ?? null,
    建筑: row.architecture_text ?? null,
    语言: row.language_text ?? null,
    服饰: row.clothing_text ?? null,
    人生仪礼: row.life_ritual_text ?? null,
    岁时节庆: row.festival_text ?? null,
    艺术: row.art_text ?? null,
    宗教信仰: row.religion_text ?? null,
    生计方式: row.livelihood_text ?? null,
  }
}

export function buildPayloadFromWideRows(rows) {
  return {
    schemaVersion: 1,
    dimensions: [...DIMENSIONS_ORDER],
    cases: rows.map((r) => rowToCaseWide(r)),
  }
}

export function buildCaseFromNormalized(caseRow, dimRows) {
  const o = {
    汉族移民岛典型案例: caseRow.case_name,
    移民类型: caseRow.migration_type_label ?? null,
    地理位置信息: caseRow.location_text ?? null,
  }
  for (const d of dimRows) {
    const col = resolveDimensionColumn(d.dimension_key, d.dimension_label)
    if (col && col !== '汉族移民岛典型案例' && col !== '移民类型' && col !== '地理位置信息') {
      o[col] = d.body
    }
  }
  return o
}

export function buildPayloadFromNormalized(cases, dimsByCaseId) {
  const list = cases.map((c) =>
    buildCaseFromNormalized(c, dimsByCaseId.get(Number(c.id)) ?? []),
  )
  return {
    schemaVersion: 1,
    dimensions: [...DIMENSIONS_ORDER],
    cases: list,
  }
}
