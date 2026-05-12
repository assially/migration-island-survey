import * as XLSX from 'xlsx'

import type { IslandCaseRow } from '../types/islandCase'
import { CASE_NAME_KEY } from '../types/islandCase'
import type { ArtRow } from '../types/art'
import type { LocationRow } from '../types/location'
import type { ReligionRow } from '../types/religion'
import { artAnalysesToCsvRows, buildArtCaseAnalyses } from './artCultureAnalysis'
import { buildReligionCaseAnalyses, religionAnalysesToCsvRows } from './religionFaithAnalysis'
import { splitExportModules, type CaseLibraryCultureSubmodule, type CaseLibraryExportModule } from './caseLibraryExport'

const RELIGION_ANALYSIS_SHEET = '宗教信仰-分析归纳'
const ART_ANALYSIS_SHEET = '艺术文化-分析归纳'

function wantsCultureSubmodule(
  modules: CaseLibraryExportModule[] | undefined,
  sub: CaseLibraryCultureSubmodule,
): boolean {
  if (!modules?.length) return false
  const { cultureSubs } = splitExportModules(modules)
  return cultureSubs.includes(sub)
}

function locByCaseMap(rows: LocationRow[]) {
  const m = new Map<string, LocationRow>()
  for (const r of rows) {
    const k = String(r.island_case ?? '').trim()
    if (k) m.set(k, r)
  }
  return m
}

function religionByCaseMap(rows: ReligionRow[]) {
  const m = new Map<string, ReligionRow>()
  for (const r of rows) {
    const k = String(r.island_case ?? '').trim()
    if (k) m.set(k, r)
  }
  return m
}

function artByCaseMap(rows: ArtRow[]) {
  const m = new Map<string, ArtRow>()
  for (const r of rows) {
    const k = String(r.island_case ?? '').trim()
    if (k) m.set(k, r)
  }
  return m
}

export type ReportExportModuleSpec =
  | { kind: 'per-case'; caseExports: { caseName: string; modules: CaseLibraryExportModule[] }[] }
  | { kind: 'batch'; caseNames: string[]; modules: CaseLibraryExportModule[] }

function caseWantsReligionAnalysis(spec: ReportExportModuleSpec, caseName: string): boolean {
  if (spec.kind === 'batch') {
    return spec.caseNames.includes(caseName) && wantsCultureSubmodule(spec.modules, 'culture_religion')
  }
  const row = spec.caseExports.find((r) => r.caseName === caseName)
  return Boolean(row && wantsCultureSubmodule(row.modules, 'culture_religion'))
}

function caseWantsArtAnalysis(spec: ReportExportModuleSpec, caseName: string): boolean {
  if (spec.kind === 'batch') {
    return spec.caseNames.includes(caseName) && wantsCultureSubmodule(spec.modules, 'culture_art')
  }
  const row = spec.caseExports.find((r) => r.caseName === caseName)
  return Boolean(row && wantsCultureSubmodule(row.modules, 'culture_art'))
}

function selectedCaseNames(spec: ReportExportModuleSpec): Set<string> {
  if (spec.kind === 'batch') return new Set(spec.caseNames)
  return new Set(spec.caseExports.map((r) => r.caseName))
}

function appendAoaSheetIfMissing(wb: XLSX.WorkBook, sheetName: string, aoa: string[][]) {
  if (wb.SheetNames.includes(sheetName)) return
  const ws = XLSX.utils.aoa_to_sheet(aoa)
  XLSX.utils.book_append_sheet(wb, ws, sheetName)
}

/**
 * 在服务端个案库 XLSX 上追加与各分析页「导出 CSV/Excel」列一致的工作表（当前支持宗教信仰、艺术文化）。
 * 历史脉络/空间地理/建筑对比等「打印/导出 PDF」为版面截图，无法在此批量生成。
 */
export async function enrichReportExportXlsxBlob(
  blob: Blob,
  params: {
    allCases: IslandCaseRow[]
    locations: LocationRow[]
    religionRows: ReligionRow[]
    artRows: ArtRow[]
    moduleSpec: ReportExportModuleSpec
  },
): Promise<Blob> {
  const buf = await blob.arrayBuffer()
  let wb: XLSX.WorkBook
  try {
    wb = XLSX.read(buf, { type: 'array' })
  } catch {
    return blob
  }

  const { allCases, locations, religionRows, artRows, moduleSpec } = params
  const selected = selectedCaseNames(moduleSpec)
  const casesInExport = allCases.filter((c) => selected.has(String(c[CASE_NAME_KEY] ?? '')))

  const locMap = locByCaseMap(locations)
  const relMap = religionByCaseMap(religionRows)
  const artMap = artByCaseMap(artRows)

  const religionCases = casesInExport.filter((c) =>
    caseWantsReligionAnalysis(moduleSpec, String(c[CASE_NAME_KEY] ?? '')),
  )
  if (religionCases.length) {
    const analyses = buildReligionCaseAnalyses(religionCases, relMap, locMap)
    const rows = religionAnalysesToCsvRows(analyses)
    appendAoaSheetIfMissing(wb, RELIGION_ANALYSIS_SHEET, rows)
  }

  const artCases = casesInExport.filter((c) => caseWantsArtAnalysis(moduleSpec, String(c[CASE_NAME_KEY] ?? '')))
  if (artCases.length) {
    const analyses = buildArtCaseAnalyses(artCases, artMap, locMap)
    const rows = artAnalysesToCsvRows(analyses)
    appendAoaSheetIfMissing(wb, ART_ANALYSIS_SHEET, rows)
  }

  const out = XLSX.write(wb, { type: 'array', bookType: 'xlsx' }) as ArrayBuffer
  return new Blob([out], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  })
}
