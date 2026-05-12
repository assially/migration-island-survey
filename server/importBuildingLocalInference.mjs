/**
 * 与前端 `src/utils/architectureAnalysis.ts` 本地规则一致，批量写入 building 维度行。
 * 词表变更时请同步修改该 TS 文件。
 */
import { upsertBuildingDimensions } from './buildingDimensionsUpsert.mjs'

const CASE_NAME = '汉族移民岛典型案例'
const LOCATION = '地理位置信息'
const ARCH = '建筑'

const ARCHITECTURE_TAG_CATALOG = [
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

function collectHits(text, dict, max = 6) {
  if (!text?.trim()) return '—'
  const hits = []
  const seen = new Set()
  for (const w of dict) {
    if (text.includes(w) && !seen.has(w)) {
      seen.add(w)
      hits.push(w)
      if (hits.length >= max) break
    }
  }
  return hits.length ? hits.join('、') : '—'
}

function inferArchitectureTagLabels(text) {
  if (!text?.trim()) return []
  const labels = []
  for (const t of ARCHITECTURE_TAG_CATALOG) {
    if (t.keywords.some((k) => text.includes(k))) labels.push(t.label)
  }
  return [...new Set(labels)]
}

function extractArchitectureFeatures(text) {
  return {
    form: collectHits(text, FORM_WORDS),
    material: collectHits(text, MATERIAL_WORDS),
    structure: collectHits(text, STRUCTURE_WORDS),
    defense: collectHits(text, DEFENSE_WORDS),
    symbol: collectHits(text, SYMBOL_WORDS),
  }
}

function geographyHintFromCase(c) {
  const loc = String(c[LOCATION] ?? '').trim()
  if (!loc) return '—'
  const short = loc.split(/[，。\n]/)[0]?.trim() ?? loc
  return short.length > 48 ? `${short.slice(0, 48)}…` : short
}

function dashToNull(s) {
  const t = String(s ?? '').trim()
  return t && t !== '—' ? t : null
}

/**
 * @param {import('mysql2/promise').Pool} pool
 * @param {{ cases?: object[] }} payload
 * @param {{ overwrite?: boolean }} options
 */
export async function importLocalInferenceToBuilding(pool, payload, options) {
  const overwrite = Boolean(options?.overwrite)
  let imported = 0
  let skipped = 0

  for (const c of payload.cases ?? []) {
    const island_case = String(c[CASE_NAME] ?? '').trim()
    if (!island_case) {
      skipped += 1
      continue
    }
    const archText = typeof c[ARCH] === 'string' ? c[ARCH] : ''
    if (!String(archText).trim()) {
      skipped += 1
      continue
    }

    const [existingRows] = await pool.query(
      `SELECT 1 AS ok FROM \`building\` WHERE \`island_case\` = ? LIMIT 1`,
      [island_case],
    )
    if (existingRows[0] && !overwrite) {
      skipped += 1
      continue
    }

    const tags = inferArchitectureTagLabels(archText)
    const features = extractArchitectureFeatures(archText)
    const geography = geographyHintFromCase(c)

    const dims = {
      geographic_relation: dashToNull(geography),
      cultural_tags: tags.length ? tags.join('、') : null,
      form_style: dashToNull(features.form),
      materials: dashToNull(features.material),
      structure: dashToNull(features.structure),
      defensive_design: dashToNull(features.defense),
      cultural_symbols: dashToNull(features.symbol),
    }

    await upsertBuildingDimensions(pool, island_case, dims)
    imported += 1
  }

  return { imported, skipped }
}
