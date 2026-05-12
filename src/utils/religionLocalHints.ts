import type { IslandCaseRow } from '../types/islandCase'

import { CASE_NAME_KEY } from '../types/islandCase'



/**

 * 无 religion 表数据时，从原文做极轻量提示（非学术判定，仅辅助浏览）。

 */

export function inferReligionPreservationHint(text: string | null | undefined): string | null {

  const t = String(text ?? '').trim()

  if (!t) return null

  if (/祖先|祠堂|牌位|谱系|宗族/.test(t) && !/淡化|消解|罕/.test(t)) return '倾向：宗族祭祀要素较显'

  if (/融合|周边|少数民族|本土化|吸纳/.test(t)) return '倾向：与中原/周边信仰互动明显'

  if (/道教|佛教|道场|庙会|醮|祭祀/.test(t)) return '倾向：常见仪式性表述'

  return null

}



export function religionTableRows(

  cases: IslandCaseRow[],

  religionByCase: Map<string, import('../types/religion').ReligionRow>,

) {

  return cases.map((c) => {

    const name = c[CASE_NAME_KEY]

    const narrative = c['宗教信仰'] ?? ''

    const r = religionByCase.get(name)

    const preservation =

      r?.preservation_level?.trim() ||

      inferReligionPreservationHint(typeof narrative === 'string' ? narrative : '') ||

      null

    const diffPreview = r?.central_surrounding_diff?.trim() || null

    const categories =

      r?.ceremony_stages?.map((x) => x.category).filter(Boolean) ?? []

    return {

      key: name,

      island_case: name,

      narrative: typeof narrative === 'string' ? narrative : '',

      preservation_level: preservation,

      central_surrounding_diff: r?.central_surrounding_diff ?? null,

      diff_preview: diffPreview,

      ceremony_categories: categories,

      has_religion_row: Boolean(r),

    }

  })

}

