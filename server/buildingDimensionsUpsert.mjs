import { FIELD_TO_ZH, islandCaseDimensionRowId } from './buildingApiRows.mjs'

/**
 * 个案建筑维度：写入 `building` 表（六行窄表，联合主键 island_case + type）。
 * @param {import('mysql2/promise').Pool} pool
 * @param {string} island_case
 * @param {{
 *   geographic_relation?: string | null
 *   cultural_tags?: string | null
 *   form_style?: string | null
 *   materials?: string | null
 *   structure?: string | null
 *   defensive_design?: string | null
 *   cultural_symbols?: string | null
 * }} dims
 * @returns {Promise<{ id: number, mode: 'insert' | 'update' }>}
 */

/**
 * @param {unknown} v
 * @param {boolean} [short]
 */
function normDim(v, short) {
  if (v == null) return null
  const s = String(v).trim()
  if (!s) return null
  return short ? s.slice(0, 512) : s
}

export async function upsertBuildingDimensions(pool, island_case, dims) {
  const [before] = await pool.query(
    `SELECT 1 AS ok FROM \`building\` WHERE \`island_case\` = ? LIMIT 1`,
    [island_case],
  )
  const hadAny = Boolean(before[0])

  for (const [apiKey, zh] of Object.entries(FIELD_TO_ZH)) {
    const short = apiKey === 'cultural_tags'
    const val = normDim(dims[apiKey], short)
    if (val) {
      await pool.query(
        `INSERT INTO \`building\` (\`island_case\`, \`type\`, \`value\`)
         VALUES (?, ?, ?)
         ON DUPLICATE KEY UPDATE \`value\` = VALUES(\`value\`)`,
        [island_case, zh, val],
      )
    } else {
      await pool.query(
        `DELETE FROM \`building\` WHERE \`island_case\` = ? AND \`type\` = ?`,
        [island_case, zh],
      )
    }
  }

  return {
    id: islandCaseDimensionRowId(island_case),
    mode: hadAny ? 'update' : 'insert',
  }
}
