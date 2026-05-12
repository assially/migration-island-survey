import {
  fetchAmapDistrictFeature,
  isAmapAdminPolygonLevel,
} from './amapDistrict.mjs'
import { getDistrictSearchCandidates } from './locationGeocode.mjs'
import {
  buildTimeRowsFromCase,
  inferPlotPathAndLabels,
  mergeDistrictKeywordsForShadows,
} from './timeLineExtract.mjs'

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms))
}

/**
 * @param {string | null | undefined} label
 * @param {string | null | undefined} geoLine
 * @param {string} islandCase
 */
function timelinePointDistrictCandidates(label, geoLine, islandCase) {
  const raw = String(label ?? '').trim()
  const geo = String(geoLine ?? '').trim()
  const firstTok = raw
    .replace(/^叙事地名[：:]\s*/, '')
    .split(/[、，,；;]/)[0]
    ?.trim() ?? ''
  const fromRow = getDistrictSearchCandidates({
    location_text: [firstTok, raw, geo].filter(Boolean).join(' '),
    province: null,
    prefecture_city: null,
    island_case: islandCase,
  })
  const out = []
  const push = (s) => {
    const t = String(s).trim()
    if (t && !out.includes(t)) out.push(t)
  }
  if (firstTok) push(firstTok)
  if (raw && raw !== firstTok) push(raw)
  for (const x of fromRow) push(x)
  return out
}

/**
 * @param {import('mysql2/promise').Pool} pool
 * @param {string} databaseName
 */
async function timeTableHasPlotBoundariesJson(pool, databaseName) {
  const [rows] = await pool.query(
    `SELECT COLUMN_NAME AS n FROM INFORMATION_SCHEMA.COLUMNS
     WHERE TABLE_SCHEMA = ? AND TABLE_NAME = 'time' AND COLUMN_NAME = 'plot_boundaries_json'`,
    [databaseName],
  )
  return rows.length > 0
}

/**
 * @param {import('mysql2/promise').Pool} pool
 * @param {string} databaseName
 * @returns {Promise<{ ok: boolean, reason?: string, rowCount: number }>}
 */
export async function syncTimeFromHan(pool, databaseName) {
  const [meta] = await pool.query(
    `SELECT TABLE_NAME AS name
     FROM INFORMATION_SCHEMA.TABLES
     WHERE TABLE_SCHEMA = ? AND TABLE_NAME IN (?, ?)`,
    [databaseName, 'han_immigrant_island', 'time'],
  )
  const names = new Set(meta.map((r) => r.name))
  if (!names.has('han_immigrant_island')) {
    return { ok: false, reason: 'NO_HAN_TABLE', rowCount: 0 }
  }
  if (!names.has('time')) {
    return { ok: false, reason: 'NO_TIME_TABLE', rowCount: 0 }
  }

  const hasPlotBoundariesCol = await timeTableHasPlotBoundariesJson(
    pool,
    databaseName,
  )
  const amapKey = (
    process.env.VITE_ISLANDLOCATION ||
    process.env.AMAP_KEY ||
    ''
  ).trim()
  if (hasPlotBoundariesCol && !amapKey) {
    console.warn(
      '[sync-time] 表含 plot_boundaries_json 但未配置 VITE_ISLANDLOCATION/AMAP_KEY，行政区面阴影将留空；请配置后重新 sync:time',
    )
  }

  const [hanRows] = await pool.query(
    `SELECT island_case, immigration_type, geographic_location, historical_context
     FROM han_immigrant_island
     ORDER BY id ASC`,
  )

  const locMap = new Map()
  try {
    const [locRows] = await pool.query(
      `SELECT island_case, center_lat, center_lng
       FROM location
       WHERE center_lat IS NOT NULL AND center_lng IS NOT NULL`,
    )
    for (const r of locRows) {
      const lat = Number(r.center_lat)
      const lng = Number(r.center_lng)
      if (Number.isFinite(lat) && Number.isFinite(lng)) {
        locMap.set(String(r.island_case).trim(), { lat, lng })
      }
    }
  } catch {
    /* location 表可不存在 */
  }

  const conn = await pool.getConnection()
  try {
    await conn.beginTransaction()
    await conn.query('DELETE FROM `time`')
    let rowCount = 0
    const insertSql = hasPlotBoundariesCol ?
      `INSERT INTO \`time\`
        (island_case, immigration_type, sort_order, start_year, end_year, open_end,
         dynasty_label, geographic_location, stage_description, plot_lat, plot_lng, plot_boundaries_json)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    : `INSERT INTO \`time\`
        (island_case, immigration_type, sort_order, start_year, end_year, open_end,
         dynasty_label, geographic_location, stage_description, plot_lat, plot_lng)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    for (const row of hanRows) {
      const caseName = String(row.island_case ?? '').trim()
      const settlement = locMap.get(caseName) ?? null
      const built = buildTimeRowsFromCase(
        {
          island_case: caseName,
          immigration_type: row.immigration_type,
          geographic_location: row.geographic_location,
          historical_context: row.historical_context,
        },
        settlement,
      )
      for (const b of built) {
        /** @type {string | null} */
        let plotBoundariesJson = null
        if (hasPlotBoundariesCol) {
          const settle =
            settlement &&
            Number.isFinite(settlement.lat) &&
            Number.isFinite(settlement.lng) ?
              settlement
            : null
          const { path, labels } = inferPlotPathAndLabels(
            b.stage_description,
            b.geographic_location,
            settle,
          )
          /** @type {(string | null)[]} */
          const arr = []
          if (amapKey && path.length > 0) {
            for (let i = 0; i < path.length; i++) {
              const label = labels[i] ?? ''
              const cands = timelinePointDistrictCandidates(
                label,
                b.geographic_location,
                caseName,
              )
              let js = null
              for (const kw of cands) {
                try {
                  const f = await fetchAmapDistrictFeature(kw, amapKey)
                  if (
                    f?.geometry &&
                    isAmapAdminPolygonLevel(f.properties?.level)
                  ) {
                    js = JSON.stringify(f)
                    break
                  }
                } catch (e) {
                  const msg = e instanceof Error ? e.message : String(e)
                  console.warn(
                    `[sync-time] 个案 ${caseName} 时段 sort=${b.sort_order} 行政区「${kw}」:`,
                    msg,
                  )
                }
                await sleep(200)
              }
              arr.push(js)
              await sleep(80)
            }
          } else {
            for (let k = 0; k < path.length; k++) arr.push(null)
          }

          /** 与 location 地图类似：为「地点」串中每个行政关键词补全市/县/区面（按 adcode 去重） */
          const seenAd = new Set()
          for (const js of arr) {
            if (!js) continue
            try {
              const feat = JSON.parse(js)
              const ad = feat?.properties?.adcode
              if (ad != null && String(ad).trim()) seenAd.add(String(ad))
            } catch {
              /* ignore */
            }
          }
          const shadowKeywords = mergeDistrictKeywordsForShadows(
            labels,
            b.geographic_location,
          )
          /** @type {string[]} */
          const placeShadows = []
          if (amapKey && shadowKeywords.length > 0) {
            for (const kw of shadowKeywords) {
              const cands = timelinePointDistrictCandidates(
                kw,
                b.geographic_location,
                caseName,
              )
              let js = null
              for (const cand of cands) {
                try {
                  const f = await fetchAmapDistrictFeature(cand, amapKey)
                  if (
                    f?.geometry &&
                    isAmapAdminPolygonLevel(f.properties?.level)
                  ) {
                    const ad = f.properties?.adcode
                    const adStr =
                      ad != null && String(ad).trim() ? String(ad) : null
                    if (adStr && seenAd.has(adStr)) {
                      js = null
                      break
                    }
                    js = JSON.stringify(f)
                    if (adStr) seenAd.add(adStr)
                    break
                  }
                } catch (e) {
                  const msg = e instanceof Error ? e.message : String(e)
                  console.warn(
                    `[sync-time] 个案 ${caseName} 时段 sort=${b.sort_order} 地点阴影「${cand}」:`,
                    msg,
                  )
                }
                await sleep(200)
              }
              if (js) {
                placeShadows.push(js)
                await sleep(80)
              }
            }
          }

          plotBoundariesJson = JSON.stringify({
            pathBoundaries: arr,
            placeShadows,
          })
        }

        const baseVals = [
          b.island_case,
          b.immigration_type,
          b.sort_order,
          b.start_year,
          b.end_year,
          b.open_end,
          b.dynasty_label,
          b.geographic_location,
          b.stage_description,
          b.plot_lat,
          b.plot_lng,
        ]
        await conn.query(
          insertSql,
          hasPlotBoundariesCol ?
            [...baseVals, plotBoundariesJson]
          : baseVals,
        )
        rowCount += 1
      }
    }
    await conn.commit()
    return { ok: true, rowCount }
  } catch (e) {
    await conn.rollback()
    throw e
  } finally {
    conn.release()
  }
}

/**
 * @param {import('mysql2/promise').Pool} pool
 * @param {string} databaseName
 */
export async function ensureTimeSynced(pool, databaseName) {
  const empty = async () => {
    const [[c]] = await pool.query('SELECT COUNT(*) AS n FROM `time`')
    return Number(c.n) === 0
  }
  if (!(await empty())) return { synced: false, rowCount: null }
  const r = await syncTimeFromHan(pool, databaseName)
  if (!r.ok) return { synced: false, rowCount: null, reason: r.reason }
  return { synced: true, rowCount: r.rowCount }
}
