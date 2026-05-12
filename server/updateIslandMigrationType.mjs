import { detectIslandStorageMode } from './storageMode.mjs'

/**
 * 更新「移民类型」标签（主表字段）。
 * @param {import('mysql2/promise').Pool} pool
 * @param {string} databaseName
 * @param {string} island_case
 * @param {string} migration_type
 */
export async function updateIslandMigrationType(pool, databaseName, island_case, migration_type) {
  const name = String(island_case ?? '').trim()
  if (!name) {
    const e = new Error('缺少 island_case')
    e.code = 'BAD_INPUT'
    throw e
  }
  const text = typeof migration_type === 'string' ? migration_type : ''
  const mode = await detectIslandStorageMode(pool, databaseName)
  if (!mode) {
    const e = new Error('未找到个案源表')
    e.code = 'NOT_FOUND'
    throw e
  }

  if (mode === 'han') {
    const [r] = await pool.query(
      'UPDATE `han_immigrant_island` SET `immigration_type` = ? WHERE `island_case` = ?',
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
      'UPDATE `migrant_island_case` SET `migration_type` = ? WHERE `case_name` = ?',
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
    'UPDATE `ana_migrant_island_case` SET `migration_type_label` = ? WHERE `case_name` = ?',
    [text, name],
  )
  if (!r.affectedRows) {
    const e = new Error('未找到该个案')
    e.code = 'NOT_FOUND'
    throw e
  }
}
