import { detectIslandStorageMode } from './storageMode.mjs'

/**
 * 更新「语言」维度正文。
 * @param {import('mysql2/promise').Pool} pool
 * @param {string} databaseName
 * @param {string} island_case
 * @param {string} language_text
 */
export async function updateIslandLanguageText(pool, databaseName, island_case, language_text) {
  const name = String(island_case ?? '').trim()
  if (!name) {
    const e = new Error('缺少 island_case')
    e.code = 'BAD_INPUT'
    throw e
  }
  const text = typeof language_text === 'string' ? language_text : ''
  const mode = await detectIslandStorageMode(pool, databaseName)
  if (!mode) {
    const e = new Error('未找到个案源表')
    e.code = 'NOT_FOUND'
    throw e
  }

  if (mode === 'han') {
    const [r] = await pool.query(
      'UPDATE `han_immigrant_island` SET `language_feature` = ? WHERE `island_case` = ?',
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
      'UPDATE `migrant_island_case` SET `language_text` = ? WHERE `case_name` = ?',
      [text, name],
    )
    if (!r.affectedRows) {
      const e = new Error('未找到该个案')
      e.code = 'NOT_FOUND'
      throw e
    }
    return
  }

  const [[row]] = await pool.query(
    'SELECT `id` FROM `ana_migrant_island_case` WHERE `case_name` = ? LIMIT 1',
    [name],
  )
  if (!row) {
    const e = new Error('未找到该个案')
    e.code = 'NOT_FOUND'
    throw e
  }
  const caseId = row.id
  const [existing] = await pool.query(
    `SELECT \`id\` FROM \`ana_case_dimension_text\`
     WHERE \`case_id\` = ? AND (
       UPPER(REPLACE(TRIM(\`dimension_key\`), ' ', '_')) = 'LANGUAGE'
       OR \`dimension_key\` IN ('语言', 'LANGUAGE')
       OR \`dimension_label\` = '语言'
     )
     LIMIT 1`,
    [caseId],
  )
  if (existing.length) {
    await pool.query('UPDATE `ana_case_dimension_text` SET `body` = ? WHERE `id` = ?', [
      text,
      existing[0].id,
    ])
    return
  }
  await pool.query(
    `INSERT INTO \`ana_case_dimension_text\` (case_id, dimension_key, dimension_label, body)
     VALUES (?, 'LANGUAGE', '语言', ?)`,
    [caseId, text],
  )
}
