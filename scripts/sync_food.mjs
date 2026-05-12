import 'dotenv/config'
import mysql from 'mysql2/promise'
import { syncFoodFromCases } from '../server/foodSync.mjs'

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
    const r = await syncFoodFromCases(pool, MYSQL_DATABASE)
    if (!r.ok) {
      if (r.reason === 'NO_FOOD_TABLE') {
        console.error(
          `[sync-food] 库「${MYSQL_DATABASE}」无表 food，请先执行 sql/food.sql`,
        )
        process.exitCode = 1
        return
      }
      if (r.reason === 'NO_CASE_PAYLOAD') {
        console.error(`[sync-food] 无法加载个案：${r.message ?? ''}`)
        process.exitCode = 1
        return
      }
    }
    console.log(`[sync-food] 已写入 ${r.rowCount} 条关键词记录。`)
  } finally {
    await pool.end()
  }
}

main()
