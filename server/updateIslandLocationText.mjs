import { detectIslandStorageMode } from './storageMode.mjs'

/**
 * 更新「地理位置信息」正文（主表 location 字段，非 location 表省份缓存）。
 * @param {import('mysql2/promise').Pool} pool
 * @param {string} databaseName
 * @param {string} island_case
 * @param {string} location_text
 */
export async function updateIslandLocationText(pool, databaseName, island_case, location_text) {
  const name = String(island_case ?? '').trim()
  if (!name) {
    const e = new Error('缺少 island_case')
    e.code = 'BAD_INPUT'
    throw e
  }
  const text = typeof location_text === 'string' ? location_text : ''
  const mode = await detectIslandStorageMode(pool, databaseName)
  if (!mode) {
    const e = new Error('未找到个案源表')
    e.code = 'NOT_FOUND'
    throw e
  }

  if (mode === 'han') {
    const [r] = await pool.query(
      'UPDATE `han_immigrant_island` SET `geographic_location` = ? WHERE `island_case` = ?',
      [text, name],
    )
    if (!r.affectedRows) {
      const e = new Error('未找到该个案')
      e.code = 'NOT_FOUND'
      throw e
    }
    return
  }

  if (mode === 'wide') {
    const [r] = await pool.query(
      'UPDATE `migrant_island_case` SET `location_text` = ? WHERE `case_name` = ?',
      [text, name],
    )
    if (!r.affectedRows) {
      const e = new Error('未找到该个案')
      e.code = 'NOT_FOUND'
      throw e
    }
    return
  }

  const [r] = await pool.query(
    'UPDATE `ana_migrant_island_case` SET `location_text` = ? WHERE `case_name` = ?',
    [text, name],
  )
  if (!r.affectedRows) {
    const e = new Error('未找到该个案')
    e.code = 'NOT_FOUND'
    throw e
  }
}
