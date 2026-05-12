import * as XLSX from 'xlsx'
import type { IslandCaseRow, DimensionKey } from '../types/islandCase'
import type { TimelinePayload } from '../types/timeline'
import type { LocationsPayload } from '../types/location'
import type { BuildingRow } from '../types/building'
import type { FoodPayload } from '../types/food'
import type { RitualRow } from '../types/ritual'
import type { ReligionRow } from '../types/religion'
import type { ArtRow } from '../types/art'

/** 文化要素子表（与 Excel 工作表一一对应） */
export const CULTURE_SUBMODULES = [
  'culture_building',
  'culture_food',
  'culture_ritual',
  'culture_religion',
  'culture_art',
] as const

export type CaseLibraryCultureSubmodule = (typeof CULTURE_SUBMODULES)[number]

/** `culture` 为兼容旧请求：等价于勾选全部文化子类 */
export type CaseLibraryExportModule = 'time' | 'space' | CaseLibraryCultureSubmodule | 'culture'

export const CULTURE_SUBMODULE_LABELS: Record<CaseLibraryCultureSubmodule, string> = {
  culture_building: '建筑',
  culture_food: '饮食',
  culture_ritual: '人生仪礼',
  culture_religion: '宗教信仰',
  culture_art: '艺术文化',
}

export function splitExportModules(modules: CaseLibraryExportModule[]) {
  const legacyAllCulture = modules.includes('culture')
  const cultureSubs: CaseLibraryCultureSubmodule[] = legacyAllCulture
    ? [...CULTURE_SUBMODULES]
    : CULTURE_SUBMODULES.filter((k) => modules.includes(k))
  return {
    time: modules.includes('time'),
    space: modules.includes('space'),
    cultureSubs,
  }
}

export function mergeExportModuleParts(parts: {
  time: boolean
  space: boolean
  cultureSubs: CaseLibraryCultureSubmodule[]
}): CaseLibraryExportModule[] {
  const out: CaseLibraryExportModule[] = []
  if (parts.time) out.push('time')
  if (parts.space) out.push('space')
  out.push(...parts.cultureSubs)
  return out
}

function cultureSubmoduleSet(modules: Iterable<CaseLibraryExportModule>): Set<CaseLibraryCultureSubmodule> {
  const s = new Set<CaseLibraryCultureSubmodule>()
  for (const m of modules) {
    if (m === 'culture') {
      for (const k of CULTURE_SUBMODULES) s.add(k)
    } else if ((CULTURE_SUBMODULES as readonly string[]).includes(m)) {
      s.add(m as CaseLibraryCultureSubmodule)
    }
  }
  return s
}

export type CaseLibraryExportData = {
  cases: IslandCaseRow[]
  dimensions: DimensionKey[]
  selectedCaseNames: string[]
  modules: CaseLibraryExportModule[]
  timeline?: TimelinePayload | null
  locations?: LocationsPayload | null
  buildingRows?: BuildingRow[] | null
  foodPayload?: FoodPayload | null
  ritualRows?: RitualRow[] | null
  religionRows?: ReligionRow[] | null
  artRows?: ArtRow[] | null
}

function isoStampForFilename(d = new Date()) {
  const pad = (n: number) => `${n}`.padStart(2, '0')
  return `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}-${pad(d.getHours())}${pad(d.getMinutes())}${pad(d.getSeconds())}`
}

function jsonStringifyStable(v: unknown): string {
  try {
    return JSON.stringify(v, null, 0)
  } catch {
    return ''
  }
}

function toNumberOrNull(v: unknown): number | null {
  if (typeof v === 'number') return Number.isFinite(v) ? v : null
  if (typeof v === 'string') {
    const n = Number(v)
    return Number.isFinite(n) ? n : null
  }
  return null
}

export function buildCaseLibraryExportXlsx(data: CaseLibraryExportData): { blob: Blob; filename: string } {
  const selected = new Set(data.selectedCaseNames)
  const modules = new Set(data.modules)
  const cultureSubs = cultureSubmoduleSet(data.modules)
  const wb = XLSX.utils.book_new()

  const dims = data.dimensions.length ? data.dimensions : (['汉族移民岛典型案例'] as DimensionKey[])
  const baseRows = data.cases
    .filter((c) => selected.has(c['汉族移民岛典型案例']))
    .map((c) => {
      const out: Record<string, unknown> = {}
      for (const dim of dims) out[dim] = c[dim] ?? ''
      return out
    })

  // 基础信息
  const baseSheet = XLSX.utils.json_to_sheet(baseRows)
  XLSX.utils.book_append_sheet(wb, baseSheet, '基础信息')

  // 时间维度
  if (modules.has('time')) {
    const cases = data.timeline?.cases ?? []
    const rows = cases
      .filter((c) => selected.has(c.island_case))
      .flatMap((c) =>
        (c.segments ?? []).map((s) => ({
          island_case: c.island_case,
          immigration_type: c.immigration_type ?? '',
          id: s.id,
          sort_order: s.sort_order,
          dynasty_label: s.dynasty_label ?? '',
          start_year: s.start_year,
          end_year: s.end_year,
          open_end: s.open_end,
          geographic_location: s.geographic_location ?? '',
          stage_description: s.stage_description ?? '',
          plot_lat: s.plot_lat,
          plot_lng: s.plot_lng,
          plot_path: s.plot_path ? jsonStringifyStable(s.plot_path) : '',
          plot_labels: s.plot_labels ? jsonStringifyStable(s.plot_labels) : '',
        })),
      )
    const sh = XLSX.utils.json_to_sheet(rows)
    XLSX.utils.book_append_sheet(wb, sh, '时间维度')
  }

  // 空间维度
  if (modules.has('space')) {
    const locs = data.locations?.locations ?? []
    const rows = locs
      .filter((r) => selected.has(r.island_case))
      .map((r) => ({
        ...r,
        center_lng: toNumberOrNull(r.center_lng),
        center_lat: toNumberOrNull(r.center_lat),
        uncertainty_km: toNumberOrNull(r.uncertainty_km),
        bbox_west: toNumberOrNull(r.bbox_west),
        bbox_south: toNumberOrNull(r.bbox_south),
        bbox_east: toNumberOrNull(r.bbox_east),
        bbox_north: toNumberOrNull(r.bbox_north),
      }))
    const sh = XLSX.utils.json_to_sheet(rows)
    XLSX.utils.book_append_sheet(wb, sh, '空间维度')
  }

  if (cultureSubs.has('culture_building')) {
    const building = (data.buildingRows ?? []).filter((r) => selected.has(r.island_case))
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(building), '文化要素-建筑')
  }
  if (cultureSubs.has('culture_food')) {
    const food = (data.foodPayload?.rows ?? []).filter((r) => selected.has(r.island_case))
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(food), '文化要素-饮食')
  }
  if (cultureSubs.has('culture_ritual')) {
    const ritual = (data.ritualRows ?? [])
      .filter((r) => selected.has(r.island_case))
      .map((r) => ({ ...r, ceremony_stages: jsonStringifyStable(r.ceremony_stages ?? []) }))
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(ritual), '文化要素-人生仪礼')
  }
  if (cultureSubs.has('culture_religion')) {
    const religion = (data.religionRows ?? [])
      .filter((r) => selected.has(r.island_case))
      .map((r) => ({ ...r, ceremony_stages: jsonStringifyStable(r.ceremony_stages ?? []) }))
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(religion), '文化要素-宗教信仰')
  }
  if (cultureSubs.has('culture_art')) {
    const art = (data.artRows ?? [])
      .filter((r) => selected.has(r.island_case))
      .map((r) => ({
        ...r,
        ich_items: jsonStringifyStable(r.ich_items ?? []),
        art_forms: jsonStringifyStable(r.art_forms ?? []),
        migration_origin_tags: jsonStringifyStable(r.migration_origin_tags ?? []),
      }))
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(art), '文化要素-艺术文化')
  }

  const buffer = XLSX.write(wb, { type: 'array', bookType: 'xlsx' }) as ArrayBuffer
  const blob = new Blob([buffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  })
  const filename = `移民岛数据导出-${isoStampForFilename()}.xlsx`
  return { blob, filename }
}

