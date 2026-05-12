import 'dotenv/config'
import mysql from 'mysql2/promise'
import { syncTimeFromHan } from '../server/timeSync.mjs'

const MYSQL_DATABASE = process.env.MYSQL_DATABASE || 'immigrant_analyze'

async function main() {
  const pool = mysql.createPool({
    host: process.env.MYSQL_HOST || '127.0.0.1',
    port: Number(process.env.MYSQL_PORT || 3306),
    user: process.env.MYSQL_USER || 'root',
    password: process.env.MYSQL_PASSWORD ?? '',
    database: MYSQL_DATABASE,
    waitForConnections: true,
    connectionLimit: 2,
  })
  try {
    const r = await syncTimeFromHan(pool, MYSQL_DATABASE)
    if (!r.ok) {
      if (r.reason === 'NO_HAN_TABLE') {
        console.error(
          `[sync-time] 库「${MYSQL_DATABASE}」无 han_immigrant_island，无法派生 time 表。`,
        )
        process.exitCode = 1
        return
      }
      if (r.reason === 'NO_TIME_TABLE') {
        console.error(
          `[sync-time] 库「${MYSQL_DATABASE}」无表 time，请先执行 sql/time.sql。`,
        )
        process.exitCode = 1
        return
      }
    }
    console.log(`[sync-time] 已写入 ${r.rowCount} 条时段记录。`)
  } finally {
    await pool.end()
  }
}

main().catch((e) => {
  console.error('[sync-time]', e)
  process.exitCode = 1
})
