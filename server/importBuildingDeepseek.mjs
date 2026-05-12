/**
 * 从个案主表「建筑」正文（han 模式下为 architectural_style）调用 DeepSeek 归纳七字段，写入 building 维度行。
 * 与单案 POST /api/island-cases/architecture/ai-save 使用同一套 deepseekExtractBuildingDimensions + upsertBuildingDimensions。
 */
import { detectIslandStorageMode } from './storageMode.mjs'
import { loadIslandCasesPayload } from './islandCasesLoader.mjs'
import { deepseekExtractBuildingDimensions } from './deepseekBuilding.mjs'
import { upsertBuildingDimensions } from './buildingDimensionsUpsert.mjs'

const CASE_NAME = '汉族移民岛典型案例'
const ARCH = '建筑'

/**
 * @param {number} ms
 */
function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms))
}

/**
 * @param {import('mysql2/promise').Pool} pool
 * @param {string} island_case
 */
async function hasDimensionRow(pool, island_case) {
  const [existingRows] = await pool.query(
    `SELECT 1 AS ok FROM \`building\` WHERE \`island_case\` = ? LIMIT 1`,
    [island_case],
  )
  return Boolean(existingRows[0])
}

/**
 * @param {import('mysql2/promise').Pool} pool
 * @param {string} databaseName
 * @param {{ overwrite?: boolean, delayMs?: number }} options
 * @returns {Promise<{
 *   imported: number,
 *   skipped: number,
 *   failed: number,
 *   failures: { island_case: string, error: string }[],
 *   storageMode: string
 * }>}
 */
export async function importDeepseekToBuilding(pool, databaseName, options) {
  const overwrite = Boolean(options?.overwrite)
  const delayMs =
    options?.delayMs != null && Number.isFinite(Number(options.delayMs))
      ? Math.max(0, Number(options.delayMs))
      : 500

  const storageMode = await detectIslandStorageMode(pool, databaseName)
  const payload = await loadIslandCasesPayload(pool, databaseName)

  let imported = 0
  let skipped = 0
  let failed = 0
  /** @type { { island_case: string, error: string }[] } */
  const failures = []

  for (const c of payload.cases ?? []) {
    const island_case = String(c[CASE_NAME] ?? '').trim()
    if (!island_case) {
      skipped += 1
      continue
    }
    const archText = typeof c[ARCH] === 'string' ? c[ARCH] : ''
    if (!String(archText).trim()) {
      skipped += 1
      continue
    }

    if (!overwrite && (await hasDimensionRow(pool, island_case))) {
      skipped += 1
      continue
    }

    try {
      const { dimensions } = await deepseekExtractBuildingDimensions(archText)
      await upsertBuildingDimensions(pool, island_case, dimensions)
      imported += 1
    } catch (e) {
      if (e && /** @type {{ code?: string }} */ (e).code === 'MISSING_DEEPSEEK_KEY') {
        throw e
      }
      failed += 1
      const msg = e instanceof Error ? e.message : String(e)
      if (failures.length < 80) {
        failures.push({ island_case, error: msg })
      }
    }

    if (delayMs > 0) await sleep(delayMs)
  }

  return {
    imported,
    skipped,
    failed,
    failures,
    storageMode,
  }
}
