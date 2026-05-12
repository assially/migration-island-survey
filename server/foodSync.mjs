import { loadIslandCasesPayload } from './islandCasesLoader.mjs'
import { extractFoodHitsForCase } from './foodKeywordLexicon.mjs'

const CASE_NAME = '汉族移民岛典型案例'
const DIET = '饮食'

/**
 * 从个案库饮食文本提取关键词并全量覆盖写入 `food` 表。
 * @param {import('mysql2/promise').Pool} pool
 * @param {string} databaseName
 * @returns {Promise<{ ok: true, rowCount: number } | { ok: false, reason: 'NO_FOOD_TABLE' | 'NO_CASE_PAYLOAD', message?: string }>}
 */
export async function syncFoodFromCases(pool, databaseName) {
  let payload
  try {
    payload = await loadIslandCasesPayload(pool, databaseName)
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e)
    return { ok: false, reason: 'NO_CASE_PAYLOAD', message: msg }
  }

  try {
    await pool.query('DELETE FROM `food`')
  } catch (e) {
    if (e && e.code === 'ER_NO_SUCH_TABLE') {
      return { ok: false, reason: 'NO_FOOD_TABLE' }
    }
    throw e
  }

  /** @type {(string | number)[][]} */
  const rows = []
  for (const c of payload.cases) {
    const name = c[CASE_NAME]
    if (!name) continue
    const diet = c[DIET]
    for (const h of extractFoodHitsForCase(diet)) {
      rows.push([name, h.keyword, h.category, h.hit_count, null, 0])
    }
  }

  if (rows.length > 0) {
    try {
      await pool.query(
        'INSERT INTO `food` (island_case, keyword, category, hit_count, photo_path, is_manual) VALUES ?',
        [rows],
      )
    } catch (e) {
      if (e && e.code === 'ER_BAD_FIELD_ERROR') {
        const legacy = rows.map((r) => r.slice(0, 5))
        await pool.query(
          'INSERT INTO `food` (island_case, keyword, category, hit_count, photo_path) VALUES ?',
          [legacy],
        )
      } else throw e
    }
  }
  return { ok: true, rowCount: rows.length }
}
