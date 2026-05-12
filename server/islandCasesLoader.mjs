import {
  buildPayloadFromNormalized,
  buildPayloadFromWideRows,
} from './islandCasesPayload.mjs'
import { detectIslandStorageMode } from './storageMode.mjs'

/**
 * @param {import('mysql2/promise').Pool} pool
 * @param {string} databaseName
 */
export async function loadIslandCasesPayload(pool, databaseName) {
  const mode = await detectIslandStorageMode(pool, databaseName)
  if (mode === 'han') {
    const [rows] = await pool.query(
      `SELECT island_case AS case_name,
              immigration_type AS migration_type,
              geographic_location AS location_text,
              historical_context AS history_text,
              dietary_culture AS diet_text,
              architectural_style AS architecture_text,
              language_feature AS language_text,
              costume_culture AS clothing_text,
              life_ritual AS life_ritual_text,
              festival_custom AS festival_text,
              art_culture AS art_text,
              religious_belief AS religion_text,
              livelihood_pattern AS livelihood_text
       FROM han_immigrant_island
       ORDER BY id ASC`,
    )
    return buildPayloadFromWideRows(rows)
  }
  if (mode === 'wide') {
    const [rows] = await pool.query(
      `SELECT case_name, migration_type, location_text,
              history_text, diet_text, architecture_text, language_text, clothing_text,
              life_ritual_text, festival_text, art_text, religion_text, livelihood_text
       FROM migrant_island_case
       ORDER BY sort_order ASC, id ASC`,
    )
    return buildPayloadFromWideRows(rows)
  }
  if (mode === 'normalized') {
    const [cases] = await pool.query(
      `SELECT id, case_name, migration_type_label, location_text
       FROM ana_migrant_island_case
       ORDER BY sort_order ASC, id ASC`,
    )
    if (cases.length === 0) {
      return buildPayloadFromNormalized([], new Map())
    }
    const ids = cases.map((c) => c.id)
    const placeholders = ids.map(() => '?').join(',')
    const [dims] = await pool.query(
      `SELECT case_id, dimension_key, dimension_label, body
       FROM ana_case_dimension_text
       WHERE case_id IN (${placeholders})
       ORDER BY case_id ASC, id ASC`,
      ids,
    )
    const byCase = new Map()
    for (const d of dims) {
      const id = Number(d.case_id)
      if (!byCase.has(id)) byCase.set(id, [])
      byCase.get(id).push(d)
    }
    return buildPayloadFromNormalized(cases, byCase)
  }
  const err = new Error(
    `库「${databaseName}」中未找到个案表：migrant_island_case、ana_migrant_island_case 或 han_immigrant_island。请执行 sql 目录下对应脚本建表并导入数据（如 han_immigrant_island.sql）。`,
  )
  err.code = 'NO_TABLE'
  throw err
}
