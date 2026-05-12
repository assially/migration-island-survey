/**
 * 宗教信仰维度：关键词自动归类、融合指数、共现与导出（浏览器端规则，仅供分析参考）。
 */

import type { IslandCaseRow } from '../types/islandCase'
import { CASE_NAME_KEY, MIGRATION_TYPE_KEY } from '../types/islandCase'
import type { ReligionRow } from '../types/religion'
import type { LocationRow } from '../types/location'

/** 与需求一致的六类信仰关键词归类 */
export const FAITH_TYPE_LABELS = [
  '祖先崇拜',
  '道教',
  '佛教',
  '民间神祇',
  '自然崇拜',
  '少数民族融合',
] as const

export type FaithTypeLabel = (typeof FAITH_TYPE_LABELS)[number]

export const UNCLASSIFIED = '未归类' as const

const FAITH_RULES: { label: FaithTypeLabel; test: (s: string) => boolean }[] = [
  {
    label: '祖先崇拜',
    test: (s) =>
      /祖先崇拜|祖先祭祀|祭祖|祠堂|宗祠|牌位|谱系|宗族|清明|中元|扫墓|家庙|祖宗/.test(s),
  },
  {
    label: '道教',
    test: (s) =>
      /道教|道士|道观|道场|斋醮|醮仪|符箓|三清|玉皇|真武|道乐|老君|天师/.test(s),
  },
  {
    label: '佛教',
    test: (s) =>
      /佛教|佛寺|寺庙|菩萨|观音|罗汉|僧人|法会|佛经|禅宗|比丘|佛堂|庵堂|释迦|阿弥陀佛/.test(s),
  },
  {
    label: '民间神祇',
    test: (s) =>
      /民间神祇|民间信仰|土地公|城隍|王爷|关帝|境主|王爷庙|神庙|庙会|游神|妈祖|地方神|村庙|境主公/.test(
        s,
      ),
  },
  {
    label: '自然崇拜',
    test: (s) =>
      /自然崇拜|山神|水神|树神|石头崇拜|风水|龙脉|天地|日月|自然神|灵石|古树|敬山|敬水/.test(s),
  },
  {
    label: '少数民族融合',
    test: (s) =>
      /少数民族|侗族|苗族|瑶族|壮族|彝族|黎族|畲族|土家族|本土化吸纳|民族融合|周边民族|与侗|与苗|与瑶|与壮|汉侗|汉苗/.test(
        s,
      ),
  },
]

const CORE_TYPES_FOR_MULTI: FaithTypeLabel[] = ['祖先崇拜', '道教', '佛教', '民间神祇']

const MULTI_RELIGION_RE = /多教|并存|兼信|佛道|儒释|三教|多元信仰|儒释道|佛道教/

export function faithTypeColors(): Record<string, string> {
  return {
    祖先崇拜: '#722ed1',
    道教: '#1677ff',
    佛教: '#fa8c16',
    民间神祇: '#eb2f96',
    自然崇拜: '#52c41a',
    少数民族融合: '#13c2c2',
    [UNCLASSIFIED]: '#bfbfbf',
  }
}

/** 合并个案「宗教信仰」正文与 religion 表结构化字段，供归类 */
export function buildReligionCorpus(
  c: IslandCaseRow,
  religion: ReligionRow | undefined,
): string {
  const narrative = String(c['宗教信仰'] ?? '')
  const parts: string[] = [narrative]
  if (religion) {
    for (const g of religion.ceremony_stages ?? []) {
      if (g.category) parts.push(g.category)
      for (const step of g.steps ?? []) parts.push(step)
    }
  }
  return parts.join('\n')
}

/** 按关键词命中多标签（可并存） */
export function classifyFaithTypes(text: string): FaithTypeLabel[] {
  const t = String(text ?? '')
  if (!t.trim()) return []
  const hit = new Set<FaithTypeLabel>()
  for (const { label, test } of FAITH_RULES) {
    if (test(t)) hit.add(label)
  }
  return FAITH_TYPE_LABELS.filter((x) => hit.has(x))
}

export type FusionParts = {
  /** 多教并存 */
  multiCoexist: boolean
  folk: boolean
  nature: boolean
  ethnicFusion: boolean
}

export function computeFusionIndex(
  faithTypes: FaithTypeLabel[],
  corpus: string,
): { score: number; parts: FusionParts } {
  const coreHits = faithTypes.filter((x) => CORE_TYPES_FOR_MULTI.includes(x))
  const multiCoexist =
    coreHits.length >= 2 || MULTI_RELIGION_RE.test(corpus)
  const folk = faithTypes.includes('民间神祇')
  const nature = faithTypes.includes('自然崇拜')
  const ethnicFusion = faithTypes.includes('少数民族融合')
  const parts: FusionParts = {
    multiCoexist,
    folk,
    nature,
    ethnicFusion,
  }
  const score =
    (multiCoexist ? 1 : 0) +
    (folk ? 1 : 0) +
    (nature ? 1 : 0) +
    (ethnicFusion ? 1 : 0)
  return { score, parts }
}

export type ReligionCaseAnalysis = {
  island_case: string
  migration_type: string
  province: string
  prefecture_city: string
  corpus: string
  faithTypes: FaithTypeLabel[]
  /** 图表用：无命中时为「未归类」 */
  faithTypesDisplay: string[]
  fusionScore: number
  fusionParts: FusionParts
}

export function migrationTypeLabel(c: IslandCaseRow, loc?: LocationRow): string {
  const fromCase = String(c[MIGRATION_TYPE_KEY] ?? '').trim()
  if (fromCase) return fromCase
  const fromLoc = loc?.migration_type != null ? String(loc.migration_type).trim() : ''
  if (fromLoc) return fromLoc
  return '未标注'
}

export function provinceLabel(loc?: LocationRow): string {
  const p = loc?.province != null ? String(loc.province).trim() : ''
  return p || '未填省份'
}

export function buildReligionCaseAnalyses(
  cases: IslandCaseRow[],
  religionByCase: Map<string, ReligionRow>,
  locByCase: Map<string, LocationRow>,
): ReligionCaseAnalysis[] {
  return cases.map((c) => {
    const name = c[CASE_NAME_KEY]
    const loc = locByCase.get(name)
    const rr = religionByCase.get(name)
    const corpus = buildReligionCorpus(c, rr)
    const faithTypes = classifyFaithTypes(corpus)
    const faithTypesDisplay =
      faithTypes.length > 0 ? [...faithTypes] : [UNCLASSIFIED]
    const { score, parts } = computeFusionIndex(faithTypes, corpus)
    return {
      island_case: name,
      migration_type: migrationTypeLabel(c, loc),
      province: provinceLabel(loc),
      prefecture_city:
        loc?.prefecture_city != null && String(loc.prefecture_city).trim()
          ? String(loc.prefecture_city).trim()
          : '—',
      corpus,
      faithTypes,
      faithTypesDisplay,
      fusionScore: score,
      fusionParts: parts,
    }
  })
}

/** 过滤：信仰类型（任一命中）、移民类型、省份 */
export function filterReligionAnalyses(
  rows: ReligionCaseAnalysis[],
  opts: {
    faithFilter: string[]
    migrationFilter: string[]
    provinceFilter: string[]
  },
): ReligionCaseAnalysis[] {
  let out = rows
  if (opts.faithFilter.length) {
    out = out.filter((r) =>
      opts.faithFilter.some((f) => {
        if (f === UNCLASSIFIED) return r.faithTypes.length === 0
        return r.faithTypes.includes(f as FaithTypeLabel)
      }),
    )
  }
  if (opts.migrationFilter.length) {
    out = out.filter((r) => opts.migrationFilter.includes(r.migration_type))
  }
  if (opts.provinceFilter.length) {
    out = out.filter((r) => opts.provinceFilter.includes(r.province))
  }
  return out
}

export type CooccurrenceLink = { source: string; target: string; value: number }

/** 无向共现：两两类型在同一案例中同时出现则计数 */
export function buildFaithCooccurrenceLinks(
  analyses: ReligionCaseAnalysis[],
): CooccurrenceLink[] {
  const pairMap = new Map<string, number>()
  for (const a of analyses) {
    const types = a.faithTypes
    if (types.length < 2) continue
    for (let i = 0; i < types.length; i++) {
      for (let j = i + 1; j < types.length; j++) {
        const x = types[i]
        const y = types[j]
        const [lo, hi] = x < y ? [x, y] : [y, x]
        const key = `${lo}\0${hi}`
        pairMap.set(key, (pairMap.get(key) ?? 0) + 1)
      }
    }
  }
  const links: CooccurrenceLink[] = []
  for (const [k, value] of pairMap) {
    const [source, target] = k.split('\0')
    links.push({ source, target, value })
  }
  links.sort((a, b) => b.value - a.value)
  return links
}

/** 五数概括，供 ECharts boxplot */
export function fiveNumberSummary(sorted: number[]): [number, number, number, number, number] {
  if (sorted.length === 0) return [0, 0, 0, 0, 0]
  const s = [...sorted].sort((x, y) => x - y)
  const n = s.length
  const min = s[0]
  const max = s[n - 1]
  const q = (p: number) => {
    if (n === 1) return s[0]
    const pos = (n - 1) * p
    const lo = Math.floor(pos)
    const hi = Math.ceil(pos)
    if (lo === hi) return s[lo]
    return s[lo] + (s[hi] - s[lo]) * (pos - lo)
  }
  return [min, q(0.25), q(0.5), q(0.75), max]
}

function escapeCsvCell(cell: string): string {
  if (/[",\n\r]/.test(cell)) return `"${cell.replace(/"/g, '""')}"`
  return cell
}

export function religionAnalysesToCsvRows(analyses: ReligionCaseAnalysis[]): string[][] {
  const header = [
    '汉族移民岛典型案例',
    '移民类型',
    '省份',
    '地级/州府',
    '信仰类型_自动',
    '融合指数',
    '多教并存',
    '民间神祇',
    '自然崇拜',
    '少数民族融合',
  ]
  const body = analyses.map((r) => [
    r.island_case,
    r.migration_type,
    r.province,
    r.prefecture_city,
    r.faithTypes.length ? r.faithTypes.join('；') : UNCLASSIFIED,
    String(r.fusionScore),
    r.fusionParts.multiCoexist ? '1' : '0',
    r.fusionParts.folk ? '1' : '0',
    r.fusionParts.nature ? '1' : '0',
    r.fusionParts.ethnicFusion ? '1' : '0',
  ])
  return [header, ...body]
}

export function downloadCsv(filename: string, rows: string[][]): void {
  const BOM = '\uFEFF'
  const lines = rows.map((r) => r.map((c) => escapeCsvCell(String(c))).join(','))
  const blob = new Blob([BOM + lines.join('\n')], { type: 'text/csv;charset=utf-8;' })
  const a = document.createElement('a')
  const url = URL.createObjectURL(blob)
  a.href = url
  a.download = filename
  a.click()
  URL.revokeObjectURL(url)
}
