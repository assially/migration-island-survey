import type { BuildingRow } from '../types/building'
import type { IslandCaseRow } from '../types/islandCase'
import { CASE_NAME_KEY, LOCATION_KEY, MIGRATION_TYPE_KEY } from '../types/islandCase'

/** 本地规则词表与 `server/architectureLocalInference.mjs` 需保持同步（批量入库脚本用）。 */

/** 建筑文化标签：id 用于筛选，label 用于展示 */
export const ARCHITECTURE_TAG_CATALOG: {
  id: string
  label: string
  keywords: string[]
}[] = [
  {
    id: 'military_defense',
    label: '军事防御型',
    keywords: [
      '军事',
      '防御',
      '碉堡',
      '戍楼',
      '护墙',
      '城堡',
      '屯堡',
      '望楼',
      '栅门',
      '亦兵亦农',
      '卫所',
      '千户',
    ],
  },
  {
    id: 'central_courtyard',
    label: '中原合院型',
    keywords: [
      '四合院',
      '三合院',
      '中轴',
      '礼制',
      '宗族',
      '堂屋',
      '院落',
      '江淮',
      '天井',
    ],
  },
  {
    id: 'stilt_influence',
    label: '干栏式影响型',
    keywords: ['吊脚楼', '干栏', '干栏式'],
  },
  {
    id: 'chinese_western_fusion',
    label: '中西合璧型',
    keywords: ['西式', '西洋', '中西合璧', '西化', '欧风', '洋楼'],
  },
  {
    id: 'diannan_courtyard',
    label: '滇南合院型',
    keywords: ['三坊一照壁', '四合五天井', '六合同春', '和顺', '建水'],
  },
  {
    id: 'minnan_stone',
    label: '闽粤石构型',
    keywords: ['花岗岩', '出砖入石', '红砖', '崇武', '压顶', '抗台风'],
  },
  {
    id: 'xiangqian_inn',
    label: '湘黔窨子屋型',
    keywords: ['窨子屋', '马头墙', '封火', '八卦阵'],
  },
  {
    id: 'hakka_cluster',
    label: '客家聚居型',
    keywords: ['客家', '围龙屋', '夏布', '荣昌'],
  },
  {
    id: 'stone_fortress_longli',
    label: '明代城堡型（隆里）',
    keywords: ['隆里', '三街六巷', '城堡', '活化石'],
  },
]

const FORM_WORDS = [
  '三合院',
  '四合院',
  '三坊一照壁',
  '四合五天井',
  '六合同春',
  '城堡',
  '窨子屋',
  '吊脚楼',
  '地底屋',
  '围龙屋',
  '合院式',
  '合院',
  '天井',
  '江淮',
  '八卦阵布局',
  '八卦阵',
  '三街六巷',
  '船形屋',
  '平房',
]

const MATERIAL_WORDS = [
  '石料',
  '石块',
  '巨石',
  '石板',
  '砖石',
  '青砖',
  '红砖',
  '夯土',
  '土木',
  '砖木',
  '木构',
  '杉木',
  '梓木',
  '青瓦',
  '瓦板',
  '茅草',
  '竹木',
  '花岗岩',
  '出砖入石',
]

const STRUCTURE_WORDS = [
  '构架',
  '木构架',
  '穿斗',
  '抬梁',
  '榫卯',
  '承重',
  '山墙',
  '硬山',
  '屋檐',
]

const DEFENSE_WORDS = [
  '护墙',
  '碉堡',
  '戍楼',
  '门洞',
  '拱形门',
  '栅门',
  '望楼',
  '闸子门',
  '高墙',
  '小窗',
  '防御',
  '瞭望',
  '防盗',
  '防火',
  '防匪',
  '抗台风',
  '防风',
  '封火',
]

const SYMBOL_WORDS = [
  '宗祠',
  '祠堂',
  '文昌',
  '礼制',
  '儒家',
  '风水',
  '雕刻',
  '木雕',
  '石雕',
  '砖雕',
  '门楣',
  '窗棂',
  '柱础',
  '楹联',
  '妈祖',
  '城隍',
  '神龛',
]

function collectHits(text: string, dict: string[], max = 6): string {
  if (!text?.trim()) return '—'
  const hits: string[] = []
  const seen = new Set<string>()
  for (const w of dict) {
    if (text.includes(w) && !seen.has(w)) {
      seen.add(w)
      hits.push(w)
      if (hits.length >= max) break
    }
  }
  return hits.length ? hits.join('、') : '—'
}

export function inferArchitectureTagLabels(text: string): string[] {
  if (!text?.trim()) return []
  const labels: string[] = []
  for (const t of ARCHITECTURE_TAG_CATALOG) {
    if (t.keywords.some((k) => text.includes(k))) labels.push(t.label)
  }
  return [...new Set(labels)]
}

export type ArchitectureFeatureColumns = {
  form: string
  material: string
  structure: string
  defense: string
  symbol: string
}

export function extractArchitectureFeatures(text: string): ArchitectureFeatureColumns {
  return {
    form: collectHits(text, FORM_WORDS),
    material: collectHits(text, MATERIAL_WORDS),
    structure: collectHits(text, STRUCTURE_WORDS),
    defense: collectHits(text, DEFENSE_WORDS),
    symbol: collectHits(text, SYMBOL_WORDS),
  }
}

/** 自「地理位置信息」抽取展示用地理标签（省 / 代表地点） */
export function geographyHintFromCase(c: IslandCaseRow): string {
  const loc = String(c[LOCATION_KEY] ?? '').trim()
  if (!loc) return '—'
  const short = loc.split(/[，。\n]/)[0]?.trim() ?? loc
  return short.length > 48 ? `${short.slice(0, 48)}…` : short
}

export type ArchitectureTableRow = {
  key: string
  island_case: string
  migration_type: string
  geography: string
  tags: string[]
  features: ArchitectureFeatureColumns
  narrative: string
}

export function buildArchitectureTableRows(cases: IslandCaseRow[]): ArchitectureTableRow[] {
  return cases.map((c) => {
    const name = c[CASE_NAME_KEY]
    const migrationRaw = c[MIGRATION_TYPE_KEY]
    const migration_type =
      typeof migrationRaw === 'string' && migrationRaw.trim()
        ? migrationRaw.trim()
        : '—'
    const narrative = typeof c['建筑'] === 'string' ? c['建筑'] : ''
    const tags = inferArchitectureTagLabels(narrative)
    const features = extractArchitectureFeatures(narrative)
    return {
      key: name,
      island_case: name,
      migration_type,
      geography: geographyHintFromCase(c),
      tags,
      features,
      narrative,
    }
  })
}

/** 文化标签字段在库中多为顿号/逗号分隔 */
export function parseBuildingCulturalTags(s: string | null | undefined): string[] {
  if (s == null || !String(s).trim()) return []
  return String(s)
    .split(/[,，、;；]/)
    .map((x) => x.trim())
    .filter(Boolean)
}

/** 表格单元格或入库字段拆成多条，用于 Tag 展示与句段编辑（与 parseBuildingCulturalTags 一致，含换行） */
export function splitBuildingFieldToSegments(s: string | null | undefined): string[] {
  if (s == null) return []
  const t = String(s).trim()
  if (!t || t === '—') return []
  return t
    .split(/[,，、;；\n]+/)
    .map((x) => x.trim())
    .filter(Boolean)
}

/**
 * 主表展示：优先使用 `building` 表中「无 url」的维度行（识别/手填入库），
 * 某列为空时回退到基于建筑原文的本地规则摘要。
 */
export function mergeBuildingDimensionIntoArchitectureRow(
  base: ArchitectureTableRow,
  dim: BuildingRow | undefined,
): ArchitectureTableRow {
  if (!dim) return base
  const hasAttachmentUrl = dim.url != null && String(dim.url).trim() !== ''
  if (hasAttachmentUrl) return base

  const pickText = (fromDb: string | null | undefined, inferred: string) => {
    const t = fromDb != null ? String(fromDb).trim() : ''
    return t || inferred
  }

  const parsedTags = parseBuildingCulturalTags(dim.cultural_tags)
  const tags = parsedTags.length ? parsedTags : base.tags

  return {
    ...base,
    geography: pickText(dim.geographic_relation, base.geography),
    tags,
    features: {
      form: pickText(dim.form_style, base.features.form),
      material: pickText(dim.materials, base.features.material),
      structure: pickText(dim.structure, base.features.structure),
      defense: pickText(dim.defensive_design, base.features.defense),
      symbol: pickText(dim.cultural_symbols, base.features.symbol),
    },
  }
}
