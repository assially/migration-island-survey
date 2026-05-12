import XLSX from 'xlsx'
import { loadIslandCasesPayload } from './islandCasesLoader.mjs'
import { ensureLocationSynced } from './locationSync.mjs'
import { fetchBuildingRowsForApi } from './buildingApiRows.mjs'

function isoStampForFilename(d = new Date()) {
  const pad = (n) => `${n}`.padStart(2, '0')
  return `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}-${pad(d.getHours())}${pad(d.getMinutes())}${pad(d.getSeconds())}`
}

function jsonStringifyStable(v) {
  try {
    return JSON.stringify(v, null, 0)
  } catch {
    return ''
  }
}

function toNumberOrNull(v) {
  if (typeof v === 'number') return Number.isFinite(v) ? v : null
  if (typeof v === 'string') {
    const n = Number(v)
    return Number.isFinite(n) ? n : null
  }
  return null
}

async function safeQueryRows(pool, sql, params = []) {
  try {
    const [rows] = await pool.query(sql, params)
    return rows
  } catch (e) {
    if (e?.code === 'ER_NO_SUCH_TABLE') return []
    throw e
  }
}

async function loadTimelineRows(pool) {
  try {
    return await safeQueryRows(
      pool,
      `SELECT id, island_case, immigration_type, sort_order, start_year, end_year, open_end,
              dynasty_label, geographic_location, stage_description, plot_lat, plot_lng, plot_boundaries_json
       FROM \`time\`
       ORDER BY island_case ASC, sort_order ASC`,
    )
  } catch (e) {
    if (e?.code !== 'ER_BAD_FIELD_ERROR') throw e
    return safeQueryRows(
      pool,
      `SELECT id, island_case, immigration_type, sort_order, start_year, end_year, open_end,
              dynasty_label, geographic_location, stage_description, plot_lat, plot_lng
       FROM \`time\`
       ORDER BY island_case ASC, sort_order ASC`,
    )
  }
}

async function loadLocationRows(pool, mysqlDatabase) {
  await ensureLocationSynced(pool, mysqlDatabase)
  return safeQueryRows(
    pool,
    `SELECT island_case, migration_type, location_text, province, prefecture_city,
            center_lng, center_lat, uncertainty_km,
            bbox_west, bbox_south, bbox_east, bbox_north,
            extent_summary, parse_method,
            admin_shadow_name, admin_shadow_level, boundary_geojson,
            sort_order
     FROM \`location\`
     ORDER BY sort_order ASC, id ASC`,
  )
}

async function loadFoodRows(pool) {
  try {
    return await safeQueryRows(
      pool,
      `SELECT id, island_case, keyword, category, hit_count, photo_path, IFNULL(is_manual, 0) AS is_manual
       FROM \`food\`
       ORDER BY category ASC, island_case ASC, keyword ASC, id ASC`,
    )
  } catch (e) {
    if (e?.code !== 'ER_BAD_FIELD_ERROR') throw e
    const rows = await safeQueryRows(
      pool,
      `SELECT id, island_case, keyword, category, hit_count, photo_path
       FROM \`food\`
       ORDER BY category ASC, island_case ASC, keyword ASC, id ASC`,
    )
    return rows.map((r) => ({ ...r, is_manual: 0 }))
  }
}

async function loadRitualRows(pool) {
  const rows = await safeQueryRows(
    pool,
    `SELECT island_case, preservation_level, central_surrounding_diff, ceremony_stages_json,
            COALESCE(updated_at, created_at) AS updated_at
     FROM \`ritual\`
     ORDER BY island_case ASC`,
  )
  return rows.map((r) => {
    let ceremony_stages = []
    if (typeof r.ceremony_stages_json === 'string') {
      try {
        const p = JSON.parse(r.ceremony_stages_json)
        ceremony_stages = Array.isArray(p) ? p : []
      } catch {
        ceremony_stages = []
      }
    }
    return {
      island_case: r.island_case,
      preservation_level: r.preservation_level ?? null,
      central_surrounding_diff: r.central_surrounding_diff ?? null,
      ceremony_stages,
      updated_at: r.updated_at,
    }
  })
}

async function loadReligionRows(pool) {
  const rows = await safeQueryRows(
    pool,
    `SELECT island_case, preservation_level, central_surrounding_diff, ceremony_stages_json,
            COALESCE(updated_at, created_at) AS updated_at
     FROM \`religion\`
     ORDER BY island_case ASC`,
  )
  return rows.map((r) => {
    let ceremony_stages = []
    if (typeof r.ceremony_stages_json === 'string') {
      try {
        const p = JSON.parse(r.ceremony_stages_json)
        ceremony_stages = Array.isArray(p) ? p : []
      } catch {
        ceremony_stages = []
      }
    }
    return {
      island_case: r.island_case,
      preservation_level: r.preservation_level ?? null,
      central_surrounding_diff: r.central_surrounding_diff ?? null,
      ceremony_stages,
      updated_at: r.updated_at,
    }
  })
}

async function loadArtRows(pool) {
  const rows = await safeQueryRows(
    pool,
    `SELECT island_case, ich_items_json, art_forms_json, migration_origin_tags_json, case_highlights,
            COALESCE(updated_at, created_at) AS updated_at
     FROM \`art\`
     ORDER BY island_case ASC`,
  )
  const parseArray = (v) => {
    if (Array.isArray(v)) return v
    if (typeof v !== 'string') return []
    try {
      const p = JSON.parse(v)
      return Array.isArray(p) ? p : []
    } catch {
      return []
    }
  }
  return rows.map((r) => ({
    island_case: r.island_case,
    ich_items: parseArray(r.ich_items_json),
    art_forms: parseArray(r.art_forms_json),
    migration_origin_tags: parseArray(r.migration_origin_tags_json),
    case_highlights: r.case_highlights ?? null,
    updated_at: r.updated_at,
  }))
}

function appendBaseSheet(wb, rows) {
  const sh = XLSX.utils.json_to_sheet(rows)
  XLSX.utils.book_append_sheet(wb, sh, '基础信息')
}

function appendTimeSheet(wb, rows) {
  const sh = XLSX.utils.json_to_sheet(rows)
  XLSX.utils.book_append_sheet(wb, sh, '时间维度')
}

function appendSpaceSheet(wb, rows) {
  const sh = XLSX.utils.json_to_sheet(rows)
  XLSX.utils.book_append_sheet(wb, sh, '空间维度')
}

const CULTURE_SUBS = [
  'culture_building',
  'culture_food',
  'culture_ritual',
  'culture_religion',
  'culture_art',
]

/** @param {string[]} requested */
function normalizeExportModules(requested, mode) {
  const raw = Array.isArray(requested) ? requested.map((x) => String(x ?? '').trim()).filter(Boolean) : []
  const out = new Set()
  for (const m of raw) {
    if (m === 'time' || m === 'space') out.add(m)
    if (m === 'culture') {
      for (const s of CULTURE_SUBS) out.add(s)
    }
    if (CULTURE_SUBS.includes(m)) out.add(m)
  }
  if (!out.size && mode === 'by-cases') {
    out.add('time')
    out.add('space')
    for (const s of CULTURE_SUBS) out.add(s)
  }
  return out
}

/** 按个案指定模块：不允许空数组默认成全选 */
function normalizeExportModulesStrict(requested) {
  const raw = Array.isArray(requested) ? requested.map((x) => String(x ?? '').trim()).filter(Boolean) : []
  const out = new Set()
  for (const m of raw) {
    if (m === 'time' || m === 'space') out.add(m)
    if (m === 'culture') {
      for (const s of CULTURE_SUBS) out.add(s)
    }
    if (CULTURE_SUBS.includes(m)) out.add(m)
  }
  return out
}

/**
 * 前端「每案维度」：`caseExports: [{ caseName, modules }]`
 * @returns {{ perCase: Map<string, Set<string>>, union: Set<string>, names: string[] } | null }
 */
function parseCaseExports(body, mode) {
  if (mode !== 'by-cases') return null
  const raw = body?.caseExports
  if (!Array.isArray(raw) || raw.length === 0) return null
  const perCase = new Map()
  const names = []
  for (const item of raw) {
    const name = String(item?.caseName ?? item?.name ?? '').trim()
    if (!name) continue
    const modSet = normalizeExportModulesStrict(Array.isArray(item?.modules) ? item.modules : [])
    if (!modSet.size) {
      const err = new Error('每个个案须至少选择一个分析模块')
      err.code = 'BAD_INPUT'
      throw err
    }
    if (perCase.has(name)) {
      const ex = perCase.get(name)
      for (const m of modSet) ex.add(m)
    } else {
      perCase.set(name, new Set(modSet))
      names.push(name)
    }
  }
  if (!names.length) return null
  const union = new Set()
  for (const s of perCase.values()) for (const m of s) union.add(m)
  return { perCase, union, names }
}

export async function buildCaseLibraryExportWorkbook(pool, mysqlDatabase, body) {
  const mode = body?.mode === 'by-modules' ? 'by-modules' : 'by-cases'
  const caseExportSpec = parseCaseExports(body, mode)

  let modules
  let selectedCaseNames
  /** @type {(caseName: string, mod: string) => boolean} */
  let rowWantsModule

  if (caseExportSpec) {
    modules = caseExportSpec.union
    selectedCaseNames = caseExportSpec.names
    rowWantsModule = (caseName, mod) => Boolean(caseExportSpec.perCase.get(caseName)?.has(mod))
  } else {
    const requestedModules = Array.isArray(body?.modules) ? body.modules : []
    modules = normalizeExportModules(requestedModules, mode)
    if (!modules.size) {
      const err = new Error('请至少选择一个导出模块')
      err.code = 'BAD_INPUT'
      throw err
    }
  }

  const payload = await loadIslandCasesPayload(pool, mysqlDatabase)
  const allCases = payload?.cases ?? []
  const allDims = payload?.dimensions ?? []
  const caseNameKey = allDims.includes('汉族移民岛典型案例') ? '汉族移民岛典型案例' : allDims[0]
  const allNames = allCases.map((c) => String(c[caseNameKey] ?? '')).filter(Boolean)

  if (!caseExportSpec) {
    selectedCaseNames =
      mode === 'by-cases' ?
        (Array.isArray(body?.caseNames) ? body.caseNames : []).map((s) => String(s ?? '').trim()).filter(Boolean)
      : allNames
  }

  if (!selectedCaseNames.length) {
    const err = new Error(mode === 'by-cases' ? '请先勾选要导出的个案' : '暂无可导出的个案')
    err.code = 'BAD_INPUT'
    throw err
  }
  const selectedSet = new Set(selectedCaseNames)

  if (!caseExportSpec) {
    rowWantsModule = (caseName, mod) => selectedSet.has(caseName) && modules.has(mod)
  }

  const wb = XLSX.utils.book_new()
  const baseRows = allCases
    .filter((c) => selectedSet.has(String(c[caseNameKey] ?? '')))
    .map((c) => {
      const out = {}
      for (const dim of allDims) out[dim] = c[dim] ?? ''
      return out
    })
  appendBaseSheet(wb, baseRows)

  if (modules.has('time')) {
    const timelineRows = await loadTimelineRows(pool)
    const filtered = timelineRows
      .filter((r) => rowWantsModule(String(r.island_case ?? ''), 'time'))
      .map((r) => ({
        ...r,
        plot_lat: toNumberOrNull(r.plot_lat),
        plot_lng: toNumberOrNull(r.plot_lng),
      }))
    appendTimeSheet(wb, filtered)
  }

  if (modules.has('space')) {
    const locRows = await loadLocationRows(pool, mysqlDatabase)
    const filtered = locRows
      .filter((r) => rowWantsModule(String(r.island_case ?? ''), 'space'))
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
    appendSpaceSheet(wb, filtered)
  }

  if (CULTURE_SUBS.some((s) => modules.has(s))) {
    const [allBuilding, allFood, allRitual, allReligion, allArt] = await Promise.all([
      fetchBuildingRowsForApi(pool),
      loadFoodRows(pool),
      loadRitualRows(pool),
      loadReligionRows(pool),
      loadArtRows(pool),
    ])
    if (modules.has('culture_building')) {
      const rows = allBuilding.filter((r) => rowWantsModule(String(r.island_case ?? ''), 'culture_building'))
      XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(rows), '文化要素-建筑')
    }
    if (modules.has('culture_food')) {
      const rows = allFood.filter((r) => rowWantsModule(String(r.island_case ?? ''), 'culture_food'))
      XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(rows), '文化要素-饮食')
    }
    if (modules.has('culture_ritual')) {
      const rows = allRitual
        .filter((r) => rowWantsModule(String(r.island_case ?? ''), 'culture_ritual'))
        .map((r) => ({ ...r, ceremony_stages: jsonStringifyStable(r.ceremony_stages ?? []) }))
      XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(rows), '文化要素-人生仪礼')
    }
    if (modules.has('culture_religion')) {
      const rows = allReligion
        .filter((r) => rowWantsModule(String(r.island_case ?? ''), 'culture_religion'))
        .map((r) => ({ ...r, ceremony_stages: jsonStringifyStable(r.ceremony_stages ?? []) }))
      XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(rows), '文化要素-宗教信仰')
    }
    if (modules.has('culture_art')) {
      const rows = allArt
        .filter((r) => rowWantsModule(String(r.island_case ?? ''), 'culture_art'))
        .map((r) => ({
          ...r,
          ich_items: jsonStringifyStable(r.ich_items ?? []),
          art_forms: jsonStringifyStable(r.art_forms ?? []),
          migration_origin_tags: jsonStringifyStable(r.migration_origin_tags ?? []),
        }))
      XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(rows), '文化要素-艺术文化')
    }
  }

  const buffer = XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' })
  const filenamePrefix = mode === 'by-cases' ? '移民岛个案批量导出' : '移民岛模块批量导出'
  return {
    mime: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    ext: 'xlsx',
    filename: `${filenamePrefix}-${isoStampForFilename()}.xlsx`,
    buffer,
  }
}
