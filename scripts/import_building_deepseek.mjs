import 'dotenv/config'
import mysql from 'mysql2/promise'
import { importDeepseekToBuilding } from '../server/importBuildingDeepseek.mjs'

const MYSQL_DATABASE = process.env.MYSQL_DATABASE || 'immigrant_analyze'
const overwrite = process.argv.includes('--force')
const delayArg = process.argv.find((a) => a.startsWith('--delay='))
const delayMs = delayArg ? Number(delayArg.slice('--delay='.length)) : undefined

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
    const out = await importDeepseekToBuilding(pool, MYSQL_DATABASE, {
      overwrite,
      delayMs: Number.isFinite(delayMs) ? delayMs : undefined,
    })
    console.log(
      `[import-building-deepseek] 模式 ${out.storageMode}：已写入 ${out.imported} 个案，跳过 ${out.skipped} 条，失败 ${out.failed} 条${
        overwrite ? '（--force 覆盖已有维度行）' : ''
      }`,
    )
    if (out.failures?.length) {
      for (const f of out.failures) {
        console.error(`  - ${f.island_case}: ${f.error}`)
      }
    }
  } finally {
    await pool.end()
  }
}

main().catch((e) => {
  console.error('[import-building-deepseek]', e)
  process.exitCode = 1
})
