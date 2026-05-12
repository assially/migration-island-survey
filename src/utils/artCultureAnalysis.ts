/**
 * 艺术文化维度：关键词自动归类、丰富度指数、共现与导出（浏览器端规则，仅供分析参考）。
 */

import type { IslandCaseRow } from '../types/islandCase'
import { CASE_NAME_KEY } from '../types/islandCase'
import type { ArtRow } from '../types/art'
import type { LocationRow } from '../types/location'
import {
  migrationTypeLabel,
  provinceLabel,
  downloadCsv,
  type CooccurrenceLink,
} from './religionFaithAnalysis'

export const ART_TYPE_LABELS = [
  '戏曲戏剧',
  '舞蹈',
  '音乐',
  '手工技艺',
  '文学楹联',
  '民俗表演',
] as const

export type ArtTypeLabel = (typeof ART_TYPE_LABELS)[number]

export const ART_UNCLASSIFIED = '未归类' as const

const ART_RULES: { label: ArtTypeLabel; test: (s: string) => boolean }[] = [
  {
    label: '戏曲戏剧',
    test: (s) =>
      /戏曲|戏剧|京剧|昆曲|川剧|豫剧|黄梅戏|越剧|评剧|梆子|秦腔|花鼓戏|花灯戏|傩戏|地戏|木偶戏|皮影|高甲戏|梨园|唱戏|戏班|脸谱|生旦净丑|武戏|文戏|地方戏/.test(
        s,
      ),
  },
  {
    label: '舞蹈',
    test: (s) =>
      /舞蹈|舞龙|舞狮|秧歌|芦笙舞|铜鼓舞|摆手舞|跳月|原生态舞|民间舞|歌舞|群舞|独舞/.test(s),
  },
  {
    label: '音乐',
    test: (s) =>
      /音乐|民歌|山歌|小调|洞经|南音|八音|唢呐|二胡|琵琶|古筝|笛子|锣鼓|乐队|歌会|对歌|器乐|声乐|古乐/.test(
        s,
      ),
  },
  {
    label: '手工技艺',
    test: (s) =>
      /织锦|纺织|刺绣|扎染|蜡染|雕刻|木雕|石雕|陶瓷|制陶|竹编|藤编|剪纸|漆器|银饰|锻造|手工艺|非遗技艺|工艺制作|编织|錾刻/.test(
        s,
      ),
  },
  {
    label: '文学楹联',
    test: (s) =>
      /楹联|对联|诗词|赋体|碑刻|家谱|口述史|唱本|经文|匾额|题刻|诗文|书法|文学作品/.test(s),
  },
  {
    label: '民俗表演',
    test: (s) =>
      /游神|庙会|踩街|巡游|社火|灯会|抢花炮|斗牛|赛马|民俗表演|节庆活动|出会|迎神|走会|民俗游艺/.test(
        s,
      ),
  },
]

export function artTypeColors(): Record<string, string> {
  return {
    戏曲戏剧: '#722ed1',
    舞蹈: '#eb2f96',
    音乐: '#1677ff',
    手工技艺: '#fa8c16',
    文学楹联: '#52c41a',
    民俗表演: '#13c2c2',
    [ART_UNCLASSIFIED]: '#bfbfbf',
  }
}

/** 合并个案「艺术」正文与 art 表结构化字段，供归类 */
export function buildArtCorpus(c: IslandCaseRow, art: ArtRow | undefined): string {
  const narrative = String(c['艺术'] ?? '')
  const parts: string[] = [narrative]
  if (art) {
    for (const it of art.ich_items ?? []) {
      if (it.name?.trim()) parts.push(it.name.trim())
      if (it.level?.trim()) parts.push(it.level.trim())
    }
    for (const f of art.art_forms ?? []) {
      if (f.name?.trim()) parts.push(f.name.trim())
      if (f.category?.trim()) parts.push(f.category.trim())
    }
    if (art.case_highlights?.trim()) parts.push(art.case_highlights.trim())
  }
  return parts.join('\n')
}

export function classifyArtTypes(text: string): ArtTypeLabel[] {
  const t = String(text ?? '')
  if (!t.trim()) return []
  const hit = new Set<ArtTypeLabel>()
  for (const { label, test } of ART_RULES) {
    if (test(t)) hit.add(label)
  }
  return ART_TYPE_LABELS.filter((x) => hit.has(x))
}

export type ArtCaseAnalysis = {
  island_case: string
  migration_type: string
  province: string
  prefecture_city: string
  corpus: string
  artTypes: ArtTypeLabel[]
  /** 图表用：无命中时为「未归类」 */
  artTypesDisplay: string[]
  /** 每类计 1 分，0–6 */
  richnessScore: number
}

export function buildArtCaseAnalyses(
  cases: IslandCaseRow[],
  artByCase: Map<string, ArtRow>,
  locByCase: Map<string, LocationRow>,
): ArtCaseAnalysis[] {
  return cases.map((c) => {
    const name = c[CASE_NAME_KEY]
    const loc = locByCase.get(name)
    const ar = artByCase.get(name)
    const corpus = buildArtCorpus(c, ar)
    const artTypes = classifyArtTypes(corpus)
    const artTypesDisplay = artTypes.length > 0 ? [...artTypes] : [ART_UNCLASSIFIED]
    const richnessScore = artTypes.length
    return {
      island_case: name,
      migration_type: migrationTypeLabel(c, loc),
      province: provinceLabel(loc),
      prefecture_city:
        loc?.prefecture_city != null && String(loc.prefecture_city).trim()
          ? String(loc.prefecture_city).trim()
          : '—',
      corpus,
      artTypes,
      artTypesDisplay,
      richnessScore,
    }
  })
}

export function filterArtAnalyses(
  rows: ArtCaseAnalysis[],
  opts: {
    artFilter: string[]
    migrationFilter: string[]
    provinceFilter: string[]
  },
): ArtCaseAnalysis[] {
  let out = rows
  if (opts.artFilter.length) {
    out = out.filter((r) =>
      opts.artFilter.some((f) => {
        if (f === ART_UNCLASSIFIED) return r.artTypes.length === 0
        return r.artTypes.includes(f as ArtTypeLabel)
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

/** 无向共现：两两类型在同一移民岛个案中同时出现则计数 */
export function buildArtCooccurrenceLinks(analyses: ArtCaseAnalysis[]): CooccurrenceLink[] {
  const pairMap = new Map<string, number>()
  for (const a of analyses) {
    const types = a.artTypes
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

export function artAnalysesToCsvRows(analyses: ArtCaseAnalysis[]): string[][] {
  const header = [
    '汉族移民岛典型案例',
    '移民类型',
    '省份',
    '地级/州府',
    '艺术类型_自动',
    '丰富度指数',
    ...ART_TYPE_LABELS,
  ]
  const body = analyses.map((r) => {
    const flags = ART_TYPE_LABELS.map((t) => (r.artTypes.includes(t) ? '1' : '0'))
    return [
      r.island_case,
      r.migration_type,
      r.province,
      r.prefecture_city,
      r.artTypes.length ? r.artTypes.join('；') : ART_UNCLASSIFIED,
      String(r.richnessScore),
      ...flags,
    ]
  })
  return [header, ...body]
}

export function exportArtCsv(analyses: ArtCaseAnalysis[], filename?: string) {
  const name = filename ?? `艺术文化分析_${new Date().toISOString().slice(0, 10)}.csv`
  downloadCsv(name, artAnalysesToCsvRows(analyses))
}

export async function exportArtExcel(analyses: ArtCaseAnalysis[], filename?: string) {
  const { utils, writeFile } = await import('xlsx')
  const rows = artAnalysesToCsvRows(analyses)
  const ws = utils.aoa_to_sheet(rows)
  const wb = utils.book_new()
  utils.book_append_sheet(wb, ws, '艺术文化')
  const name = filename ?? `艺术文化分析_${new Date().toISOString().slice(0, 10)}.xlsx`
  writeFile(wb, name)
}
