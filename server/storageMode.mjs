/**
 * 个案数据可来自：
 * - 宽表 migrant_island_case
 * - 规范化 ana_migrant_island_case + ana_case_dimension_text
 * - 导出宽表 han_immigrant_island（sql/han_immigrant_island.sql，列名不同）
 * 环境变量 ISLAND_CASES_STORAGE=wide|normalized|han 可强制指定。
 */

export async function detectIslandStorageMode(pool, databaseName) {
  const explicit = process.env.ISLAND_CASES_STORAGE
  const [meta] = await pool.query(
    `SELECT TABLE_NAME AS name
     FROM INFORMATION_SCHEMA.TABLES
     WHERE TABLE_SCHEMA = ? AND TABLE_NAME IN (?, ?, ?)`,
    [
      databaseName,
      'migrant_island_case',
      'ana_migrant_island_case',
      'han_immigrant_island',
    ],
  )
  const present = new Set(meta.map((r) => r.name))

  if (explicit === 'wide' || explicit === 'normalized' || explicit === 'han') {
    if (explicit === 'wide' && present.has('migrant_island_case')) return 'wide'
    if (explicit === 'normalized' && present.has('ana_migrant_island_case'))
      return 'normalized'
    if (explicit === 'han' && present.has('han_immigrant_island')) return 'han'
    console.warn(
      `[island-cases-api] ISLAND_CASES_STORAGE=${explicit} 但对应表不存在，改用自动检测`,
    )
  }

  const hasWide = present.has('migrant_island_case')
  const hasNorm = present.has('ana_migrant_island_case')
  const hasHan = present.has('han_immigrant_island')
  if (!hasWide && !hasNorm && !hasHan) return null
  if (!hasWide) {
    if (hasNorm) return 'normalized'
    return 'han'
  }
  if (!hasNorm) return 'wide'

  const [[wc]] = await pool.query('SELECT COUNT(*) AS n FROM `migrant_island_case`')
  const [[nc]] = await pool.query('SELECT COUNT(*) AS n FROM `ana_migrant_island_case`')
  const nw = Number(wc.n)
  const nn = Number(nc.n)

  if (nw === 0 && nn > 0) return 'normalized'
  if (nn === 0 && nw > 0) return 'wide'
  if (nw > 0 && nn > 0) {
    console.warn(
      '[island-cases-api] 宽表与规范化表均有数据，默认使用 wide（migrant_island_case）。若要以 Excel 导入的规范化表为准，请设置环境变量 ISLAND_CASES_STORAGE=normalized。',
    )
    return 'wide'
  }
  return 'wide'
}
