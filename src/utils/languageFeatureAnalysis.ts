/**
 * 基于个案「语言」维度文本的轻量分析（规则命中 + 字二元组相似度），
 * 不依赖分词库，便于浏览器端运行。
 */

import type { IslandCaseRow } from '../types/islandCase'
import { CASE_NAME_KEY, MIGRATION_TYPE_KEY } from '../types/islandCase'

const LANG_DIM = '语言' as const

/** 方言 / 系属 规则（按顺序优先展示高分） */
const DIALECT_RULES: { tag: string; weight: number; test: (s: string) => boolean }[] = [
  {
    tag: '西南官话',
    weight: 3,
    test: (s) =>
      /西南官话/.test(s) ||
      (/官话/.test(s) && /西南|云贵|川|滇|黔|桂柳|娄邵|湖广/.test(s)),
  },
  {
    tag: '桂柳片',
    weight: 2,
    test: (s) => /桂柳|桂柳片/.test(s),
  },
  {
    tag: '闽语 / 闽南',
    weight: 3,
    test: (s) =>
      /闽语|闽南|闽南方言|泉漳|福州话|闽东/.test(s) || (/闽/.test(s) && /语|方言/.test(s)),
  },
  {
    tag: '客家话',
    weight: 3,
    test: (s) => /客家话|客家方言/.test(s),
  },
  {
    tag: '湘语 / 老湘',
    weight: 2,
    test: (s) => /湘语|老湘|宝庆话|娄邵/.test(s),
  },
  {
    tag: '江淮 / 下江官话',
    weight: 2,
    test: (s) =>
      /江淮|下江|南京|应天府|凤阳|洪武正音|明代官话/.test(s) &&
      !/西南官话/.test(s),
  },
  {
    tag: '北方官话基底',
    weight: 2,
    test: (s) =>
      (/北方语言|北方话|北方方言|北方官话|官话方言岛|明代官话/.test(s) &&
        !/西南官话/.test(s)) ||
      /洪武正音/.test(s),
  },
  {
    tag: '官话方言岛',
    weight: 2,
    test: (s) => /方言岛|语言岛|官话岛/.test(s),
  },
  {
    tag: '混合 / 接触型',
    weight: 2,
    test: (s) =>
      /混合语|汉黎|融合|接触|杂糅|借词|包围/.test(s) ||
      (/黎语|侗语|壮语|瑶语|彝语|藏语|缅甸语/.test(s) && /汉语|方言|话/.test(s)),
  },
  {
    tag: '古汉语遗存',
    weight: 1,
    test: (s) => /古汉语|古音|古词|遗存|保留.*古/.test(s),
  },
]

/** 语言接触与周边互动 */
const CONTACT_SIGNALS: { key: string; label: string; test: (s: string) => boolean }[] = [
  {
    key: 'borrow',
    label: '借词 / 外来成分',
    test: (s) => /借词|外来词|外来成分|缅语|缅甸语|异域/.test(s),
  },
  {
    key: 'surround',
    label: '与周边少数民族语言接触',
    test: (s) =>
      /侗语|苗语|壮语|瑶语|彝语|藏语|蒙古语|黎语|水语|布衣|少数民族/.test(s) &&
      /接触|影响|包围|融合|杂处|毗邻|借/.test(s),
  },
  {
    key: 'dominant',
    label: '汉语方言与普通话并存',
    test: (s) => /普通话|通用|双语|兼通/.test(s),
  },
  {
    key: 'phonetic',
    label: '语音特征（声调、卷舌、入声等）',
    test: (s) =>
      /声调|卷舌|入声|音调|声母|韵母|读音|语音|发音/.test(s),
  },
  {
    key: 'lexicon',
    label: '词汇 / 语法特点',
    test: (s) => /词汇|语法|句式|言旨话|歇后语|古语/.test(s),
  },
]

/** 领域词：用于「关键词」统计（出现即计一次） */
const DOMAIN_TERMS: string[] = [
  '西南官话',
  '北方方言',
  '北方语言',
  '官话',
  '方言岛',
  '闽语',
  '闽南',
  '客家话',
  '湘语',
  '江淮官话',
  '桂柳片',
  '古汉语',
  '古音',
  '声调',
  '卷舌',
  '入声',
  '借词',
  '融合',
  '方言',
  '普通话',
  '洪武正音',
  '明代官话',
  '语言接触',
  '少数民族',
  '侗语',
  '黎语',
  '壮语',
  '瑶语',
  '彝语',
  '闽南方言',
  '混合语',
  '哥隆话',
  '屯堡话',
  '六甲话',
  '军家话',
  '宝庆话',
  '崇武话',
  '隆里',
]

const PUNCT_RE = /[\s\u3000\uff0c\uff0e\u3001\u3002\uff1b\uff1a\uff1f\uff01\u201c\u201d\u2018\u2019\uff08\uff09\[\]（）·、。，！？；：《》「」\d\w,.;:!?'"()[\]{}<>/\\|`-]/g

function normalizeForGrams(s: string): string {
  return s.replace(PUNCT_RE, '')
}

/** 字二元组集合（用于相似度） */
export function textToBigrams(text: string): Set<string> {
  const n = normalizeForGrams(text)
  const set = new Set<string>()
  if (n.length < 2) return set
  for (let i = 0; i < n.length - 1; i++) {
    set.add(n.slice(i, i + 2))
  }
  return set
}

export function jaccardSimilarity(a: Set<string>, b: Set<string>): number {
  if (a.size === 0 && b.size === 0) return 1
  let inter = 0
  const smaller = a.size <= b.size ? a : b
  const larger = a.size <= b.size ? b : a
  for (const x of smaller) {
    if (larger.has(x)) inter++
  }
  const union = a.size + b.size - inter
  return union === 0 ? 0 : inter / union
}

export type DialectInference = {
  tags: { tag: string; score: number }[]
  summary: string
}

export function inferDialectTags(text: string): DialectInference {
  const scored = new Map<string, number>()
  for (const r of DIALECT_RULES) {
    if (r.test(text)) {
      scored.set(r.tag, (scored.get(r.tag) ?? 0) + r.weight)
    }
  }
  const tags = [...scored.entries()]
    .map(([tag, score]) => ({ tag, score }))
    .sort((a, b) => b.score - a.score)
  const summary =
    tags.length > 0
      ? tags
          .slice(0, 4)
          .map((t) => t.tag)
          .join('、')
      : '未命中系属规则，请结合原文判断'
  return { tags, summary }
}

export type ContactAnalysis = {
  signals: { key: string; label: string; hit: boolean }[]
  signalCount: number
}

export function analyzeContact(text: string): ContactAnalysis {
  const signals = CONTACT_SIGNALS.map((s) => ({
    key: s.key,
    label: s.label,
    hit: s.test(text),
  }))
  return {
    signals,
    signalCount: signals.filter((x) => x.hit).length,
  }
}

export type TermHit = { term: string; count: number }

/** 统计领域词在文本中的出现次数（非重叠最长匹配简化：逐词扫描） */
export function extractDomainTermHits(text: string): TermHit[] {
  const counts = new Map<string, number>()
  const sorted = [...DOMAIN_TERMS].sort((a, b) => b.length - a.length)
  let masked = text
  for (const term of sorted) {
    if (!term || !text.includes(term)) continue
    let n = 0
    let idx = 0
    while (idx < masked.length) {
      const j = masked.indexOf(term, idx)
      if (j < 0) break
      n++
      idx = j + term.length
    }
    if (n > 0) counts.set(term, n)
  }
  return [...counts.entries()]
    .map(([term, count]) => ({ term, count }))
    .sort((a, b) => b.count - a.count || a.term.localeCompare(b.term, 'zh-Hans-CN'))
}

export type LanguageCaseAnalysis = {
  caseName: string
  migrationType: string
  text: string
  textLen: number
  dialect: DialectInference
  contact: ContactAnalysis
  termHits: TermHit[]
}

export function analyzeLanguageCase(row: IslandCaseRow): LanguageCaseAnalysis | null {
  const name = row[CASE_NAME_KEY]?.trim()
  if (!name) return null
  const text = (row[LANG_DIM] ?? '').trim()
  return {
    caseName: name,
    migrationType: (row[MIGRATION_TYPE_KEY] ?? '—').trim() || '—',
    text,
    textLen: text.length,
    dialect: inferDialectTags(text),
    contact: analyzeContact(text),
    termHits: extractDomainTermHits(text),
  }
}

export function analyzeAllLanguageCases(rows: IslandCaseRow[]): LanguageCaseAnalysis[] {
  const out: LanguageCaseAnalysis[] = []
  for (const r of rows) {
    const a = analyzeLanguageCase(r)
    if (a) out.push(a)
  }
  return out
}

/** 全局词频（跨个案 term 出现次数之和） */
export function aggregateTermFrequency(analyses: LanguageCaseAnalysis[]): TermHit[] {
  const m = new Map<string, number>()
  for (const a of analyses) {
    for (const { term, count } of a.termHits) {
      m.set(term, (m.get(term) ?? 0) + count)
    }
  }
  return [...m.entries()]
    .map(([term, count]) => ({ term, count }))
    .sort((a, b) => b.count - a.count || a.term.localeCompare(b.term, 'zh-Hans-CN'))
}

export function buildSimilarityMatrix(analyses: LanguageCaseAnalysis[]): {
  names: string[]
  matrix: number[][]
} {
  const names = analyses.map((a) => a.caseName)
  const grams = analyses.map((a) => textToBigrams(a.text))
  const n = names.length
  const matrix: number[][] = Array.from({ length: n }, () =>
    Array.from({ length: n }, () => 0),
  )
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < n; j++) {
      matrix[i][j] =
        i === j ? 1 : jaccardSimilarity(grams[i], grams[j])
    }
  }
  return { names, matrix }
}

export function dialectTagCounts(
  analyses: LanguageCaseAnalysis[],
): { tag: string; count: number }[] {
  const m = new Map<string, number>()
  for (const a of analyses) {
    for (const { tag } of a.dialect.tags) {
      m.set(tag, (m.get(tag) ?? 0) + 1)
    }
  }
  return [...m.entries()]
    .map(([tag, count]) => ({ tag, count }))
    .sort((a, b) => b.count - a.count || a.tag.localeCompare(b.tag, 'zh-Hans-CN'))
}
