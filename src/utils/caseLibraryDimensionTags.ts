import type { ArtRow } from '../types/art'
import type { BuildingRow } from '../types/building'
import type { FoodRow } from '../types/food'
import type { ReligionRow } from '../types/religion'
import type { RitualRow } from '../types/ritual'
import type { IslandCaseRow } from '../types/islandCase'
import { CASE_NAME_KEY } from '../types/islandCase'
import { inferArtHint } from './artTableRows'
import {
  buildArchitectureTableRows,
  mergeBuildingDimensionIntoArchitectureRow,
} from './architectureAnalysis'
import { analyzeLanguageCase } from './languageFeatureAnalysis'
import { religionTableRows } from './religionLocalHints'
import { ritualTableRows } from './ritualLocalHints'

export type CaseLibraryDimensionTags = {
  architecture: string[]
  diet: string[]
  language: string[]
  ritual: string[]
  religion: string[]
  art: string[]
}

function topFoodKeywordsForCase(rows: FoodRow[], islandCase: string, n: number): string[] {
  const byKw = new Map<string, number>()
  for (const r of rows) {
    if (r.island_case !== islandCase) continue
    const k = r.keyword?.trim()
    if (!k) continue
    byKw.set(k, (byKw.get(k) ?? 0) + (r.hit_count ?? 0))
  }
  return [...byKw.entries()]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'zh-Hans-CN'))
    .slice(0, n)
    .map(([k]) => k)
}

/** 与个案库、各文化要素子模块一致的个案维度标签（用于表格摘要） */
export function buildCaseLibraryTagsMap(
  cases: IslandCaseRow[],
  buildingRows: BuildingRow[],
  foodRows: FoodRow[],
  ritualRows: RitualRow[],
  religionRows: ReligionRow[],
  artRows: ArtRow[],
): Map<string, CaseLibraryDimensionTags> {
  const ritualByCase = new Map<string, RitualRow>()
  for (const r of ritualRows) ritualByCase.set(r.island_case, r)
  const religionByCase = new Map<string, ReligionRow>()
  for (const r of religionRows) religionByCase.set(r.island_case, r)
  const artByCase = new Map<string, ArtRow>()
  for (const r of artRows) artByCase.set(r.island_case, r)

  const archBase = buildArchitectureTableRows(cases)
  const mergedArch = new Map(
    archBase.map((row) => {
      const dim = buildingRows.find(
        (r) =>
          r.island_case === row.island_case && !(r.url != null && String(r.url).trim()),
      )
      return [row.island_case, mergeBuildingDimensionIntoArchitectureRow(row, dim)] as const
    }),
  )

  const ritualTable = ritualTableRows(cases, ritualByCase)
  const ritualMap = new Map(ritualTable.map((r) => [r.island_case, r]))

  const religionTable = religionTableRows(cases, religionByCase)
  const religionMap = new Map(religionTable.map((r) => [r.island_case, r]))

  const m = new Map<string, CaseLibraryDimensionTags>()
  for (const c of cases) {
    const name = c[CASE_NAME_KEY]
    if (!name) continue

    const arch = mergedArch.get(name)
    const archTags = arch?.tags ?? []

    const dietTags = topFoodKeywordsForCase(foodRows, name, 2)

    const langAn = analyzeLanguageCase(c)
    const langTags = langAn?.dialect.tags.slice(0, 2).map((t) => t.tag) ?? []

    const rit = ritualMap.get(name)
    const ritualTags = [...new Set(rit?.ceremony_categories ?? [])]

    const rel = religionMap.get(name)
    const religionTags = [...new Set(rel?.ceremony_categories ?? [])]

    const artRow = artByCase.get(name)
    const artNarrative = typeof c['艺术'] === 'string' ? c['艺术'] : ''
    const formNames =
      (artRow?.art_forms?.map((x) => x.name?.trim()).filter(Boolean) as string[]) ?? []
    let artTags: string[] = formNames.slice(0, 2)
    if (!artTags.length) {
      const hint = inferArtHint(artNarrative)
      if (hint) artTags = [hint]
    }

    m.set(name, {
      architecture: archTags,
      diet: dietTags,
      language: langTags,
      ritual: ritualTags,
      religion: religionTags,
      art: artTags,
    })
  }
  return m
}
