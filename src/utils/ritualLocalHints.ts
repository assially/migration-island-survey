import type { IslandCaseRow } from '../types/islandCase'
import { CASE_NAME_KEY } from '../types/islandCase'

/**
 * 无 ritual 表数据时，从原文做极轻量提示（非学术判定，仅辅助浏览）。
 */
export function inferPreservationHint(text: string | null | undefined): string | null {
  const t = String(text ?? '').trim()
  if (!t) return null
  if (/六礼|纳采|问名|古礼|礼制|宗族|祠堂|谱系/.test(t) && !/淡化|消解|罕/.test(t)) return '倾向：礼制要素较显'
  if (/融合|吸收|影响|周边|少数民族|黎族|侗族|彝|藏/.test(t)) return '倾向：与周边礼俗互动明显'
  if (/土葬|拜堂|祭祖|守灵/.test(t)) return '倾向：常见汉式环节'
  return null
}

export function ritualTableRows(
  cases: IslandCaseRow[],
  ritualByCase: Map<string, import('../types/ritual').RitualRow>,
) {
  return cases.map((c) => {
    const name = c[CASE_NAME_KEY]
    const narrative = c['人生仪礼'] ?? ''
    const r = ritualByCase.get(name)
    const preservation =
      r?.preservation_level?.trim() ||
      inferPreservationHint(typeof narrative === 'string' ? narrative : '') ||
      null
    const diffPreview = r?.central_surrounding_diff?.trim() || null
    const categories =
      r?.ceremony_stages?.map((x) => x.category).filter(Boolean) ?? []
    const ceremony_stages = r?.ceremony_stages ?? []
    return {
      key: name,
      island_case: name,
      narrative: typeof narrative === 'string' ? narrative : '',
      preservation_level: preservation,
      central_surrounding_diff: r?.central_surrounding_diff ?? null,
      diff_preview: diffPreview,
      ceremony_categories: categories,
      ceremony_stages,
      has_ritual_row: Boolean(r),
    }
  })
}
