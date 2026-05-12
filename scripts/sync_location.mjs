/**
 * 根据个案「地理位置信息」解析并全量写入表 location。
 *
 *   npm run sync:location
 *
 * 需已执行 sql/location.sql（旧库可执行 sql/location_alter_admin_boundary.sql）。
 * 同步会调用高德行政区 API 写入 boundary_geojson，请在 .env 配置 VITE_ISLANDLOCATION 或 AMAP_KEY。
 */
import 'dotenv/config'
import mysql from 'mysql2/promise'
import { syncLocationRows } from '../server/locationSync.mjs'

const MYSQL_DATABASE = process.env.MYSQL_DATABASE || 'immigrant_analyze'

const pool = mysql.createPool({
  host: process.env.MYSQL_HOST || '127.0.0.1',
  port: Number(process.env.MYSQL_PORT || 3306),
  user: process.env.MYSQL_USER || 'root',
  password: process.env.MYSQL_PASSWORD ?? '',
  database: MYSQL_DATABASE,
  waitForConnections: true,
  connectionLimit: 4,
})

try {
  const { caseCount, rowCount } = await syncLocationRows(pool, MYSQL_DATABASE)
  console.log(
    `[sync-location] 库「${MYSQL_DATABASE}」已写入 location：${rowCount} 条（${caseCount} 个个案）。`,
  )
} catch (e) {
  console.error('[sync-location] 失败:', e.code || '', e.message)
  if (e.code === 'NO_LOCATION_TABLE') {
    console.error('提示: 在目标库执行 sql/location.sql 创建表。')
  }
  if (e.code === 'NO_TABLE') {
    console.error('提示: 个案源表缺失，请先导入 migrant_island_case / ana_* / han_immigrant_island。')
  }
  process.exit(1)
} finally {
  await pool.end()
}
