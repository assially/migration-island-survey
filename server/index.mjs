import dotenv from 'dotenv'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const __serverDir = path.dirname(fileURLToPath(import.meta.url))
dotenv.config({ path: path.join(__serverDir, '..', '.env') })
import express from 'express'
import cors from 'cors'
import mysql from 'mysql2/promise'
import multer from 'multer'
import { mountAuth, authMiddleware, requireRoles, ROLES } from './auth.mjs'
import { loadIslandCasesPayload } from './islandCasesLoader.mjs'
import { ensureLocationSynced, syncLocationRows } from './locationSync.mjs'
import { syncTimeFromHan } from './timeSync.mjs'
import { haversineKm, inferPlotPathAndLabels } from './timeLineExtract.mjs'
import { FOOD_CATEGORY_ORDER } from './foodKeywordLexicon.mjs'
import { syncFoodFromCases } from './foodSync.mjs'
import { updateIslandDietText } from './updateIslandDietText.mjs'
import { updateIslandArchitectureText } from './updateIslandArchitectureText.mjs'
import { updateIslandLifeRitualText } from './updateIslandLifeRitualText.mjs'
import { updateIslandArtCultureText } from './updateIslandArtCultureText.mjs'
import { updateIslandReligionText } from './updateIslandReligionText.mjs'
import { updateIslandHistoryText } from './updateIslandHistoryText.mjs'
import { updateIslandLanguageText } from './updateIslandLanguageText.mjs'
import { updateIslandLocationText } from './updateIslandLocationText.mjs'
import { updateIslandMigrationType } from './updateIslandMigrationType.mjs'
import { deepseekExtractRitualStructured } from './deepseekRitual.mjs'
import { deepseekExtractReligionStructured } from './deepseekReligion.mjs'
import { deepseekExtractArtStructured } from './deepseekArt.mjs'
import { upsertRitual } from './ritualUpsert.mjs'
import { upsertReligion } from './religionUpsert.mjs'
import { upsertArt } from './artUpsert.mjs'
import { replaceExtractedFoodForCase, replaceFoodRowsFromKeywordMap } from './foodCaseSync.mjs'
import { deepseekExtractDietKeywords } from './deepseekDiet.mjs'
import { deepseekExtractBuildingDimensions } from './deepseekBuilding.mjs'
import { deepseekExtractResourceLinks } from './deepseekResources.mjs'
import { upsertBuildingDimensions } from './buildingDimensionsUpsert.mjs'
import { fetchBuildingRowsForApi } from './buildingApiRows.mjs'
import { importLocalInferenceToBuilding } from './importBuildingLocalInference.mjs'
import { importDeepseekToBuilding } from './importBuildingDeepseek.mjs'
import { mergeLlmFoodKeywords } from './mergeLlmFoodKeywords.mjs'
import { buildCaseLibraryExportWorkbook } from './caseLibraryExport.mjs'

/**
 * @typedef {{ pathBoundaries: (string | null)[], placeShadows: string[] }} PlotBoundariesPayload
 */

/**
 * 兼容旧版：纯 JSON 数组 = 仅 pathBoundaries；新版：{ pathBoundaries, placeShadows }
 * @param {unknown} raw
 * @returns {PlotBoundariesPayload | null}
 */
function parsePlotBoundariesJson(raw) {
  if (raw == null || raw === '') return null
  try {
    const a = JSON.parse(String(raw))
    if (Array.isArray(a)) {
      return {
        pathBoundaries: a.map((x) =>
          typeof x === 'string' && x.trim() ? x : null,
        ),
        placeShadows: [],
      }
    }
    if (a && typeof a === 'object') {
      const pb = Array.isArray(a.pathBoundaries) ? a.pathBoundaries : null
      if (pb) {
        const ps = Array.isArray(a.placeShadows) ? a.placeShadows : []
        return {
          pathBoundaries: pb.map((x) =>
            typeof x === 'string' && x.trim() ? x : null,
          ),
          placeShadows: ps
            .filter((x) => typeof x === 'string' && x.trim())
            .map((x) => String(x)),
        }
      }
    }
    return null
  } catch {
    return null
  }
}

/**
 * @param {(string | null)[] | null | undefined} pathBoundaries
 * @param {number} pathLen
 */
function alignPlotBoundaries(pathBoundaries, pathLen) {
  if (!pathBoundaries || pathLen <= 0) return undefined
  const out = [...pathBoundaries]
  while (out.length < pathLen) out.push(null)
  if (out.length > pathLen) return out.slice(0, pathLen)
  return out
}

/**
 * @param {object | null | undefined} locRow — location 表一行
 * @returns {{ lat: number, lng: number } | null}
 */
function locationCenterFromLocRow(locRow) {
  if (!locRow) return null
  const la = Number(locRow.center_lat)
  const ln = Number(locRow.center_lng)
  if (Number.isFinite(la) && Number.isFinite(ln)) return { lat: la, lng: ln }
  return null
}

/**
 * 从若干边界 JSON 字符串收集 adcode（去重合并 place_shadows 用）
 * @param {(string | null | undefined)[]} rawList
 * @returns {Set<string>}
 */
function adcodesFromBoundaryStrings(rawList) {
  const s = new Set()
  for (const raw of rawList) {
    if (!raw?.trim?.()) continue
    try {
      const f = JSON.parse(String(raw))
      const ad = f?.properties?.adcode
      if (ad != null && String(ad).trim()) s.add(String(ad))
    } catch {
      /* ignore */
    }
  }
  return s
}

/**
 * 与「空间与地理」location 表一致：把已同步的行政区 GeoJSON 并入时段，
 * 填补 plot_boundaries 空缺，并在 placeShadows 中补充个案级阴影。
 * @param {object} segment — API 中即将返回的 segment 对象（已含 plot_path 等）
 * @param {object | null | undefined} locRow — location 表一行
 */
function mergeLocationAdminBoundaryIntoSegment(segment, locRow) {
  const bStr = locRow?.boundary_geojson ? String(locRow.boundary_geojson).trim() : ''
  if (!bStr) return
  let feat
  try {
    feat = JSON.parse(bStr)
  } catch {
    return
  }
  if (!feat?.geometry) return

  const path = segment.plot_path ?? []
  const labels = segment.plot_labels ?? []
  const locAd =
    feat.properties?.adcode != null && String(feat.properties.adcode).trim() ?
      String(feat.properties.adcode)
    : null

  const lat0 =
    locRow.center_lat != null ? Number(locRow.center_lat) : Number.NaN
  const lng0 =
    locRow.center_lng != null ? Number(locRow.center_lng) : Number.NaN
  const center =
    Number.isFinite(lat0) && Number.isFinite(lng0) ? { lat: lat0, lng: lng0 } : null

  if (path.length > 0) {
    let boundaries = segment.plot_boundaries ?
        [...segment.plot_boundaries]
      : path.map(() => null)
    while (boundaries.length < path.length) boundaries.push(null)
    if (boundaries.length > path.length) boundaries = boundaries.slice(0, path.length)

    for (let i = 0; i < path.length; i++) {
      if (boundaries[i]) continue
      const near =
        center && haversineKm(path[i], center) <= 38
      const settleLbl = (labels[i] ?? '').trim() === '定居地'
      if (near || settleLbl) boundaries[i] = bStr
    }
    segment.plot_boundaries = boundaries
  }

  const boundaryArr = segment.plot_boundaries ?? []
  const shadows = segment.plot_place_shadows ? [...segment.plot_place_shadows] : []
  const seen = adcodesFromBoundaryStrings([...boundaryArr, ...shadows])

  if (locAd) {
    if (!seen.has(locAd)) shadows.push(bStr)
  } else if (!shadows.includes(bStr) && !boundaryArr.includes(bStr)) {
    shadows.push(bStr)
  }
  if (shadows.length) segment.plot_place_shadows = shadows
}

const PORT = Number(process.env.API_PORT || 3001)
const MYSQL_DATABASE = process.env.MYSQL_DATABASE || 'immigrant_analyze'

const pool = mysql.createPool({
  host: process.env.MYSQL_HOST || '127.0.0.1',
  port: Number(process.env.MYSQL_PORT || 3306),
  user: process.env.MYSQL_USER || 'root',
  password: process.env.MYSQL_PASSWORD ?? '',
  database: MYSQL_DATABASE,
  waitForConnections: true,
  connectionLimit: 10,
})

const app = express()
app.use(cors({ origin: true }))
app.use(express.json())

const repoRoot = path.join(path.dirname(fileURLToPath(import.meta.url)), '..')
app.use('/datas', express.static(path.join(repoRoot, 'datas')))

const uploadRoot = path.join(repoRoot, 'public', 'uploads')
const foodPhotoDir = path.join(uploadRoot, 'food-photo')
const caseDietDir = path.join(uploadRoot, 'case-diet')
const buildingDir = path.join(uploadRoot, 'building')
for (const d of [foodPhotoDir, caseDietDir, buildingDir]) {
  fs.mkdirSync(d, { recursive: true })
}
app.use('/uploads', express.static(uploadRoot))

const uploadFoodPhoto = multer({
  storage: multer.diskStorage({
    destination: (_req, _file, cb) => cb(null, foodPhotoDir),
    filename: (_req, file, cb) => {
      const ext = path.extname(file.originalname) || '.jpg'
      cb(null, `food-${Date.now()}-${Math.random().toString(36).slice(2, 9)}${ext}`)
    },
  }),
  limits: { fileSize: 8 * 1024 * 1024 },
})

const uploadCaseDietFile = multer({
  storage: multer.diskStorage({
    destination: (_req, _file, cb) => cb(null, caseDietDir),
    filename: (_req, file, cb) => {
      const ext = path.extname(file.originalname) || '.bin'
      cb(null, `diet-${Date.now()}-${Math.random().toString(36).slice(2, 9)}${ext}`)
    },
  }),
  limits: { fileSize: 25 * 1024 * 1024 },
})

const uploadBuildingFile = multer({
  storage: multer.diskStorage({
    destination: (_req, _file, cb) => cb(null, buildingDir),
    filename: (_req, file, cb) => {
      const ext = path.extname(file.originalname) || '.bin'
      cb(null, `building-${Date.now()}-${Math.random().toString(36).slice(2, 9)}${ext}`)
    },
  }),
  limits: { fileSize: 80 * 1024 * 1024 },
})

const dietEditorRoles = [ROLES.researcher, ROLES.data_admin, ROLES.super_admin]

mountAuth(app, pool)

app.get('/api/health', async (_req, res) => {
  let authUserTable = false
  try {
    await pool.query('SELECT 1 FROM analytics_user LIMIT 1')
    authUserTable = true
  } catch {
    authUserTable = false
  }
  res.json({
    ok: true,
    database: MYSQL_DATABASE,
    apiPort: PORT,
    authUserTable,
    /** 用于确认当前进程已包含 DeepSeek 饮食路由 */
    routes: { dietDeepseekAi: true },
  })
})

app.get('/api/island-cases', async (_req, res) => {
  try {
    const payload = await loadIslandCasesPayload(pool, MYSQL_DATABASE)
    if (payload.cases.length === 0) {
      console.warn(
        '[island-cases-api] 已连接数据库，但个案表无数据；请向 ana_migrant_island_case / migrant_island_case 导入数据。',
      )
    }
    res.json(payload)
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e)
    const code = e && e.code === 'NO_TABLE' ? 503 : 500
    res.status(code).json({ error: msg })
  }
})

/** 空间与地理 location 表（与个案源表不一致时自动全量同步，等同 npm run sync:location） */
/** 历史脉络时段表 `time`（需先执行 sql/time.sql，再 npm run sync:time） */
app.get('/api/timeline', async (_req, res) => {
  try {
    await ensureLocationSynced(pool, MYSQL_DATABASE)

    /** 与空间页同源：个案级行政区面，补全时段路径上未匹配到的阴影 */
    /** @type {Map<string, { boundary_geojson: string | null, center_lat: unknown, center_lng: unknown }>} */
    const locByCase = new Map()
    try {
      const [locRows] = await pool.query(
        `SELECT island_case, boundary_geojson, center_lat, center_lng
         FROM \`location\``,
      )
      for (const lr of locRows) {
        const ck = String(lr.island_case ?? '').trim()
        if (ck) locByCase.set(ck, lr)
      }
    } catch {
      /* 无 location 表 */
    }

    let rows
    let hasPlotBoundariesCol = true
    try {
      ;[rows] = await pool.query(
        `SELECT id, island_case, immigration_type, sort_order, start_year, end_year, open_end,
                dynasty_label, geographic_location, stage_description, plot_lat, plot_lng,
                plot_boundaries_json
         FROM \`time\`
         ORDER BY island_case ASC, sort_order ASC`,
      )
    } catch (e) {
      if (e && e.code === 'ER_BAD_FIELD_ERROR') {
        hasPlotBoundariesCol = false
        ;[rows] = await pool.query(
          `SELECT id, island_case, immigration_type, sort_order, start_year, end_year, open_end,
                  dynasty_label, geographic_location, stage_description, plot_lat, plot_lng
           FROM \`time\`
           ORDER BY island_case ASC, sort_order ASC`,
        )
      } else {
        throw e
      }
    }
    const byCase = new Map()
    for (const r of rows) {
      const k = String(r.island_case ?? '')
      if (!byCase.has(k)) {
        byCase.set(k, {
          island_case: k,
          immigration_type: r.immigration_type,
          segments: [],
        })
      }
      const locRow = locByCase.get(k)
      let settlementFromTime =
        r.plot_lat != null && r.plot_lng != null ?
          { lat: Number(r.plot_lat), lng: Number(r.plot_lng) }
        : null
      if (
        settlementFromTime &&
        (!Number.isFinite(settlementFromTime.lat) ||
          !Number.isFinite(settlementFromTime.lng))
      ) {
        settlementFromTime = null
      }
      /** time 行无坐标时用 location 个案中心，便于叙事无匹配地名时仍能地图落点与段间连线 */
      const settlementForInfer =
        settlementFromTime ?? locationCenterFromLocRow(locRow)
      let { path: plot_path, labels: plot_labels } = inferPlotPathAndLabels(
        r.stage_description,
        r.geographic_location,
        settlementForInfer,
      )
      if (!plot_path?.length && locRow) {
        const c = locationCenterFromLocRow(locRow)
        if (c) {
          plot_path = [{ lat: c.lat, lng: c.lng }]
          plot_labels = ['个案区位（location）']
        }
      }
      const parsedPb =
        hasPlotBoundariesCol ?
          parsePlotBoundariesJson(r.plot_boundaries_json)
        : null
      const plot_boundaries = parsedPb ?
        alignPlotBoundaries(parsedPb.pathBoundaries, plot_path.length)
      : undefined
      const plot_place_shadows =
        parsedPb?.placeShadows?.length ? parsedPb.placeShadows : undefined
      /** @type {Record<string, unknown>} */
      const seg = {
        id: r.id,
        sort_order: r.sort_order,
        start_year: r.start_year != null ? Number(r.start_year) : null,
        end_year: r.end_year != null ? Number(r.end_year) : null,
        open_end: Boolean(r.open_end),
        dynasty_label: r.dynasty_label,
        geographic_location: r.geographic_location,
        stage_description: r.stage_description,
        plot_lat: r.plot_lat != null ? Number(r.plot_lat) : null,
        plot_lng: r.plot_lng != null ? Number(r.plot_lng) : null,
        plot_path,
        plot_labels,
        ...(plot_boundaries ? { plot_boundaries } : {}),
        ...(plot_place_shadows ? { plot_place_shadows } : {}),
      }
      mergeLocationAdminBoundaryIntoSegment(seg, locByCase.get(k))
      byCase.get(k).segments.push(seg)
    }
    res.json({
      schemaVersion: 3,
      cases: [...byCase.values()],
    })
  } catch (e) {
    const code = e && e.code
    if (code === 'ER_NO_SUCH_TABLE') {
      res.json({ schemaVersion: 3, cases: [] })
      return
    }
    const msg = e instanceof Error ? e.message : String(e)
    res.status(500).json({ error: msg })
  }
})

app.get('/api/food', async (req, res) => {
  try {
    const q = (v) => {
      if (v == null) return ''
      if (Array.isArray(v)) return String(v[0] ?? '').trim()
      return String(v).trim()
    }
    const islandCase = q(req.query.island_case)
    const category = q(req.query.category)
    const keyword = q(req.query.keyword)
    const conditions = []
    const params = []
    if (islandCase) {
      conditions.push('`island_case` = ?')
      params.push(islandCase)
    }
    if (category) {
      conditions.push('`category` = ?')
      params.push(category)
    }
    if (keyword) {
      conditions.push('`keyword` LIKE ?')
      params.push(`%${keyword}%`)
    }
    const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : ''
    let rows
    try {
      ;[rows] = await pool.query(
        `SELECT id, island_case, keyword, category, hit_count, photo_path,
                IFNULL(is_manual, 0) AS is_manual
         FROM \`food\`
         ${where}
         ORDER BY category ASC, island_case ASC, keyword ASC, id ASC`,
        params,
      )
    } catch (err) {
      if (err && err.code === 'ER_BAD_FIELD_ERROR') {
        ;[rows] = await pool.query(
          `SELECT id, island_case, keyword, category, hit_count, photo_path
           FROM \`food\`
           ${where}
           ORDER BY category ASC, island_case ASC, keyword ASC, id ASC`,
          params,
        )
        rows = rows.map((r) => ({ ...r, is_manual: 0 }))
      } else throw err
    }
    res.json({
      schemaVersion: 1,
      categories: [...FOOD_CATEGORY_ORDER],
      rows,
    })
  } catch (e) {
    const code = e && e.code
    if (code === 'ER_NO_SUCH_TABLE') {
      res.json({
        schemaVersion: 1,
        categories: [...FOOD_CATEGORY_ORDER],
        rows: [],
      })
      return
    }
    const msg = e instanceof Error ? e.message : String(e)
    res.status(500).json({ error: msg })
  }
})

app.put(
  '/api/island-cases/diet',
  authMiddleware(),
  requireRoles(...dietEditorRoles),
  async (req, res) => {
    try {
      const { island_case, diet_text } = req.body ?? {}
      const name = typeof island_case === 'string' ? island_case.trim() : ''
      const text = typeof diet_text === 'string' ? diet_text : ''
      if (!name) {
        res.status(400).json({ error: '缺少 island_case' })
        return
      }
      await updateIslandDietText(pool, MYSQL_DATABASE, name, text)
      const { rowCount } = await replaceExtractedFoodForCase(pool, name, text)
      res.json({ ok: true, foodRowsInserted: rowCount })
    } catch (e) {
      const code = e && e.code
      if (code === 'BAD_INPUT') {
        res.status(400).json({ error: e.message })
        return
      }
      if (code === 'NOT_FOUND') {
        res.status(404).json({
          error: e.message,
          code: 'CASE_NOT_FOUND',
          hint:
            '请确认「典型案例名称」与数据库中个案完全一致（含空格、全半角）；展开行左侧名称即应提交的 island_case。',
        })
        return
      }
      console.error('[PUT /api/island-cases/diet]', e)
      const msg = e instanceof Error ? e.message : String(e)
      res.status(500).json({ error: msg })
    }
  },
)

app.put(
  '/api/island-cases/architecture',
  authMiddleware(),
  requireRoles(...dietEditorRoles),
  async (req, res) => {
    try {
      const { island_case, architecture_text } = req.body ?? {}
      const name = typeof island_case === 'string' ? island_case.trim() : ''
      const text = typeof architecture_text === 'string' ? architecture_text : ''
      if (!name) {
        res.status(400).json({ error: '缺少 island_case' })
        return
      }
      await updateIslandArchitectureText(pool, MYSQL_DATABASE, name, text)
      res.json({ ok: true })
    } catch (e) {
      const code = e && e.code
      if (code === 'BAD_INPUT') {
        res.status(400).json({ error: e.message })
        return
      }
      if (code === 'NOT_FOUND') {
        res.status(404).json({
          error: e.message,
          code: 'CASE_NOT_FOUND',
          hint:
            '请确认「典型案例名称」与数据库中个案完全一致（含空格、全半角）；展开行左侧名称即应提交的 island_case。',
        })
        return
      }
      console.error('[PUT /api/island-cases/architecture]', e)
      const msg = e instanceof Error ? e.message : String(e)
      res.status(500).json({ error: msg })
    }
  },
)

app.put(
  '/api/island-cases/life-ritual',
  authMiddleware(),
  requireRoles(...dietEditorRoles),
  async (req, res) => {
    try {
      const { island_case, life_ritual_text } = req.body ?? {}
      const name = typeof island_case === 'string' ? island_case.trim() : ''
      const text = typeof life_ritual_text === 'string' ? life_ritual_text : ''
      if (!name) {
        res.status(400).json({ error: '缺少 island_case' })
        return
      }
      await updateIslandLifeRitualText(pool, MYSQL_DATABASE, name, text)
      res.json({ ok: true })
    } catch (e) {
      const code = e && e.code
      if (code === 'BAD_INPUT') {
        res.status(400).json({ error: e.message })
        return
      }
      if (code === 'NOT_FOUND') {
        res.status(404).json({
          error: e.message,
          code: 'CASE_NOT_FOUND',
          hint:
            '请确认「典型案例名称」与数据库中个案完全一致（含空格、全半角）；展开行左侧名称即应提交的 island_case。',
        })
        return
      }
      console.error('[PUT /api/island-cases/life-ritual]', e)
      const msg = e instanceof Error ? e.message : String(e)
      res.status(500).json({ error: msg })
    }
  },
)

app.put(
  '/api/island-cases/art-culture',
  authMiddleware(),
  requireRoles(...dietEditorRoles),
  async (req, res) => {
    try {
      const { island_case, art_culture_text } = req.body ?? {}
      const name = typeof island_case === 'string' ? island_case.trim() : ''
      const text = typeof art_culture_text === 'string' ? art_culture_text : ''
      if (!name) {
        res.status(400).json({ error: '缺少 island_case' })
        return
      }
      await updateIslandArtCultureText(pool, MYSQL_DATABASE, name, text)
      res.json({ ok: true })
    } catch (e) {
      const code = e && e.code
      if (code === 'BAD_INPUT') {
        res.status(400).json({ error: e.message })
        return
      }
      if (code === 'NOT_FOUND') {
        res.status(404).json({
          error: e.message,
          code: 'CASE_NOT_FOUND',
          hint:
            '请确认「典型案例名称」与数据库中个案完全一致（含空格、全半角）；展开行左侧名称即应提交的 island_case。',
        })
        return
      }
      console.error('[PUT /api/island-cases/art-culture]', e)
      const msg = e instanceof Error ? e.message : String(e)
      res.status(500).json({ error: msg })
    }
  },
)

app.put(
  '/api/island-cases/religious-belief',
  authMiddleware(),
  requireRoles(...dietEditorRoles),
  async (req, res) => {
    try {
      const { island_case, religious_belief_text } = req.body ?? {}
      const name = typeof island_case === 'string' ? island_case.trim() : ''
      const text = typeof religious_belief_text === 'string' ? religious_belief_text : ''
      if (!name) {
        res.status(400).json({ error: '缺少 island_case' })
        return
      }
      await updateIslandReligionText(pool, MYSQL_DATABASE, name, text)
      res.json({ ok: true })
    } catch (e) {
      const code = e && e.code
      if (code === 'BAD_INPUT') {
        res.status(400).json({ error: e.message })
        return
      }
      if (code === 'NOT_FOUND') {
        res.status(404).json({
          error: e.message,
          code: 'CASE_NOT_FOUND',
          hint:
            '请确认「典型案例名称」与数据库中个案完全一致（含空格、全半角）；展开行左侧名称即应提交的 island_case。',
        })
        return
      }
      console.error('[PUT /api/island-cases/religious-belief]', e)
      const msg = e instanceof Error ? e.message : String(e)
      res.status(500).json({ error: msg })
    }
  },
)

app.put(
  '/api/island-cases/migration-type',
  authMiddleware(),
  requireRoles(...dietEditorRoles),
  async (req, res) => {
    try {
      const { island_case, migration_type } = req.body ?? {}
      const name = typeof island_case === 'string' ? island_case.trim() : ''
      const text = typeof migration_type === 'string' ? migration_type : ''
      if (!name) {
        res.status(400).json({ error: '缺少 island_case' })
        return
      }
      await updateIslandMigrationType(pool, MYSQL_DATABASE, name, text)
      res.json({ ok: true })
    } catch (e) {
      const code = e && e.code
      if (code === 'BAD_INPUT') {
        res.status(400).json({ error: e.message })
        return
      }
      if (code === 'NOT_FOUND') {
        res.status(404).json({
          error: e.message,
          code: 'CASE_NOT_FOUND',
          hint:
            '请确认「典型案例名称」与数据库中个案完全一致（含空格、全半角）；展开行左侧名称即应提交的 island_case。',
        })
        return
      }
      console.error('[PUT /api/island-cases/migration-type]', e)
      const msg = e instanceof Error ? e.message : String(e)
      res.status(500).json({ error: msg })
    }
  },
)

app.put(
  '/api/island-cases/location',
  authMiddleware(),
  requireRoles(...dietEditorRoles),
  async (req, res) => {
    try {
      const { island_case, location_text } = req.body ?? {}
      const name = typeof island_case === 'string' ? island_case.trim() : ''
      const text = typeof location_text === 'string' ? location_text : ''
      if (!name) {
        res.status(400).json({ error: '缺少 island_case' })
        return
      }
      await updateIslandLocationText(pool, MYSQL_DATABASE, name, text)
      res.json({ ok: true })
    } catch (e) {
      const code = e && e.code
      if (code === 'BAD_INPUT') {
        res.status(400).json({ error: e.message })
        return
      }
      if (code === 'NOT_FOUND') {
        res.status(404).json({
          error: e.message,
          code: 'CASE_NOT_FOUND',
          hint:
            '请确认「典型案例名称」与数据库中个案完全一致（含空格、全半角）；展开行左侧名称即应提交的 island_case。',
        })
        return
      }
      console.error('[PUT /api/island-cases/location]', e)
      const msg = e instanceof Error ? e.message : String(e)
      res.status(500).json({ error: msg })
    }
  },
)

app.put(
  '/api/island-cases/history',
  authMiddleware(),
  requireRoles(...dietEditorRoles),
  async (req, res) => {
    try {
      const { island_case, history_text } = req.body ?? {}
      const name = typeof island_case === 'string' ? island_case.trim() : ''
      const text = typeof history_text === 'string' ? history_text : ''
      if (!name) {
        res.status(400).json({ error: '缺少 island_case' })
        return
      }
      await updateIslandHistoryText(pool, MYSQL_DATABASE, name, text)
      res.json({ ok: true })
    } catch (e) {
      const code = e && e.code
      if (code === 'BAD_INPUT') {
        res.status(400).json({ error: e.message })
        return
      }
      if (code === 'NOT_FOUND') {
        res.status(404).json({
          error: e.message,
          code: 'CASE_NOT_FOUND',
          hint:
            '请确认「典型案例名称」与数据库中个案完全一致（含空格、全半角）；展开行左侧名称即应提交的 island_case。',
        })
        return
      }
      console.error('[PUT /api/island-cases/history]', e)
      const msg = e instanceof Error ? e.message : String(e)
      res.status(500).json({ error: msg })
    }
  },
)

app.put(
  '/api/island-cases/language',
  authMiddleware(),
  requireRoles(...dietEditorRoles),
  async (req, res) => {
    try {
      const { island_case, language_text } = req.body ?? {}
      const name = typeof island_case === 'string' ? island_case.trim() : ''
      const text = typeof language_text === 'string' ? language_text : ''
      if (!name) {
        res.status(400).json({ error: '缺少 island_case' })
        return
      }
      await updateIslandLanguageText(pool, MYSQL_DATABASE, name, text)
      res.json({ ok: true })
    } catch (e) {
      const code = e && e.code
      if (code === 'BAD_INPUT') {
        res.status(400).json({ error: e.message })
        return
      }
      if (code === 'NOT_FOUND') {
        res.status(404).json({
          error: e.message,
          code: 'CASE_NOT_FOUND',
          hint:
            '请确认「典型案例名称」与数据库中个案完全一致（含空格、全半角）；展开行左侧名称即应提交的 island_case。',
        })
        return
      }
      console.error('[PUT /api/island-cases/language]', e)
      const msg = e instanceof Error ? e.message : String(e)
      res.status(500).json({ error: msg })
    }
  },
)

/** DeepSeek：艺术文化结构化归纳预览 */
app.post(
  '/api/island-cases/art-culture/ai-preview',
  authMiddleware(),
  requireRoles(...dietEditorRoles),
  async (req, res) => {
    try {
      const { art_culture_text, historical_context_text } = req.body ?? {}
      const out = await deepseekExtractArtStructured(art_culture_text, historical_context_text)
      res.json({ ok: true, ...out })
    } catch (e) {
      const code = e && e.code
      if (code === 'MISSING_DEEPSEEK_KEY') {
        res.status(503).json({ error: e.message })
        return
      }
      if (code === 'BAD_INPUT') {
        res.status(400).json({ error: e.message })
        return
      }
      console.error('[POST /api/island-cases/art-culture/ai-preview]', e)
      const msg = e instanceof Error ? e.message : String(e)
      res.status(500).json({ error: msg })
    }
  },
)

/** 艺术文化结构化 → 写入 art 表 */
app.post(
  '/api/island-cases/art-culture/ai-save',
  authMiddleware(),
  requireRoles(...dietEditorRoles),
  async (req, res) => {
    try {
      const b = req.body ?? {}
      const name = typeof b.island_case === 'string' ? b.island_case.trim() : ''
      if (!name) {
        res.status(400).json({ error: '缺少 island_case' })
        return
      }
      const rs = b.art_structured
      const useCustom = rs != null && typeof rs === 'object' && !Array.isArray(rs)

      let payload
      if (useCustom) {
        payload = {
          ich_items: Array.isArray(rs.ich_items) ? rs.ich_items : [],
          art_forms: Array.isArray(rs.art_forms) ? rs.art_forms : [],
          migration_origin_tags: Array.isArray(rs.migration_origin_tags)
            ? rs.migration_origin_tags
            : [],
          case_highlights: rs.case_highlights ?? null,
        }
      } else {
        const text = typeof b.art_culture_text === 'string' ? b.art_culture_text : ''
        const hist = typeof b.historical_context_text === 'string' ? b.historical_context_text : ''
        if (!text.trim()) {
          res.status(400).json({
            error:
              '缺少 art_culture_text，或提交 art_structured 对象（与预览确认一致后写入）',
          })
          return
        }
        const out = await deepseekExtractArtStructured(text, hist)
        payload = {
          ich_items: out.ich_items,
          art_forms: out.art_forms,
          migration_origin_tags: out.migration_origin_tags,
          case_highlights: out.case_highlights,
        }
      }
      await upsertArt(pool, name, payload)
      res.json({ ok: true, ...payload })
    } catch (e) {
      const code = e && e.code
      if (code === 'MISSING_DEEPSEEK_KEY') {
        res.status(503).json({ error: e.message })
        return
      }
      if (code === 'BAD_INPUT') {
        res.status(400).json({ error: e.message })
        return
      }
      console.error('[POST /api/island-cases/art-culture/ai-save]', e)
      const msg = e instanceof Error ? e.message : String(e)
      res.status(500).json({ error: msg })
    }
  },
)

/** DeepSeek：仅从正文抽词，不写数据库 */
app.post(
  '/api/island-cases/diet/ai-preview',
  authMiddleware(),
  requireRoles(...dietEditorRoles),
  async (req, res) => {
    try {
      const { diet_text } = req.body ?? {}
      const out = await deepseekExtractDietKeywords(diet_text)
      res.json({ ok: true, ...out })
    } catch (e) {
      const code = e && e.code
      if (code === 'MISSING_DEEPSEEK_KEY') {
        res.status(503).json({ error: e.message })
        return
      }
      if (code === 'BAD_INPUT') {
        res.status(400).json({ error: e.message })
        return
      }
      console.error('[POST /api/island-cases/diet/ai-preview]', e)
      const msg = e instanceof Error ? e.message : String(e)
      res.status(500).json({ error: msg })
    }
  },
)

/** DeepSeek：抽词 → 以原文写饮食 → 词库重提 → 合并模型多抽的词（正文不润色）；
 *  若请求体带 `keywords` 对象，则跳过 DeepSeek，按该表全量替换 food 行（与预览确认一致） */
app.post(
  '/api/island-cases/diet/ai-save',
  authMiddleware(),
  requireRoles(...dietEditorRoles),
  async (req, res) => {
    try {
      const { island_case, diet_text, keywords: keywordsBody } = req.body ?? {}
      const name = typeof island_case === 'string' ? island_case.trim() : ''
      const text = typeof diet_text === 'string' ? diet_text : ''
      if (!name) {
        res.status(400).json({ error: '缺少 island_case' })
        return
      }
      const useCustomKeywords =
        keywordsBody != null && typeof keywordsBody === 'object' && !Array.isArray(keywordsBody)

      if (useCustomKeywords) {
        await updateIslandDietText(pool, MYSQL_DATABASE, name, text)
        const { rowCount, keywords } = await replaceFoodRowsFromKeywordMap(pool, name, text, keywordsBody)
        res.json({
          ok: true,
          keywords,
          foodRowsLexicon: rowCount,
          foodRowsLlmAdded: 0,
          mode: 'custom_keywords',
        })
        return
      }

      const { keywords } = await deepseekExtractDietKeywords(text)
      await updateIslandDietText(pool, MYSQL_DATABASE, name, text)
      const { rowCount } = await replaceExtractedFoodForCase(pool, name, text)
      const { added: llmAdded } = await mergeLlmFoodKeywords(pool, name, text, keywords)
      res.json({
        ok: true,
        keywords,
        foodRowsLexicon: rowCount,
        foodRowsLlmAdded: llmAdded,
        mode: 'deepseek',
      })
    } catch (e) {
      const code = e && e.code
      if (code === 'MISSING_DEEPSEEK_KEY') {
        res.status(503).json({ error: e.message })
        return
      }
      if (code === 'BAD_INPUT') {
        res.status(400).json({ error: e.message })
        return
      }
      if (code === 'NOT_FOUND') {
        res.status(404).json({
          error: e.message,
          code: 'CASE_NOT_FOUND',
          hint:
            '请确认「典型案例名称」与数据库中个案完全一致；若刚新建个案，请先同步个案表或检查源表是否有该 case_name/island_case。',
        })
        return
      }
      console.error('[POST /api/island-cases/diet/ai-save]', e)
      const msg = e instanceof Error ? e.message : String(e)
      res.status(500).json({ error: msg })
    }
  },
)

/** DeepSeek：仅从建筑正文归纳七字段，不写数据库 */
app.post(
  '/api/island-cases/architecture/ai-preview',
  authMiddleware(),
  requireRoles(...dietEditorRoles),
  async (req, res) => {
    try {
      const { architecture_text } = req.body ?? {}
      const out = await deepseekExtractBuildingDimensions(architecture_text)
      res.json({ ok: true, ...out })
    } catch (e) {
      const code = e && e.code
      if (code === 'MISSING_DEEPSEEK_KEY') {
        res.status(503).json({ error: e.message })
        return
      }
      if (code === 'BAD_INPUT') {
        res.status(400).json({ error: e.message })
        return
      }
      console.error('[POST /api/island-cases/architecture/ai-preview]', e)
      const msg = e instanceof Error ? e.message : String(e)
      res.status(500).json({ error: msg })
    }
  },
)

/** 识别建筑七字段 → 写入 building 表（url 为空的维度行；已存在则 UPDATE） */
app.post(
  '/api/island-cases/architecture/ai-save',
  authMiddleware(),
  requireRoles(...dietEditorRoles),
  async (req, res) => {
    try {
      const { island_case, architecture_text, dimensions: dimensionsBody } = req.body ?? {}
      const name = typeof island_case === 'string' ? island_case.trim() : ''
      const text = typeof architecture_text === 'string' ? architecture_text : ''
      if (!name) {
        res.status(400).json({ error: '缺少 island_case' })
        return
      }
      const useCustom =
        dimensionsBody != null &&
        typeof dimensionsBody === 'object' &&
        !Array.isArray(dimensionsBody)

      let dims
      if (useCustom) {
        dims = dimensionsBody
      } else {
        if (!text.trim()) {
          res.status(400).json({
            error: '缺少 architecture_text，或请提交 dimensions 对象（与预览确认一致）',
          })
          return
        }
        const out = await deepseekExtractBuildingDimensions(text)
        dims = out.dimensions
      }
      const result = await upsertBuildingDimensions(pool, name, dims)
      res.json({ ok: true, dimensions: dims, id: result.id, mode: result.mode })
    } catch (e) {
      const code = e && e.code
      if (code === 'MISSING_DEEPSEEK_KEY') {
        res.status(503).json({ error: e.message })
        return
      }
      if (code === 'BAD_INPUT') {
        res.status(400).json({ error: e.message })
        return
      }
      console.error('[POST /api/island-cases/architecture/ai-save]', e)
      const msg = e instanceof Error ? e.message : String(e)
      res.status(500).json({ error: msg })
    }
  },
)

/** 本地规则摘要（与前端 architectureAnalysis 一致）批量写入 building；默认不覆盖已有维度行 */
app.post(
  '/api/island-cases/architecture/import-local-inference',
  authMiddleware(),
  requireRoles(...dietEditorRoles),
  async (req, res) => {
    try {
      const overwrite = Boolean(req.body?.overwrite)
      const payload = await loadIslandCasesPayload(pool, MYSQL_DATABASE)
      const out = await importLocalInferenceToBuilding(pool, payload, { overwrite })
      res.json(out)
    } catch (e) {
      console.error(
        '[POST /api/island-cases/architecture/import-local-inference]',
        e,
      )
      const msg = e instanceof Error ? e.message : String(e)
      res.status(500).json({ error: msg })
    }
  },
)

/** 主表「建筑」正文（han：architectural_style）经 DeepSeek 归纳七字段 → building；需 DEEPSEEK_API_KEY */
app.post(
  '/api/island-cases/architecture/import-deepseek',
  authMiddleware(),
  requireRoles(...dietEditorRoles),
  async (req, res) => {
    try {
      const overwrite = Boolean(req.body?.overwrite)
      const delayMs = req.body?.delayMs
      const out = await importDeepseekToBuilding(pool, MYSQL_DATABASE, {
        overwrite,
        delayMs,
      })
      res.json(out)
    } catch (e) {
      const code = e && e.code
      if (code === 'MISSING_DEEPSEEK_KEY' || code === 'NO_TABLE') {
        res.status(503).json({
          error: e instanceof Error ? e.message : String(e),
        })
        return
      }
      console.error('[POST /api/island-cases/architecture/import-deepseek]', e)
      const msg = e instanceof Error ? e.message : String(e)
      res.status(500).json({ error: msg })
    }
  },
)

/** DeepSeek：仅从人生仪礼正文归纳结构化字段，不写数据库 */
app.post(
  '/api/island-cases/life-ritual/ai-preview',
  authMiddleware(),
  requireRoles(...dietEditorRoles),
  async (req, res) => {
    try {
      const { life_ritual_text } = req.body ?? {}
      const out = await deepseekExtractRitualStructured(life_ritual_text)
      res.json({ ok: true, ...out })
    } catch (e) {
      const code = e && e.code
      if (code === 'MISSING_DEEPSEEK_KEY') {
        res.status(503).json({ error: e.message })
        return
      }
      if (code === 'BAD_INPUT') {
        res.status(400).json({ error: e.message })
        return
      }
      console.error('[POST /api/island-cases/life-ritual/ai-preview]', e)
      const msg = e instanceof Error ? e.message : String(e)
      res.status(500).json({ error: msg })
    }
  },
)

/** 归纳人生仪礼结构化字段 → 写入 ritual 表；可提交与预览一致的字段对象跳过模型 */
app.post(
  '/api/island-cases/life-ritual/ai-save',
  authMiddleware(),
  requireRoles(...dietEditorRoles),
  async (req, res) => {
    try {
      const b = req.body ?? {}
      const name = typeof b.island_case === 'string' ? b.island_case.trim() : ''
      if (!name) {
        res.status(400).json({ error: '缺少 island_case' })
        return
      }
      const rs = b.life_ritual_structured
      const useCustom = rs != null && typeof rs === 'object' && !Array.isArray(rs)

      let payload
      if (useCustom) {
        payload = {
          preservation_level: rs.preservation_level ?? null,
          central_surrounding_diff: rs.central_surrounding_diff ?? null,
          ceremony_stages: Array.isArray(rs.ceremony_stages) ? rs.ceremony_stages : [],
        }
      } else {
        const text = typeof b.life_ritual_text === 'string' ? b.life_ritual_text : ''
        if (!text.trim()) {
          res.status(400).json({
            error:
              '缺少 life_ritual_text，或提交 life_ritual_structured 对象（与预览确认一致后写入）',
          })
          return
        }
        const out = await deepseekExtractRitualStructured(text)
        payload = {
          preservation_level: out.preservation_level,
          central_surrounding_diff: out.central_surrounding_diff,
          ceremony_stages: out.ceremony_stages,
        }
      }
      await upsertRitual(pool, name, payload)
      res.json({ ok: true, ...payload })
    } catch (e) {
      const code = e && e.code
      if (code === 'MISSING_DEEPSEEK_KEY') {
        res.status(503).json({ error: e.message })
        return
      }
      if (code === 'BAD_INPUT') {
        res.status(400).json({ error: e.message })
        return
      }
      console.error('[POST /api/island-cases/life-ritual/ai-save]', e)
      const msg = e instanceof Error ? e.message : String(e)
      res.status(500).json({ error: msg })
    }
  },
)

/** DeepSeek：仅从宗教信仰正文归纳结构化字段，不写数据库 */
app.post(
  '/api/island-cases/religious-belief/ai-preview',
  authMiddleware(),
  requireRoles(...dietEditorRoles),
  async (req, res) => {
    try {
      const { religious_belief_text } = req.body ?? {}
      const out = await deepseekExtractReligionStructured(religious_belief_text)
      res.json({ ok: true, ...out })
    } catch (e) {
      const code = e && e.code
      if (code === 'MISSING_DEEPSEEK_KEY') {
        res.status(503).json({ error: e.message })
        return
      }
      if (code === 'BAD_INPUT') {
        res.status(400).json({ error: e.message })
        return
      }
      console.error('[POST /api/island-cases/religious-belief/ai-preview]', e)
      const msg = e instanceof Error ? e.message : String(e)
      res.status(500).json({ error: msg })
    }
  },
)

/** 归纳宗教信仰结构化字段 → 写入 religion 表 */
app.post(
  '/api/island-cases/religious-belief/ai-save',
  authMiddleware(),
  requireRoles(...dietEditorRoles),
  async (req, res) => {
    try {
      const b = req.body ?? {}
      const name = typeof b.island_case === 'string' ? b.island_case.trim() : ''
      if (!name) {
        res.status(400).json({ error: '缺少 island_case' })
        return
      }
      const rs = b.religious_belief_structured
      const useCustom = rs != null && typeof rs === 'object' && !Array.isArray(rs)

      let payload
      if (useCustom) {
        payload = {
          preservation_level: rs.preservation_level ?? null,
          central_surrounding_diff: rs.central_surrounding_diff ?? null,
          ceremony_stages: Array.isArray(rs.ceremony_stages) ? rs.ceremony_stages : [],
        }
      } else {
        const text = typeof b.religious_belief_text === 'string' ? b.religious_belief_text : ''
        if (!text.trim()) {
          res.status(400).json({
            error:
              '缺少 religious_belief_text，或提交 religious_belief_structured 对象（与预览确认一致后写入）',
          })
          return
        }
        const out = await deepseekExtractReligionStructured(text)
        payload = {
          preservation_level: null,
          central_surrounding_diff: null,
          ceremony_stages: out.ceremony_stages,
        }
      }
      await upsertReligion(pool, name, payload)
      res.json({ ok: true, ...payload })
    } catch (e) {
      const code = e && e.code
      if (code === 'MISSING_DEEPSEEK_KEY') {
        res.status(503).json({ error: e.message })
        return
      }
      if (code === 'BAD_INPUT') {
        res.status(400).json({ error: e.message })
        return
      }
      console.error('[POST /api/island-cases/religious-belief/ai-save]', e)
      const msg = e instanceof Error ? e.message : String(e)
      res.status(500).json({ error: msg })
    }
  },
)

app.post(
  '/api/food',
  authMiddleware(),
  requireRoles(...dietEditorRoles),
  async (req, res) => {
    try {
      const { island_case, keyword, category, hit_count } = req.body ?? {}
      const name = typeof island_case === 'string' ? island_case.trim() : ''
      const kw = typeof keyword === 'string' ? keyword.trim() : ''
      const cat = typeof category === 'string' ? category.trim() : ''
      const hits = Number(hit_count)
      const hc = Number.isFinite(hits) && hits > 0 ? Math.floor(hits) : 1
      if (!name || !kw || !cat) {
        res.status(400).json({ error: '缺少 island_case、keyword 或 category' })
        return
      }
      if (!FOOD_CATEGORY_ORDER.includes(cat)) {
        res.status(400).json({ error: '无效的饮食类型' })
        return
      }
      let result
      try {
        ;[result] = await pool.query(
          `INSERT INTO \`food\` (island_case, keyword, category, hit_count, photo_path, is_manual)
           VALUES (?, ?, ?, ?, NULL, 1)`,
          [name, kw, cat, hc],
        )
      } catch (err) {
        if (err && err.code === 'ER_BAD_FIELD_ERROR') {
          ;[result] = await pool.query(
            `INSERT INTO \`food\` (island_case, keyword, category, hit_count, photo_path)
             VALUES (?, ?, ?, ?, NULL)`,
            [name, kw, cat, hc],
          )
        } else throw err
      }
      res.json({ ok: true, id: result.insertId })
    } catch (e) {
      console.error('[POST /api/food]', e)
      const msg = e instanceof Error ? e.message : String(e)
      res.status(500).json({ error: msg })
    }
  },
)

app.patch(
  '/api/food/:id',
  authMiddleware(),
  requireRoles(...dietEditorRoles),
  async (req, res) => {
    try {
      const id = Number(req.params.id)
      if (!Number.isInteger(id) || id < 1) {
        res.status(400).json({ error: '无效 id' })
        return
      }
      const { keyword, category, hit_count } = req.body ?? {}
      const fields = []
      const vals = []
      if (typeof keyword === 'string' && keyword.trim()) {
        fields.push('`keyword` = ?')
        vals.push(keyword.trim())
      }
      if (typeof category === 'string' && category.trim()) {
        if (!FOOD_CATEGORY_ORDER.includes(category.trim())) {
          res.status(400).json({ error: '无效的饮食类型' })
          return
        }
        fields.push('`category` = ?')
        vals.push(category.trim())
      }
      if (hit_count != null) {
        const n = Number(hit_count)
        if (!Number.isFinite(n) || n < 1) {
          res.status(400).json({ error: 'hit_count 须为正整数' })
          return
        }
        fields.push('`hit_count` = ?')
        vals.push(Math.floor(n))
      }
      if (!fields.length) {
        res.status(400).json({ error: '无更新字段' })
        return
      }
      vals.push(id)
      const [r] = await pool.query(
        `UPDATE \`food\` SET ${fields.join(', ')} WHERE \`id\` = ?`,
        vals,
      )
      if (!r.affectedRows) {
        res.status(404).json({ error: '未找到记录' })
        return
      }
      res.json({ ok: true })
    } catch (e) {
      if (e && e.code === 'ER_BAD_FIELD_ERROR') {
        res.status(503).json({ error: '请先执行 sql/case_diet_editor.sql 为 food 表增加 id 可写列（若缺 id 列）' })
        return
      }
      console.error('[PATCH /api/food/:id]', e)
      const msg = e instanceof Error ? e.message : String(e)
      res.status(500).json({ error: msg })
    }
  },
)

app.delete(
  '/api/food/:id',
  authMiddleware(),
  requireRoles(...dietEditorRoles),
  async (req, res) => {
    try {
      const id = Number(req.params.id)
      if (!Number.isInteger(id) || id < 1) {
        res.status(400).json({ error: '无效 id' })
        return
      }
      const [r] = await pool.query('DELETE FROM `food` WHERE `id` = ?', [id])
      if (!r.affectedRows) {
        res.status(404).json({ error: '未找到记录' })
        return
      }
      res.json({ ok: true })
    } catch (e) {
      console.error('[DELETE /api/food/:id]', e)
      const msg = e instanceof Error ? e.message : String(e)
      res.status(500).json({ error: msg })
    }
  },
)

app.post(
  '/api/food/:id/photo',
  authMiddleware(),
  requireRoles(...dietEditorRoles),
  uploadFoodPhoto.single('file'),
  async (req, res) => {
    try {
      const id = Number(req.params.id)
      if (!Number.isInteger(id) || id < 1) {
        res.status(400).json({ error: '无效 id' })
        return
      }
      if (!req.file?.filename) {
        res.status(400).json({ error: '请上传文件字段 file' })
        return
      }
      const publicPath = `/uploads/food-photo/${req.file.filename}`
      const [r] = await pool.query(
        'UPDATE `food` SET `photo_path` = ? WHERE `id` = ?',
        [publicPath, id],
      )
      if (!r.affectedRows) {
        res.status(404).json({ error: '未找到记录' })
        return
      }
      res.json({ ok: true, photo_path: publicPath })
    } catch (e) {
      console.error('[POST /api/food/:id/photo]', e)
      const msg = e instanceof Error ? e.message : String(e)
      res.status(500).json({ error: msg })
    }
  },
)

app.get('/api/case-diet-attachments', async (req, res) => {
  try {
    const raw = req.query.island_case
    const name =
      typeof raw === 'string' ? raw.trim() : Array.isArray(raw) ? String(raw[0] ?? '').trim() : ''
    if (!name) {
      res.status(400).json({ error: '缺少 island_case' })
      return
    }
    const [rows] = await pool.query(
      `SELECT id, island_case, kind, title, url, created_at
       FROM \`case_diet_attachment\`
       WHERE \`island_case\` = ?
       ORDER BY id DESC`,
      [name],
    )
    res.json({ schemaVersion: 1, attachments: rows })
  } catch (e) {
    if (e && e.code === 'ER_NO_SUCH_TABLE') {
      res.json({ schemaVersion: 1, attachments: [] })
      return
    }
    const msg = e instanceof Error ? e.message : String(e)
    res.status(500).json({ error: msg })
  }
})

app.post(
  '/api/case-diet-attachments',
  authMiddleware(),
  requireRoles(...dietEditorRoles),
  async (req, res) => {
    try {
      const { island_case, kind, title, url } = req.body ?? {}
      const name = typeof island_case === 'string' ? island_case.trim() : ''
      const k = kind === 'file' ? 'file' : 'link'
      const t = typeof title === 'string' ? title.trim().slice(0, 255) : null
      const u = typeof url === 'string' ? url.trim() : ''
      if (!name || !u) {
        res.status(400).json({ error: '缺少 island_case 或 url' })
        return
      }
      const [r] = await pool.query(
        `INSERT INTO \`case_diet_attachment\` (island_case, kind, title, url) VALUES (?, ?, ?, ?)`,
        [name, k, t, u],
      )
      res.json({ ok: true, id: r.insertId })
    } catch (e) {
      if (e && e.code === 'ER_NO_SUCH_TABLE') {
        res.status(503).json({
          error: '请先执行 sql/case_diet_editor.sql 创建 case_diet_attachment 表',
        })
        return
      }
      console.error('[POST /api/case-diet-attachments]', e)
      const msg = e instanceof Error ? e.message : String(e)
      res.status(500).json({ error: msg })
    }
  },
)

app.post(
  '/api/case-diet-attachments/upload',
  authMiddleware(),
  requireRoles(...dietEditorRoles),
  uploadCaseDietFile.single('file'),
  async (req, res) => {
    try {
      const name = typeof req.body?.island_case === 'string' ? req.body.island_case.trim() : ''
      const title =
        typeof req.body?.title === 'string' ? req.body.title.trim().slice(0, 255) : null
      if (!name) {
        res.status(400).json({ error: '缺少 island_case' })
        return
      }
      if (!req.file?.filename) {
        res.status(400).json({ error: '请上传文件字段 file' })
        return
      }
      const publicPath = `/uploads/case-diet/${req.file.filename}`
      const [r] = await pool.query(
        `INSERT INTO \`case_diet_attachment\` (island_case, kind, title, url) VALUES (?, 'file', ?, ?)`,
        [name, title, publicPath],
      )
      res.json({ ok: true, id: r.insertId, url: publicPath })
    } catch (e) {
      if (e && e.code === 'ER_NO_SUCH_TABLE') {
        res.status(503).json({
          error: '请先执行 sql/case_diet_editor.sql 创建 case_diet_attachment 表',
        })
        return
      }
      console.error('[POST /api/case-diet-attachments/upload]', e)
      const msg = e instanceof Error ? e.message : String(e)
      res.status(500).json({ error: msg })
    }
  },
)

app.delete(
  '/api/case-diet-attachments/:id',
  authMiddleware(),
  requireRoles(...dietEditorRoles),
  async (req, res) => {
    try {
      const id = Number(req.params.id)
      if (!Number.isInteger(id) || id < 1) {
        res.status(400).json({ error: '无效 id' })
        return
      }
      const [r] = await pool.query('DELETE FROM `case_diet_attachment` WHERE `id` = ?', [id])
      if (!r.affectedRows) {
        res.status(404).json({ error: '未找到记录' })
        return
      }
      res.json({ ok: true })
    } catch (e) {
      if (e && e.code === 'ER_NO_SUCH_TABLE') {
        res.status(503).json({ error: '表不存在' })
        return
      }
      console.error('[DELETE /api/case-diet-attachments/:id]', e)
      const msg = e instanceof Error ? e.message : String(e)
      res.status(500).json({ error: msg })
    }
  },
)

app.get('/api/building', async (req, res) => {
  try {
    const raw = req.query.island_case
    const name =
      typeof raw === 'string' ? raw.trim() : Array.isArray(raw) ? String(raw[0] ?? '').trim() : ''
    let rows = await fetchBuildingRowsForApi(pool)
    if (name) {
      rows = rows.filter((r) => String(r.island_case ?? '') === name)
    }
    res.json({ schemaVersion: 1, rows })
  } catch (e) {
    if (e && e.code === 'ER_NO_SUCH_TABLE') {
      res.json({ schemaVersion: 1, rows: [] })
      return
    }
    const msg = e instanceof Error ? e.message : String(e)
    res.status(500).json({ error: msg })
  }
})

/** 人生仪礼结构化归纳（ritual 表）；主表原文仍由个案接口的「人生仪礼」字段提供 */
app.get('/api/ritual', async (req, res) => {
  try {
    const raw = req.query.island_case
    const name =
      typeof raw === 'string' ? raw.trim() : Array.isArray(raw) ? String(raw[0] ?? '').trim() : ''
    let sql =
      'SELECT `island_case`, `preservation_level`, `central_surrounding_diff`, `ceremony_stages_json`, COALESCE(`updated_at`, `created_at`) AS ts FROM `ritual`'
    const params = []
    if (name) {
      sql += ' WHERE `island_case` = ?'
      params.push(name)
    }
    sql += ' ORDER BY `island_case` ASC'
    const [rows] = await pool.query(sql, params)
    const out = rows.map((r) => {
      let ceremony_stages = []
      const cj = r.ceremony_stages_json
      if (cj != null) {
        if (Array.isArray(cj)) ceremony_stages = cj
        else if (typeof cj === 'string') {
          try {
            const p = JSON.parse(cj)
            ceremony_stages = Array.isArray(p) ? p : []
          } catch {
            ceremony_stages = []
          }
        }
      }
      return {
        island_case: r.island_case,
        preservation_level: r.preservation_level ?? null,
        central_surrounding_diff: r.central_surrounding_diff ?? null,
        ceremony_stages,
        updated_at: r.ts,
      }
    })
    res.json({ schemaVersion: 1, rows: out })
  } catch (e) {
    if (e && e.code === 'ER_NO_SUCH_TABLE') {
      res.json({ schemaVersion: 1, rows: [] })
      return
    }
    const msg = e instanceof Error ? e.message : String(e)
    res.status(500).json({ error: msg })
  }
})

/** 宗教信仰结构化归纳（religion 表）；主表原文仍由个案接口的「宗教信仰」字段提供 */
app.get('/api/religion', async (req, res) => {
  try {
    const raw = req.query.island_case
    const name =
      typeof raw === 'string' ? raw.trim() : Array.isArray(raw) ? String(raw[0] ?? '').trim() : ''
    let sql =
      'SELECT `island_case`, `preservation_level`, `central_surrounding_diff`, `ceremony_stages_json`, COALESCE(`updated_at`, `created_at`) AS ts FROM `religion`'
    const params = []
    if (name) {
      sql += ' WHERE `island_case` = ?'
      params.push(name)
    }
    sql += ' ORDER BY `island_case` ASC'
    const [rows] = await pool.query(sql, params)
    const out = rows.map((r) => {
      let ceremony_stages = []
      const cj = r.ceremony_stages_json
      if (cj != null) {
        if (Array.isArray(cj)) ceremony_stages = cj
        else if (typeof cj === 'string') {
          try {
            const p = JSON.parse(cj)
            ceremony_stages = Array.isArray(p) ? p : []
          } catch {
            ceremony_stages = []
          }
        }
      }
      return {
        island_case: r.island_case,
        preservation_level: r.preservation_level ?? null,
        central_surrounding_diff: r.central_surrounding_diff ?? null,
        ceremony_stages,
        updated_at: r.ts,
      }
    })
    res.json({ schemaVersion: 1, rows: out })
  } catch (e) {
    if (e && e.code === 'ER_NO_SUCH_TABLE') {
      res.json({ schemaVersion: 1, rows: [] })
      return
    }
    const msg = e instanceof Error ? e.message : String(e)
    res.status(500).json({ error: msg })
  }
})

/** 艺术文化结构化归纳（art 表）；主表原文仍由个案接口的「艺术」字段提供 */
app.get('/api/art', async (req, res) => {
  try {
    const raw = req.query.island_case
    const name =
      typeof raw === 'string' ? raw.trim() : Array.isArray(raw) ? String(raw[0] ?? '').trim() : ''
    let sql =
      'SELECT `island_case`, `ich_items_json`, `art_forms_json`, `migration_origin_tags_json`, `case_highlights`, COALESCE(`updated_at`, `created_at`) AS ts FROM `art`'
    const params = []
    if (name) {
      sql += ' WHERE `island_case` = ?'
      params.push(name)
    }
    sql += ' ORDER BY `island_case` ASC'
    const [rows] = await pool.query(sql, params)
    const parseJson = (cj, fallback) => {
      if (cj == null) return fallback
      if (Array.isArray(cj)) return cj
      if (typeof cj === 'string') {
        try {
          const p = JSON.parse(cj)
          return Array.isArray(p) ? p : fallback
        } catch {
          return fallback
        }
      }
      return fallback
    }
    const out = rows.map((r) => ({
      island_case: r.island_case,
      ich_items: parseJson(r.ich_items_json, []),
      art_forms: parseJson(r.art_forms_json, []),
      migration_origin_tags: parseJson(r.migration_origin_tags_json, []),
      case_highlights: r.case_highlights ?? null,
      updated_at: r.ts,
    }))
    res.json({ schemaVersion: 1, rows: out })
  } catch (e) {
    if (e && e.code === 'ER_NO_SUCH_TABLE') {
      res.json({ schemaVersion: 1, rows: [] })
      return
    }
    const msg = e instanceof Error ? e.message : String(e)
    res.status(500).json({ error: msg })
  }
})

/** 统一资源表：可按个案与子类筛选（如建筑文化 + link/file） */
app.get('/api/resources', async (req, res) => {
  try {
    const rawIc = req.query.island_case
    const island_case =
      typeof rawIc === 'string'
        ? rawIc.trim()
        : Array.isArray(rawIc)
          ? String(rawIc[0] ?? '').trim()
          : ''
    const rawSub = req.query.subcategory
    const subcategory =
      typeof rawSub === 'string'
        ? rawSub.trim()
        : Array.isArray(rawSub)
          ? String(rawSub[0] ?? '').trim()
          : ''
    if (!island_case) {
      res.status(400).json({ error: '缺少 island_case' })
      return
    }
    let sql = `SELECT id, island_case, category, subcategory, title, url, resource_type, created_at
      FROM \`resources\` WHERE \`island_case\` = ?`
    const params = [island_case]
    if (subcategory) {
      sql += ` AND \`subcategory\` = ?`
      params.push(subcategory)
    }
    sql += ` ORDER BY \`id\` ASC`
    const [rows] = await pool.query(sql, params)
    res.json({ schemaVersion: 1, rows })
  } catch (e) {
    if (e && e.code === 'ER_NO_SUCH_TABLE') {
      res.json({ schemaVersion: 1, rows: [] })
      return
    }
    const msg = e instanceof Error ? e.message : String(e)
    res.status(500).json({ error: msg })
  }
})

/** DeepSeek：从纯文本抽取外链与标题，供人工确认后写入 resources */
app.post(
  '/api/resources/parse-text',
  authMiddleware(),
  requireRoles(...dietEditorRoles),
  async (req, res) => {
    try {
      const b = req.body ?? {}
      const text = typeof b.text === 'string' ? b.text : ''
      const out = await deepseekExtractResourceLinks(text)
      res.json({ schemaVersion: 1, ...out })
    } catch (e) {
      const code = e && typeof e === 'object' && 'code' in e ? String(e.code) : ''
      if (code === 'MISSING_DEEPSEEK_KEY') {
        res.status(503).json({ error: '未配置 DEEPSEEK_API_KEY，无法解析文本' })
        return
      }
      if (code === 'BAD_INPUT') {
        res.status(400).json({ error: e instanceof Error ? e.message : '文本为空' })
        return
      }
      if (
        code === 'DEEPSEEK_HTTP' ||
        code === 'DEEPSEEK_PARSE' ||
        code === 'DEEPSEEK_EMPTY' ||
        code === 'DEEPSEEK_JSON'
      ) {
        res.status(502).json({ error: e instanceof Error ? e.message : String(e) })
        return
      }
      console.error('[POST /api/resources/parse-text]', e)
      const msg = e instanceof Error ? e.message : String(e)
      res.status(500).json({ error: msg })
    }
  },
)

/** 写入 resources 表：各大类均可带子类；缺省子类为建筑文化；外链 resource_type=link，附件 file（body 可用 type 同义） */
app.post(
  '/api/resources',
  authMiddleware(),
  requireRoles(...dietEditorRoles),
  async (req, res) => {
    try {
      const b = req.body ?? {}
      const island_case =
        typeof b.island_case === 'string' ? b.island_case.trim() : ''
      const urlRaw = typeof b.url === 'string' ? b.url.trim() : ''
      const category =
        typeof b.category === 'string' && b.category.trim() ?
          b.category.trim().slice(0, 50)
        : '资讯报道'
      const subRaw = typeof b.subcategory === 'string' ? b.subcategory.trim() : ''
      const subcategory = (subRaw ? subRaw.slice(0, 50) : null) || '建筑文化'
      let title =
        typeof b.title === 'string' ? b.title.trim().slice(0, 255) : ''
      if (!title) title = urlRaw ? urlRaw.slice(0, 255) : '资源'
      const rt = b.resource_type ?? b.type
      const resource_type = rt === 'file' ? 'file' : 'link'
      if (!island_case || !urlRaw) {
        res.status(400).json({ error: '缺少 island_case 或 url' })
        return
      }
      const [r] = await pool.query(
        `INSERT INTO \`resources\` (island_case, category, subcategory, title, url, resource_type)
         VALUES (?, ?, ?, ?, ?, ?)`,
        [island_case, category, subcategory, title, urlRaw, resource_type],
      )
      res.json({ ok: true, id: r.insertId })
    } catch (e) {
      if (e && e.code === 'ER_NO_SUCH_TABLE') {
        res.status(503).json({ error: '请先执行 sql/resources.sql 创建 resources 表' })
        return
      }
      console.error('[POST /api/resources]', e)
      const msg = e instanceof Error ? e.message : String(e)
      res.status(500).json({ error: msg })
    }
  },
)

/** 上传附件 → resources：resource_type 固定为 file；缺省子类为建筑文化 */
app.post(
  '/api/resources/upload',
  authMiddleware(),
  requireRoles(...dietEditorRoles),
  uploadBuildingFile.single('file'),
  async (req, res) => {
    try {
      const caseName =
        typeof req.body?.island_case === 'string' ? req.body.island_case.trim() : ''
      let title =
        typeof req.body?.title === 'string' ? req.body.title.trim().slice(0, 255) : ''
      const category =
        typeof req.body?.category === 'string' && req.body.category.trim() ?
          req.body.category.trim().slice(0, 50)
        : '资讯报道'
      const subRaw =
        typeof req.body?.subcategory === 'string' ? req.body.subcategory.trim() : ''
      const subcategory = (subRaw ? subRaw.slice(0, 50) : null) || '建筑文化'
      if (!caseName) {
        res.status(400).json({ error: '缺少 island_case' })
        return
      }
      if (!req.file?.filename) {
        res.status(400).json({ error: '请上传文件字段 file' })
        return
      }
      const publicPath = `/uploads/building/${req.file.filename}`
      if (!title) {
        const orig = typeof req.file.originalname === 'string' ? req.file.originalname : ''
        title = orig ? orig.slice(0, 255) : '附件'
      }
      const [r] = await pool.query(
        `INSERT INTO \`resources\` (island_case, category, subcategory, title, url, resource_type)
         VALUES (?, ?, ?, ?, ?, 'file')`,
        [caseName, category, subcategory, title, publicPath],
      )
      res.json({ ok: true, id: r.insertId, url: publicPath })
    } catch (e) {
      if (e && e.code === 'ER_NO_SUCH_TABLE') {
        res.status(503).json({ error: '请先执行 sql/resources.sql 创建 resources 表' })
        return
      }
      console.error('[POST /api/resources/upload]', e)
      const msg = e instanceof Error ? e.message : String(e)
      res.status(500).json({ error: msg })
    }
  },
)

app.delete(
  '/api/resources/:id',
  authMiddleware(),
  requireRoles(...dietEditorRoles),
  async (req, res) => {
    try {
      const id = Number(req.params.id)
      if (!Number.isInteger(id) || id < 1) {
        res.status(400).json({ error: '无效 id' })
        return
      }
      const [r] = await pool.query('DELETE FROM `resources` WHERE `id` = ?', [id])
      if (!r.affectedRows) {
        res.status(404).json({ error: '未找到记录' })
        return
      }
      res.json({ ok: true })
    } catch (e) {
      if (e && e.code === 'ER_NO_SUCH_TABLE') {
        res.status(503).json({ error: '表不存在' })
        return
      }
      console.error('[DELETE /api/resources/:id]', e)
      const msg = e instanceof Error ? e.message : String(e)
      res.status(500).json({ error: msg })
    }
  },
)

app.post(
  '/api/building',
  authMiddleware(),
  requireRoles(...dietEditorRoles),
  async (req, res) => {
    try {
      const b = req.body ?? {}
      const {
        island_case,
        type: typeField,
        kind,
        title,
        url,
        resource_id,
      } = b
      const caseName = typeof island_case === 'string' ? island_case.trim() : ''
      const typeRaw = typeField ?? kind
      const k = typeRaw === 'file' ? 'file' : 'link'
      let t = typeof title === 'string' ? title.trim().slice(0, 255) : null
      let u = typeof url === 'string' ? url.trim() : ''
      const ridRaw = resource_id
      let rid =
        typeof ridRaw === 'number' && Number.isInteger(ridRaw) && ridRaw > 0
          ? ridRaw
          : typeof ridRaw === 'string' && /^\d+$/.test(ridRaw.trim())
            ? Number(ridRaw.trim())
            : null
      if (rid != null) {
        const [rs] = await pool.query('SELECT title, url FROM `resources` WHERE `id` = ?', [rid])
        if (!rs.length) {
          res.status(400).json({ error: 'resource_id 在 resources 中不存在' })
          return
        }
        if (!u) u = String(rs[0].url ?? '').trim()
        if (t == null && rs[0].title) t = String(rs[0].title).trim().slice(0, 255)
      }
      if (!caseName || !u) {
        res.status(400).json({ error: '缺少 island_case 或 url（也可只填 resource_id，由 resources 补全 url）' })
        return
      }
      const [r] = await pool.query(
        `INSERT INTO \`building_attachment\` (
          island_case, resource_id, \`type\`, title, url
        ) VALUES (?, ?, ?, ?, ?)`,
        [caseName, rid, k, t, u],
      )
      res.json({ ok: true, id: r.insertId })
    } catch (e) {
      if (e && e.code === 'ER_NO_SUCH_TABLE') {
        res.status(503).json({
          error: '请先执行 sql/building.sql 创建 building / building_attachment 表',
        })
        return
      }
      console.error('[POST /api/building]', e)
      const msg = e instanceof Error ? e.message : String(e)
      res.status(500).json({ error: msg })
    }
  },
)

app.post(
  '/api/building/upload',
  authMiddleware(),
  requireRoles(...dietEditorRoles),
  uploadBuildingFile.single('file'),
  async (req, res) => {
    try {
      const caseName =
        typeof req.body?.island_case === 'string' ? req.body.island_case.trim() : ''
      let title =
        typeof req.body?.title === 'string' ? req.body.title.trim().slice(0, 255) : ''
      const intoRaw =
        typeof req.body?.into === 'string' ? req.body.into.trim().toLowerCase() : ''
      /** 与 POST /api/resources/upload 一致：写入 resources 表（兼容仅升级前端、未注册新路由的旧进程） */
      const intoResources = intoRaw === 'resources'
      if (!caseName) {
        res.status(400).json({ error: '缺少 island_case' })
        return
      }
      if (!req.file?.filename) {
        res.status(400).json({ error: '请上传文件字段 file' })
        return
      }
      const publicPath = `/uploads/building/${req.file.filename}`
      if (intoResources) {
        const category =
          typeof req.body?.category === 'string' && req.body.category.trim() ?
            req.body.category.trim().slice(0, 50)
          : '资讯报道'
        const subRaw =
          typeof req.body?.subcategory === 'string' ? req.body.subcategory.trim() : ''
        const subcategory = (subRaw ? subRaw.slice(0, 50) : null) || '建筑文化'
        if (!title) {
          const orig = typeof req.file.originalname === 'string' ? req.file.originalname : ''
          title = orig ? orig.slice(0, 255) : '附件'
        }
        const [r] = await pool.query(
          `INSERT INTO \`resources\` (island_case, category, subcategory, title, url, resource_type)
           VALUES (?, ?, ?, ?, ?, 'file')`,
          [caseName, category, subcategory, title, publicPath],
        )
        res.json({ ok: true, id: r.insertId, url: publicPath })
        return
      }
      let titleAttach = title || null
      if (!titleAttach) {
        const orig = typeof req.file.originalname === 'string' ? req.file.originalname : ''
        titleAttach = orig ? orig.slice(0, 255) : null
      }
      const [r] = await pool.query(
        `INSERT INTO \`building_attachment\` (island_case, \`type\`, title, url) VALUES (?, 'file', ?, ?)`,
        [caseName, titleAttach, publicPath],
      )
      res.json({ ok: true, id: r.insertId, url: publicPath })
    } catch (e) {
      if (e && e.code === 'ER_NO_SUCH_TABLE') {
        const intoRaw =
          typeof req.body?.into === 'string' ? req.body.into.trim().toLowerCase() : ''
        if (intoRaw === 'resources') {
          res.status(503).json({ error: '请先执行 sql/resources.sql 创建 resources 表' })
          return
        }
        res.status(503).json({
          error: '请先执行 sql/building.sql 创建 building / building_attachment 表',
        })
        return
      }
      console.error('[POST /api/building/upload]', e)
      const msg = e instanceof Error ? e.message : String(e)
      res.status(500).json({ error: msg })
    }
  },
)

app.delete(
  '/api/building/:id',
  authMiddleware(),
  requireRoles(...dietEditorRoles),
  async (req, res) => {
    try {
      const id = Number(req.params.id)
      if (!Number.isInteger(id) || id < 1) {
        res.status(400).json({ error: '无效 id（仅可删除 building_attachment 中的附件行）' })
        return
      }
      const [r] = await pool.query('DELETE FROM `building_attachment` WHERE `id` = ?', [id])
      if (!r.affectedRows) {
        res.status(404).json({ error: '未找到记录' })
        return
      }
      res.json({ ok: true })
    } catch (e) {
      if (e && e.code === 'ER_NO_SUCH_TABLE') {
        res.status(503).json({ error: '表不存在' })
        return
      }
      console.error('[DELETE /api/building/:id]', e)
      const msg = e instanceof Error ? e.message : String(e)
      res.status(500).json({ error: msg })
    }
  },
)

app.patch(
  '/api/building/:id',
  authMiddleware(),
  requireRoles(...dietEditorRoles),
  async (req, res) => {
    try {
      const id = Number(req.params.id)
      if (!Number.isInteger(id) || id < 1) {
        res.status(400).json({ error: '无效 id（维度数据请通过建筑分析面板写入 building 窄表）' })
        return
      }
      const b = req.body ?? {}
      const fieldNames = ['title']
      const sets = []
      const vals = []
      for (const f of fieldNames) {
        if (!Object.prototype.hasOwnProperty.call(b, f)) continue
        const raw = b[f]
        let v = null
        if (typeof raw === 'string') {
          const t = raw.trim()
          if (f === 'title') {
            v = t.slice(0, 255) || null
          }
        }
        sets.push(`\`${f}\` = ?`)
        vals.push(v)
      }
      if (!sets.length) {
        res.status(400).json({ error: '无有效字段' })
        return
      }
      vals.push(id)
      const [r] = await pool.query(
        `UPDATE \`building_attachment\` SET ${sets.join(', ')} WHERE id = ?`,
        vals,
      )
      if (!r.affectedRows) {
        res.status(404).json({ error: '未找到记录' })
        return
      }
      res.json({ ok: true })
    } catch (e) {
      if (e && e.code === 'ER_NO_SUCH_TABLE') {
        res.status(503).json({ error: '表不存在' })
        return
      }
      console.error('[PATCH /api/building/:id]', e)
      const msg = e instanceof Error ? e.message : String(e)
      res.status(500).json({ error: msg })
    }
  },
)

app.get('/api/locations', async (_req, res) => {
  try {
    await ensureLocationSynced(pool, MYSQL_DATABASE)
    const [rows] = await pool.query(
      `SELECT island_case, migration_type, location_text, province, prefecture_city,
              center_lng, center_lat, uncertainty_km,
              bbox_west, bbox_south, bbox_east, bbox_north,
              extent_summary, parse_method,
              admin_shadow_name, admin_shadow_level, boundary_geojson,
              sort_order
       FROM \`location\`
       ORDER BY sort_order ASC, id ASC`,
    )
    res.json({ schemaVersion: 1, locations: rows })
  } catch (e) {
    const code = e && e.code
    if (code === 'ER_NO_SUCH_TABLE') {
      res.json({ schemaVersion: 1, locations: [] })
      return
    }
    const msg = e instanceof Error ? e.message : String(e)
    res.status(500).json({ error: msg })
  }
})

const handleExportCaseLibrary = async (req, res, mode) => {
  try {
    const out = await buildCaseLibraryExportWorkbook(pool, MYSQL_DATABASE, {
      ...(req.body ?? {}),
      mode,
    })
    res.setHeader('Content-Type', out.mime)
    res.setHeader('Content-Disposition', `attachment; filename*=UTF-8''${encodeURIComponent(out.filename)}`)
    res.send(out.buffer)
  } catch (e) {
    if (e?.code === 'BAD_INPUT') {
      res.status(400).json({ error: e.message })
      return
    }
    res.status(500).json({ error: e instanceof Error ? e.message : String(e) })
  }
}

app.post('/api/export/byCases', (req, res) => handleExportCaseLibrary(req, res, 'by-cases'))
app.post('/export/byCases', (req, res) => handleExportCaseLibrary(req, res, 'by-cases'))
app.post('/api/export/byModules', (req, res) => handleExportCaseLibrary(req, res, 'by-modules'))
app.post('/export/byModules', (req, res) => handleExportCaseLibrary(req, res, 'by-modules'))

/** 未匹配的 /api/* 返回 JSON，便于区分「路由不存在」与业务 404 */
app.use('/api', (req, res) => {
  res.status(404).json({
    error: '接口不存在',
    method: req.method,
    path: req.originalUrl ?? req.url,
    hint:
      '请确认后端已重启且为当前仓库版本；DeepSeek 相关：饮食 POST /api/island-cases/diet/ai-preview 与 ai-save；建筑 POST /api/island-cases/architecture/ai-preview 与 ai-save；人生仪礼 POST /api/island-cases/life-ritual/ai-preview 与 ai-save；宗教信仰 POST /api/island-cases/religious-belief/ai-preview 与 ai-save；艺术文化 POST /api/island-cases/art-culture/ai-preview 与 ai-save。',
  })
})

const server = app.listen(PORT, () => {
  console.log(
    `[island-cases-api] http://127.0.0.1:${PORT}  database=${MYSQL_DATABASE}`,
  )
  console.log(
    '[island-cases-api] 前端请使用 npm run dev（同时启动本 API 与 Vite），或另开终端 npm run server + npm run dev:client；勿只开 Vite 却未启动本服务。',
  )
  const syncDerivedAll = process.env.SYNC_DERIVED_TABLES_ON_BOOT === '1'
  const syncTimeOnBoot =
    syncDerivedAll || process.env.SYNC_TIME_ON_BOOT === '1'
  if (syncTimeOnBoot) {
    syncTimeFromHan(pool, MYSQL_DATABASE)
      .then((r) => {
        if (r.ok) {
          console.log(`[island-cases-api] 启动同步 time 表：${r.rowCount} 条。`)
        } else if (r.reason === 'NO_TIME_TABLE') {
          console.warn(
            '[island-cases-api] 跳过 time 同步：表不存在，请执行 sql/time.sql',
          )
        }
      })
      .catch((e) => {
        console.warn('[island-cases-api] 启动同步 time 表失败:', e && e.message)
      })
  }
  const syncFoodOnBoot =
    syncDerivedAll || process.env.SYNC_FOOD_ON_BOOT === '1'
  if (syncFoodOnBoot) {
    syncFoodFromCases(pool, MYSQL_DATABASE)
      .then((r) => {
        if (r.ok) {
          console.log(`[island-cases-api] 启动同步 food 表：${r.rowCount} 条。`)
        } else if (r.reason === 'NO_FOOD_TABLE') {
          console.warn(
            '[island-cases-api] 跳过 food 同步：表不存在，请执行 sql/food.sql',
          )
        } else if (r.reason === 'NO_CASE_PAYLOAD') {
          console.warn(
            '[island-cases-api] 跳过 food 同步：无法加载个案',
            r.message ?? '',
          )
        }
      })
      .catch((e) => {
        console.warn('[island-cases-api] 启动同步 food 表失败:', e && e.message)
      })
  }
  const syncLocationOnBoot =
    syncDerivedAll || process.env.SYNC_LOCATION_ON_BOOT === '1'
  if (syncLocationOnBoot) {
    syncLocationRows(pool, MYSQL_DATABASE)
      .then(({ caseCount, rowCount }) => {
        console.log(
          `[island-cases-api] 启动同步 location 表：${rowCount} 条（${caseCount} 个案）。${
            syncDerivedAll ? '（SYNC_DERIVED_TABLES_ON_BOOT）' : '（SYNC_LOCATION_ON_BOOT）'
          }`,
        )
      })
      .catch((e) => {
        console.warn(
          '[island-cases-api] 启动同步 location 表失败:',
          e && e.message,
        )
      })
  }
  pool
    .query('SELECT 1 FROM analytics_user LIMIT 1')
    .then(() => {
      console.log('[island-cases-api] 表 analytics_user 可用，登录模块正常')
    })
    .catch((e) => {
      const code = e && e.code
      if (code === 'ER_ACCESS_DENIED_ERROR') {
        console.warn(
          '[island-cases-api] MySQL 拒绝连接：请检查 MYSQL_USER、MYSQL_PASSWORD（在项目根目录复制 .env.example 为 .env 并填写正确密码）。',
        )
        return
      }
      console.warn(
        '[island-cases-api] 登录将失败：',
        code || e.message,
        `→ 请在库「${MYSQL_DATABASE}」执行 sql/analytics_auth_users.sql`,
      )
    })
})

server.on('error', (err) => {
  if (err.code === 'EADDRINUSE') {
    console.error(
      `[island-cases-api] 端口 ${PORT} 已被占用。请结束占用该端口的进程，或在项目根目录 .env 中设置 API_PORT=3002（需与 vite 代理端口一致）。`,
    )
  } else {
    console.error('[island-cases-api] 监听端口失败:', err)
  }
  process.exit(1)
})
