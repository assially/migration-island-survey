import {
  extractFoodHitsForCase,
  FOOD_CATEGORY_ORDER,
  countNonOverlapping,
} from './foodKeywordLexicon.mjs'

/**
 * @param {unknown} raw
 * @returns {Record<string, string[]>}
 */
export function normalizeDietKeywordsObject(raw) {
  /** @type {Record<string, string[]>} */
  const out = {}
  for (const cat of FOOD_CATEGORY_ORDER) {
    const arr = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw[cat] : undefined
    out[cat] = Array.isArray(arr)
      ? [...new Set(arr.map((x) => String(x ?? '').trim()).filter(Boolean))]
      : []
  }
  return out
}

/**
 * 按用户给定的分类关键词表全量替换该个案的 `food` 行（先删后插），命中次数按正文计数。
 * @param {import('mysql2/promise').Pool} pool
 * @param {string} island_case
 * @param {string | null | undefined} dietText
 * @param {unknown} keywordsRaw
 * @returns {Promise<{ rowCount: number, keywords: Record<string, string[]> }>}
 */
export async function replaceFoodRowsFromKeywordMap(pool, island_case, dietText, keywordsRaw) {
  const name = String(island_case ?? '').trim()
  const text = String(dietText ?? '')
  const keywordsObj = normalizeDietKeywordsObject(keywordsRaw)

  try {
    await pool.query('DELETE FROM `food` WHERE `island_case` = ?', [name])
  } catch (e) {
    if (e && e.code === 'ER_NO_SUCH_TABLE') throw e
    throw e
  }

  /** @type {(string | number | null)[][]} */
  const rows = []
  for (const cat of FOOD_CATEGORY_ORDER) {
    const list = keywordsObj[cat] ?? []
    const seen = new Set()
    for (const kw of list) {
      if (seen.has(kw)) continue
      seen.add(kw)
      const hc = countNonOverlapping(text, kw)
      if (hc < 1) continue
      rows.push([name, kw, cat, hc, null, 1])
    }
  }

  if (rows.length === 0) {
    return { rowCount: 0, keywords: keywordsObj }
  }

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
  return { rowCount: rows.length, keywords: keywordsObj }
}

/**
 * 删除该个案在 `food` 表中的记录，并按当前饮食文本重新提取写入（与全量 sync 规则一致）。
 * @param {import('mysql2/promise').Pool} pool
 * @param {string} island_case
 * @param {string | null | undefined} dietText
 * @returns {Promise<{ rowCount: number }>}
 */
export async function replaceExtractedFoodForCase(pool, island_case, dietText) {
  const name = String(island_case ?? '').trim()
  const hits = extractFoodHitsForCase(dietText)

  try {
    await pool.query('DELETE FROM `food` WHERE `island_case` = ?', [name])
  } catch (e) {
    if (e && e.code === 'ER_NO_SUCH_TABLE') throw e
    throw e
  }

  if (hits.length === 0) {
    return { rowCount: 0 }
  }

  /** @type {(string | number)[][]} */
  const rows = hits.map((h) => [
    name,
    h.keyword,
    h.category,
    h.hit_count,
    null,
    0,
  ])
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
  return { rowCount: hits.length }
}
