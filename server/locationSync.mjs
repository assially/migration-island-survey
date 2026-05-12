import {
  fetchAmapDistrictFeature,
  isAmapAdminPolygonLevel,
} from './amapDistrict.mjs'
import { loadIslandCasesPayload } from './islandCasesLoader.mjs'
import {
  buildLocationDbRows,
  getDistrictSearchCandidates,
} from './locationGeocode.mjs'

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms))
}

/**
 * @param {object[]} rows
 */
async function enrichAdminBoundaries(rows) {
  const key = (
    process.env.VITE_ISLANDLOCATION ||
    process.env.AMAP_KEY ||
    ''
  ).trim()
  if (!key) {
    console.warn(
      '[sync-location] 未配置 VITE_ISLANDLOCATION 或 AMAP_KEY，行政区边界（阴影）将留空，仅保留中心圆。',
    )
    for (const r of rows) {
      r.admin_shadow_name = null
      r.admin_shadow_level = null
      r.boundary_geojson = null
    }
    return
  }

  for (const r of rows) {
    r.admin_shadow_name = null
    r.admin_shadow_level = null
    r.boundary_geojson = null
    const cands = getDistrictSearchCandidates(r)
    for (const kw of cands) {
      try {
        const feature = await fetchAmapDistrictFeature(kw, key)
        if (
          feature?.geometry &&
          isAmapAdminPolygonLevel(feature.properties?.level)
        ) {
          r.admin_shadow_name = String(feature.properties?.name ?? kw).slice(
            0,
            128,
          )
          r.admin_shadow_level = feature.properties?.level ?
            String(feature.properties.level).slice(0, 32)
          : null
          r.boundary_geojson = JSON.stringify(feature)
          break
        }
      } catch (e) {
        const msg = e instanceof Error ? e.message : String(e)
        console.warn(`[sync-location] 行政区「${kw}」请求失败:`, msg)
      }
      await sleep(200)
    }
    await sleep(100)
  }
}

/**
 * 全量重写 `location` 表。
 * @param {import('mysql2/promise').Pool} pool
 * @param {string} databaseName
 */
export async function syncLocationRows(pool, databaseName) {
  const [[tbl]] = await pool.query(
    `SELECT TABLE_NAME AS n FROM INFORMATION_SCHEMA.TABLES
     WHERE TABLE_SCHEMA = ? AND TABLE_NAME = 'location'`,
    [databaseName],
  )
  if (!tbl) {
    const err = new Error(
      `库「${databaseName}」中不存在表 location，请先执行 sql/location.sql（或 location_alter_admin_boundary.sql 升级）`,
    )
    err.code = 'NO_LOCATION_TABLE'
    throw err
  }

  const payload = await loadIslandCasesPayload(pool, databaseName)
  const dbRows = buildLocationDbRows(payload.cases)
  await enrichAdminBoundaries(dbRows)

  const conn = await pool.getConnection()
  try {
    await conn.beginTransaction()
    await conn.query('DELETE FROM `location`')

    const batch = 20
    for (let i = 0; i < dbRows.length; i += batch) {
      const chunk = dbRows.slice(i, i + batch)
      const placeholders = chunk.map(() => '(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)').join(',')
      const vals = []
      for (const r of chunk) {
        vals.push(
          r.island_case,
          r.migration_type,
          r.location_text,
          r.province,
          r.prefecture_city,
          r.center_lng,
          r.center_lat,
          r.uncertainty_km,
          r.bbox_west,
          r.bbox_south,
          r.bbox_east,
          r.bbox_north,
          r.extent_summary,
          r.parse_method,
          r.admin_shadow_name,
          r.admin_shadow_level,
          r.boundary_geojson,
          r.sort_order,
        )
      }
      await conn.query(
        `INSERT INTO \`location\`
         (island_case, migration_type, location_text, province, prefecture_city,
          center_lng, center_lat, uncertainty_km,
          bbox_west, bbox_south, bbox_east, bbox_north,
          extent_summary, parse_method,
          admin_shadow_name, admin_shadow_level, boundary_geojson,
          sort_order)
         VALUES ${placeholders}`,
        vals,
      )
    }
    await conn.commit()
  } catch (e) {
    await conn.rollback()
    throw e
  } finally {
    conn.release()
  }

  return { caseCount: payload.cases.length, rowCount: dbRows.length }
}

/**
 * @param {{ caseKey: string, mt: string, lt: string, prov: string, pref: string }[]} source
 * @param {{ caseKey: string, mt: string, lt: string, prov: string, pref: string }[]} stored
 */
function locationSlicesDiverged(source, stored) {
  const sm = new Map(source.map((r) => [r.caseKey, r]))
  const tm = new Map(stored.map((r) => [r.caseKey, r]))
  if (sm.size !== tm.size) return true
  for (const [k, s] of sm) {
    const t = tm.get(k)
    if (!t) return true
    if (
      s.mt !== t.mt ||
      s.lt !== t.lt ||
      s.prov !== t.prov ||
      s.pref !== t.pref
    ) {
      return true
    }
  }
  return false
}

let ensureLocationInFlight = null

/**
 * 若个案经解析后的省/市县级字段或原文与 `location` 不一致（或 location 为空但有源数据），
 * 则执行与 `npm run sync:location` 相同的全量同步（含解析项与高德边界）。
 * @param {import('mysql2/promise').Pool} pool
 * @param {string} databaseName
 */
export async function ensureLocationSynced(pool, databaseName) {
  if (ensureLocationInFlight) {
    return ensureLocationInFlight
  }
  ensureLocationInFlight = (async () => {
    try {
      const [[tbl]] = await pool.query(
        `SELECT TABLE_NAME AS n FROM INFORMATION_SCHEMA.TABLES
         WHERE TABLE_SCHEMA = ? AND TABLE_NAME = 'location'`,
        [databaseName],
      )
      if (!tbl) return

      let payload
      try {
        payload = await loadIslandCasesPayload(pool, databaseName)
      } catch (e) {
        const code = e && e.code
        if (code === 'NO_TABLE') return
        throw e
      }

      const built = buildLocationDbRows(payload.cases)
      const source = built.map((r) => ({
        caseKey: r.island_case,
        mt: String(r.migration_type ?? '').trim(),
        lt: String(r.location_text ?? '').trim(),
        prov: String(r.province ?? '').trim(),
        pref: String(r.prefecture_city ?? '').trim(),
      }))

      /** @type {{ caseKey: string, mt: string, lt: string, prov: string, pref: string }[]} */
      let stored = []
      try {
        const [locRows] = await pool.query(
          `SELECT island_case AS caseKey,
                  COALESCE(migration_type, '') AS mt,
                  COALESCE(location_text, '') AS lt,
                  COALESCE(province, '') AS prov,
                  COALESCE(prefecture_city, '') AS pref
           FROM \`location\`
           ORDER BY sort_order ASC, id ASC`,
        )
        stored = locRows
      } catch (e) {
        const code = e && e.code
        if (code === 'ER_NO_SUCH_TABLE') return
        throw e
      }

      const need =
        source.length === 0 ?
          stored.length > 0
        : stored.length === 0 || locationSlicesDiverged(source, stored)

      if (!need) return

      await syncLocationRows(pool, databaseName)
      console.log(
        `[island-cases-api] 已根据个案源表自动同步 location（${source.length} 个案）。`,
      )
    } finally {
      ensureLocationInFlight = null
    }
  })()

  return ensureLocationInFlight
}
