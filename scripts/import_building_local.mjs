import 'dotenv/config'
import mysql from 'mysql2/promise'
import { loadIslandCasesPayload } from '../server/islandCasesLoader.mjs'
import { importLocalInferenceToBuilding } from '../server/importBuildingLocalInference.mjs'

const MYSQL_DATABASE = process.env.MYSQL_DATABASE || 'immigrant_analyze'
const overwrite = process.argv.includes('--force')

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
    const payload = await loadIslandCasesPayload(pool, MYSQL_DATABASE)
    const out = await importLocalInferenceToBuilding(pool, payload, {
      overwrite,
    })
    console.log(
      `[import-building-local] 已写入 ${out.imported} 个案，跳过 ${out.skipped} 条${
        overwrite ? '（--force 覆盖已有维度行）' : ''
      }`,
    )
  } finally {
    await pool.end()
  }
}

main().catch((e) => {
  console.error('[import-building-local]', e)
  process.exitCode = 1
})
