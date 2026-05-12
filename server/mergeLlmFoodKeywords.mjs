import { FOOD_CATEGORY_ORDER, countNonOverlapping } from './foodKeywordLexicon.mjs'

/**
 * 在词库已写入 `food` 之后，将 DeepSeek 抽取且正文中可计数的词补录为人工行（is_manual=1），
 * 跳过已存在的 (keyword, category)。
 *
 * @param {import('mysql2/promise').Pool} pool
 * @param {string} island_case
 * @param {string} refinedText
 * @param {Record<string, string[]>} keywordsObj
 * @returns {Promise<{ added: number }>}
 */
export async function mergeLlmFoodKeywords(pool, island_case, refinedText, keywordsObj) {
  const name = String(island_case ?? '').trim()
  if (!name) {
    const e = new Error('缺少 island_case')
    e.code = 'BAD_INPUT'
    throw e
  }

  const text = String(refinedText ?? '')
  const [existing] = await pool.query(
    'SELECT `keyword`, `category` FROM `food` WHERE `island_case` = ?',
    [name],
  )
  const keySet = new Set(
    existing.map((r) => `${String(r.keyword).trim()}\t${String(r.category).trim()}`),
  )

  let added = 0
  for (const cat of FOOD_CATEGORY_ORDER) {
    const list = keywordsObj?.[cat]
    if (!Array.isArray(list)) continue
    for (const raw of list) {
      const kw = String(raw ?? '').trim()
      if (!kw) continue
      const k = `${kw}\t${cat}`
      if (keySet.has(k)) continue
      const hc = countNonOverlapping(text, kw)
      if (hc < 1) continue
      try {
        await pool.query(
          `INSERT INTO \`food\` (island_case, keyword, category, hit_count, photo_path, is_manual)
           VALUES (?, ?, ?, ?, NULL, 1)`,
          [name, kw, cat, hc],
        )
      } catch (e) {
        if (e && e.code === 'ER_BAD_FIELD_ERROR') {
          await pool.query(
            `INSERT INTO \`food\` (island_case, keyword, category, hit_count, photo_path)
             VALUES (?, ?, ?, ?, NULL)`,
            [name, kw, cat, hc],
          )
        } else throw e
      }
      keySet.add(k)
      added++
    }
  }
  return { added }
}
