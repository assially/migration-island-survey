import type { IslandCaseRow } from '../types/islandCase'
import { CASE_NAME_KEY } from '../types/islandCase'
import type { ArtRow } from '../types/art'

/** 无 art 表数据时从原文做极轻量提示（非学术判定） */
export function inferArtHint(text: string | null | undefined): string | null {
  const t = String(text ?? '').trim()
  if (!t) return null
  if (/国家级|非物质文化遗产|非遗/.test(t)) return '原文含非遗表述'
  if (/地戏|花灯|傩|戏曲|民歌|洞经|汉戏|南音/.test(t)) return '原文含表演艺术类表述'
  if (/织|雕|陶|编|绣|刻/.test(t)) return '原文含工艺技艺类表述'
  return null
}

export function artTableRows(cases: IslandCaseRow[], artByCase: Map<string, ArtRow>) {
  return cases.map((c) => {
    const name = c[CASE_NAME_KEY]
    const narrative = c['艺术'] ?? ''
    const a = artByCase.get(name)
    const ichNames = a?.ich_items?.map((x) => x.name).filter(Boolean) ?? []
    const formNames = a?.art_forms?.map((x) => x.name).filter(Boolean) ?? []
    const highlightPreview = a?.case_highlights?.trim() || null
    const hint =
      highlightPreview ||
      (ichNames.length ? ichNames.slice(0, 2).join('、') : null) ||
      inferArtHint(typeof narrative === 'string' ? narrative : '') ||
      null
    return {
      key: name,
      island_case: name,
      narrative: typeof narrative === 'string' ? narrative : '',
      ich_preview: ichNames.length ? ichNames.join('、') : null,
      form_preview: formNames.length ? formNames.join('、') : null,
      highlights_preview: highlightPreview,
      display_hint: hint,
      has_art_row: Boolean(a),
    }
  })
}
