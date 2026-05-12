/**
 * 检查本地 MySQL 中移民岛相关表及 API 将使用的存储模式。
 * 用法（PowerShell）：
 *   $env:MYSQL_PASSWORD='你的密码'; node scripts/probe_db.mjs
 *   $env:MYSQL_DATABASE='immigrant_analyze'; node scripts/probe_db.mjs
 */
import mysql from 'mysql2/promise'
import { detectIslandStorageMode } from '../server/storageMode.mjs'

const pool = mysql.createPool({
  host: process.env.MYSQL_HOST || '127.0.0.1',
  port: Number(process.env.MYSQL_PORT || 3306),
  user: process.env.MYSQL_USER || 'root',
  password: process.env.MYSQL_PASSWORD ?? '',
  database: process.env.MYSQL_DATABASE || 'immigrant_analyze',
})

const db = process.env.MYSQL_DATABASE || 'immigrant_analyze'

try {
  const [tables] = await pool.query('SHOW TABLES')
  const names = tables.map((r) => Object.values(r)[0])
  console.log('Database:', db)
  console.log('Tables:', names.length ? names.join(', ') : '(none)')

  for (const t of ['migrant_island_case', 'ana_migrant_island_case', 'ana_case_dimension_text']) {
    if (!names.includes(t)) continue
    const [c] = await pool.query(`SELECT COUNT(*) AS n FROM \`${t}\``)
    console.log(`  ${t}: ${c[0].n} rows`)
  }

  const mode = await detectIslandStorageMode(pool, db)
  console.log('')
  console.log('API loadIslandCasesPayload() will use:', mode ?? '(no island case tables)')
} catch (e) {
  console.error('Connection failed:', e.code || '', e.message)
  if (e.code === 'ER_ACCESS_DENIED_ERROR') {
    console.error(
      '提示: 为本机 MySQL 设置密码后执行，例如 PowerShell：',
      "$env:MYSQL_PASSWORD='你的密码'; node scripts/probe_db.mjs",
    )
  }
  process.exit(1)
} finally {
  await pool.end()
}
