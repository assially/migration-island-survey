import {
  CASE_NAME_KEY,
  MIGRATION_TYPE_KEY,
  type IslandCaseRow,
} from '../types/islandCase'

export function countByMigrationType(
  cases: IslandCaseRow[],
): { type: string; count: number }[] {
  const m = new Map<string, number>()
  for (const c of cases) {
    const t = (c[MIGRATION_TYPE_KEY] ?? '未标注').trim() || '未标注'
    m.set(t, (m.get(t) ?? 0) + 1)
  }
  return [...m.entries()]
    .map(([type, count]) => ({ type, count }))
    .sort((a, b) => b.count - a.count)
}

export function caseOptionsForFilter(cases: IslandCaseRow[]) {
  return cases.map((c) => ({
    value: c[CASE_NAME_KEY],
    label: c[CASE_NAME_KEY],
  }))
}

/** 与后端 locationGeocode PROVINCE_ALIASES 对齐的常见简称 → 规范省名 */
const PROVINCE_SHORT_IN_TEXT: [string, string[]][] = [
  ['贵州省', ['贵州', '黔']],
  ['云南省', ['云南', '滇']],
  ['四川省', ['四川']],
  ['青海省', ['青海']],
  ['海南省', ['海南']],
  ['内蒙古自治区', ['内蒙古']],
  ['广西壮族自治区', ['广西省', '广西']],
  ['宁夏回族自治区', ['宁夏']],
  ['新疆维吾尔自治区', ['新疆']],
  ['西藏自治区', ['西藏']],
  ['香港特别行政区', ['香港']],
  ['澳门特别行政区', ['澳门']],
  ['北京市', ['北京']],
  ['天津市', ['天津']],
  ['上海市', ['上海']],
  ['重庆市', ['重庆']],
]

/** 从「地理位置信息」中取省级行政区关键词（启发式，用于侧栏筛选） */
export function inferRegionHints(cases: IslandCaseRow[]): string[] {
  const set = new Set<string>()
  const re =
    /([\u4e00-\u9fa5]{2,10}(?:省|自治区|特别行政区)|北京|天津|上海|重庆)/
  for (const c of cases) {
    const loc = c['地理位置信息']
    if (!loc) continue
    const m = loc.match(re)
    if (m) set.add(m[1])
  }
  for (const c of cases) {
    const loc = String(c['地理位置信息'] ?? '')
    if (!loc) continue
    for (const [label, keys] of PROVINCE_SHORT_IN_TEXT) {
      if (keys.some((k) => loc.includes(k))) set.add(label)
    }
  }
  return [...set].sort()
}
