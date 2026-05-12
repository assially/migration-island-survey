/**
 * 从 han_immigrant_island 的 historical_context 切分时段、抽取年份；
 * geographic_location 作为个案定居地锚点参与地理列与地图终点。
 * 朝代 → 公元区间按产品约定：宋 960–1279，元 1271–1368，明 1368–1644，清 1636–1912，近代 1840–1949；
 * 「新中国成立初期」等表述起点暂定为 1949 年（结束年仍依原文数字或「至今」等推断）。
 */

/** @typedef {{ start: number, end: number }} YearRange */

/** @type {Record<string, YearRange>} */
export const DYNASTY_YEAR_RANGE = {
  宋: { start: 960, end: 1279 },
  北宋: { start: 960, end: 1127 },
  南宋: { start: 1127, end: 1279 },
  元: { start: 1271, end: 1368 },
  明: { start: 1368, end: 1644 },
  清: { start: 1636, end: 1912 },
  近代: { start: 1840, end: 1949 },
  民国: { start: 1912, end: 1949 },
}

/** 叙事中常见地名 → WGS84 近似中心（示意迁移动效，非精确历史坐标）；长名称优先匹配 */
export const PLACE_COORDS = [
  ['应天府', [32.06, 118.78]],
  ['安徽凤阳', [32.87, 117.53]],
  ['凤阳府', [32.87, 117.53]],
  ['江南九省', [31.23, 121.47]],
  ['三江侗族自治县', [25.783, 109.604]],
  ['三江侗族', [25.783, 109.604]],
  ['丹洲古城', [25.469, 109.598]],
  ['程阳风雨桥', [25.898, 109.642]],
  ['程阳桥', [25.898, 109.642]],
  ['程阳', [25.898, 109.642]],
  ['古宜镇', [25.784, 109.605]],
  ['丹洲镇', [25.469, 109.598]],
  ['程村乡', [25.735, 109.582]],
  ['老堡乡', [25.628, 109.698]],
  ['浔江', [25.775, 109.598]],
  ['榕江', [25.715, 109.528]],
  ['苗江', [25.815, 109.685]],
  ['怀远县', [25.783, 109.604]],
  ['南京', [32.06, 118.78]],
  ['凤阳', [32.87, 117.53]],
  ['湖广', [30.59, 114.31]],
  ['漳泉', [24.51, 117.65]],
  ['长乐县', [25.96, 119.5]],
  ['宝庆府', [27.24, 111.47]],
  ['巴县', [29.56, 106.55]],
  ['腾越', [25.02, 98.5]],
  ['五开卫', [26.68, 109.2]],
  ['九龙县', [29.0, 101.5]],
  ['江南', [31.23, 121.47]],
  ['莆田', [25.43, 119.01]],
  ['长乐', [25.96, 119.5]],
  ['邵阳', [27.24, 111.47]],
  ['临安', [23.63, 102.83]],
  ['黔中', [26.57, 106.71]],
  ['怀化', [27.58, 109.96]],
  ['辰溪', [28.01, 110.18]],
  ['江西', [27.67, 115.86]],
  ['福建', [26.08, 119.3]],
  ['广东', [23.13, 113.26]],
  ['四川', [30.67, 104.06]],
  ['重庆', [29.56, 106.55]],
  ['荣昌', [29.41, 105.59]],
  ['云南', [25.04, 102.71]],
  ['腾冲', [25.02, 98.5]],
  ['建水', [23.63, 102.83]],
  ['个旧', [23.36, 103.16]],
  ['贵州', [26.57, 106.71]],
  ['安顺', [26.25, 105.93]],
  ['锦屏', [26.68, 109.2]],
  ['隆里', [26.68, 109.2]],
  ['湖南', [28.23, 112.98]],
  ['广西', [22.82, 108.32]],
  ['柳州', [24.33, 109.43]],
  ['三江', [25.783, 109.604]],
  ['怀远', [25.783, 109.604]],
  ['六甲', [25.783, 109.604]],
  ['海南', [19.26, 109.53]],
  ['昌化', [19.3, 109.05]],
  ['凉山', [27.88, 102.27]],
  ['木里', [27.93, 101.28]],
  ['冕宁', [28.28, 102.17]],
  ['盐源', [27.43, 101.51]],
  ['西昌', [27.89, 102.27]],
  ['中原', [34.75, 113.65]],
  ['北京', [39.9, 116.4]],
  ['天津', [39.13, 117.2]],
  ['河南', [34.75, 113.65]],
  ['河北', [38.04, 114.51]],
  ['湖北', [30.59, 114.31]],
  ['浙江', [30.27, 120.15]],
  ['江苏', [32.06, 118.78]],
  ['安徽', [31.86, 117.27]],
  ['山西', [37.87, 112.55]],
  ['陕西', [34.27, 108.95]],
  ['山东', [36.67, 117.0]],
  ['缅甸', [21.92, 95.96]],
  ['滇越', [22.5, 103.9]],
  ['黔东南', [26.58, 107.98]],
  ['黎平', [26.23, 109.14]],
]

/** 长名称优先，避免「广西」吞掉「三江侗族自治县」等 */
function sortedPlaceEntries() {
  return [...PLACE_COORDS].sort((a, b) => b[0].length - a[0].length)
}

let _sortedPlaces = null
function getSortedPlaces() {
  if (!_sortedPlaces) _sortedPlaces = sortedPlaceEntries()
  return _sortedPlaces
}

/**
 * 按在文本中首次出现顺序列出匹配地名（去重）
 * @param {string} segment
 * @returns {string[]}
 */
export function orderedPlaceHintsInText(segment) {
  const s = segment
  const used = new Set()
  const hits = []
  let pos = 0
  while (pos < s.length) {
    let found = null
    let foundIdx = -1
    for (const [name] of getSortedPlaces()) {
      if (used.has(name)) continue
      const i = s.indexOf(name, pos)
      if (i >= 0 && (foundIdx < 0 || i < foundIdx)) {
        found = name
        foundIdx = i
      }
    }
    if (found == null) break
    used.add(found)
    hits.push(found)
    pos = foundIdx + found.length
  }
  return hits
}

/**
 * @param {string} chunk
 * @returns {{ lat: number, lng: number } | null}
 */
function coordsFromPlaceChunk(chunk) {
  const hints = orderedPlaceHintsInText(chunk)
  if (hints.length === 0) return null
  const map = new Map(PLACE_COORDS)
  const coordsList = hints.map((h) => map.get(h)).filter(Boolean)
  if (coordsList.length === 0) return null
  if (coordsList.length === 1) {
    const [lat, lng] = coordsList[0]
    return { lat, lng }
  }
  let lat = 0
  let lng = 0
  const n = Math.min(3, coordsList.length)
  for (let i = 0; i < n; i++) {
    lat += coordsList[i][0]
    lng += coordsList[i][1]
  }
  return { lat: lat / n, lng: lng / n }
}

/**
 * 迁徙来源子串：从「从」到「屯守/戍守/县境」之前，避免把「怀远（今三江）」算进来源省平均坐标
 * @param {string} segment
 * @returns {string | null}
 */
function migrationSourceChunk(segment) {
  const iFrom = segment.indexOf('从')
  if (iFrom >= 0) {
    const rest = segment.slice(iFrom)
    const m = /屯守|戍守|驻守|入驻|迁至|迁入|县境|州境|府境/.exec(rest)
    const len = m ? m.index : Math.min(rest.length, 90)
    return rest.slice(0, len)
  }
  const iDiao = segment.search(/调集|征调|遣/)
  if (iDiao < 0) return null
  const tail = segment.slice(iDiao, iDiao + 110)
  const m2 = /屯守|戍守|今|[。；]/.exec(tail)
  return m2 ? tail.slice(0, m2.index) : tail
}

function normalizeText(s) {
  return (s ?? '')
    .replace(/\r\n/g, '\n')
    .replace(/０/g, '0')
    .replace(/１/g, '1')
    .replace(/２/g, '2')
    .replace(/３/g, '3')
    .replace(/４/g, '4')
    .replace(/５/g, '5')
    .replace(/６/g, '6')
    .replace(/７/g, '7')
    .replace(/８/g, '8')
    .replace(/９/g, '9')
    .trim()
}

/**
 * @param {string} text
 * @returns {string[]}
 */
export function splitHistoricalSegments(text) {
  const normalized = normalizeText(text)
  if (!normalized) return []

  if (/[一二三四五六七八九十百千]+[、．.]/.test(normalized)) {
    const parts = normalized
      .split(/(?=[一二三四五六七八九十百千]+[、．.])/)
      .map((s) => s.trim())
      .filter(Boolean)
    if (parts.length > 1) return parts
  }

  if (/\d+[\.、．]\s*/.test(normalized)) {
    const parts = normalized
      .split(/(?=\d+[\.、．]\s*)/)
      .map((s) => s.trim())
      .filter(Boolean)
    if (parts.length > 1) return parts
  }

  const bySemi = normalized.split(/[；;]\s*/).map((s) => s.trim()).filter(Boolean)
  if (bySemi.length > 1) return bySemi

  return [normalized]
}

/**
 * @param {string} segment
 * @returns {number[]}
 */
function collectYears(segment) {
  const years = []
  const re = /(^|\D)(1[0-9]{3}|20[0-9]{2})(?=\D|$)/g
  let m
  while ((m = re.exec(segment)) !== null) {
    const y = parseInt(m[2], 10)
    if (y >= 618 && y <= 2100) years.push(y)
  }
  return years
}

/**
 * @param {string} segment
 * @returns {{ min: number, max: number } | null}
 */
function explicitRangeInParens(segment) {
  const re =
    /[（(]\s*(\d{3,4})\s*[—\-~～到至]\s*(\d{3,4})\s*年?\s*[）)]/g
  let best = null
  let m
  while ((m = re.exec(segment)) !== null) {
    const a = parseInt(m[1], 10)
    const b = parseInt(m[2], 10)
    if (a < 618 || b > 2100) continue
    const lo = Math.min(a, b)
    const hi = Math.max(a, b)
    if (!best || hi - lo > best.max - best.min) best = { min: lo, max: hi }
  }
  return best
}

/**
 * @param {string} segment
 * @returns {string | null}
 */
function matchDynastyKey(segment) {
  if (/新中国成立初期|新中国建立初期|建国初期/.test(segment)) return '新中国初期'
  if (/新中国成立后|中华人民共和国|改革开放|现今|至今|当代|新时代/.test(segment))
    return '现代延续'
  if (/\b近代\b|近现代/.test(segment)) return '近代'
  if (/民国时期|民国年间|民国/.test(segment)) return '民国'
  if (/明清时期|明清/.test(segment)) return '明清'
  if (/清代|清朝|清廷|顺治|康熙|雍正|乾隆|嘉庆|道光|咸丰|同治|光绪|宣统/.test(segment))
    return '清'
  if (
    /明代|明朝|明初|明中叶|明末|洪武|永乐|宣德|正统|景泰|天顺|成化|弘治|正德|嘉靖|隆庆|万历|泰昌|天启|崇祯|明洪武|明万历/.test(
      segment,
    )
  )
    return '明'
  if (/元代|元朝|元初|元末/.test(segment)) return '元'
  if (/南宋|北宋|宋代|宋朝/.test(segment)) return '宋'
  return null
}

/**
 * @param {string} key
 * @returns {YearRange | null}
 */
function rangeForDynastyKey(key) {
  /** 叙事「新中国成立初期」无具体年份时：仅暂定起点 1949，不臆测结束年 */
  if (key === '新中国初期') return { start: 1949, end: null }
  if (key === '现代延续') return { start: 1949, end: new Date().getFullYear() }
  if (key === '明清') return { start: DYNASTY_YEAR_RANGE.明.start, end: DYNASTY_YEAR_RANGE.清.end }
  if (key && DYNASTY_YEAR_RANGE[key]) return DYNASTY_YEAR_RANGE[key]
  return null
}

/**
 * @param {string} segment
 * @returns {{ startYear: number | null, endYear: number | null, openEnd: boolean, dynastyLabel: string | null }}
 */
export function extractTimeFields(segment) {
  const openEnd = /至今|迄今|当前|现今|新中国以来|新中国成立后|当代|新时代|改革开放时期至今/.test(
    segment,
  )
  const rng = explicitRangeInParens(segment)
  const years = collectYears(segment)

  let startYear = null
  let endYear = null
  let dynastyLabel = null

  if (rng) {
    startYear = rng.min
    endYear = openEnd ? null : rng.max
  } else if (years.length > 0) {
    startYear = Math.min(...years)
    endYear = openEnd ? null : Math.max(...years)
  }

  const dKey = matchDynastyKey(segment)
  if (dKey === '现代延续') {
    dynastyLabel = '当代'
    if (startYear == null) startYear = 1949
    return { startYear, endYear: null, openEnd: true, dynastyLabel }
  }

  if (dKey && dKey !== '明清') {
    const map = {
      宋: '宋',
      元: '元',
      明: '明',
      清: '清',
      近代: '近代',
      民国: '民国',
      新中国初期: '新中国初期',
    }
    dynastyLabel = map[dKey] ?? dKey
  } else if (dKey === '明清') {
    dynastyLabel = '明清'
  }

  if (startYear == null || endYear == null) {
    const dr = dKey ? rangeForDynastyKey(dKey === '宋' ? '宋' : dKey) : null
    if (dr) {
      if (startYear == null) startYear = dr.start
      if (endYear == null && !openEnd && dr.end != null) endYear = dr.end
    }
  }

  if (openEnd && endYear != null) endYear = null

  return {
    startYear,
    endYear,
    openEnd,
    dynastyLabel,
  }
}

/**
 * @param {string} segment
 * @param {string} anchorGeo
 * @returns {string}
 */
export function buildGeographicLine(segment, anchorGeo) {
  const uniq = orderedPlaceHintsInText(segment)
  const head = uniq.slice(0, 8).join('、')
  const tail = (anchorGeo ?? '').trim()
  if (head && tail) return `叙事地名：${head}；定居地（源表 geographic_location）：${tail}`
  if (tail) return tail
  if (head) return `叙事地名：${head}`
  return '—'
}

/**
 * @param {string} segment
 * @param {{ lat: number, lng: number } | null} settlement
 * @returns {{ lat: number, lng: number } | null}
 */
export function inferPlotCoords(segment, settlement) {
  const migChunk = migrationSourceChunk(segment)
  if (migChunk) {
    const fromOrigin = coordsFromPlaceChunk(migChunk)
    if (fromOrigin) return fromOrigin
  }

  const strongOrigin =
    /调北征南|派.*军|率.*军|来自|迁自|分批迁|移.*实|经商.*定|先民|调集.*军民/.test(segment)
  if (strongOrigin) {
    const c = coordsFromPlaceChunk(segment)
    if (c) return c
  }

  /** 县域内景点/聚落：略偏离县中心，便于折线在本地也有起伏 */
  if (settlement && /程阳|丹洲古城|丹洲镇|古宜镇|老堡|程村/.test(segment)) {
    const prefer = [
      '程阳风雨桥',
      '程阳桥',
      '程阳',
      '丹洲古城',
      '丹洲镇',
      '古宜镇',
      '老堡乡',
      '程村乡',
    ]
    const pmap = new Map(PLACE_COORDS)
    for (const key of prefer) {
      if (segment.includes(key)) {
        const co = pmap.get(key)
        if (co) return { lat: co[0], lng: co[1] }
      }
    }
  }

  /** 定居/就地发展：不用宽泛的「县境」（会误判「…县境，设立屯堡」类迁徙句） */
  const settleHint =
    /今\(|新中国成立后|中华人民共和国|土地改革|人民公社|集体化|乡村振兴|非遗|保护意识|旅游业兴起|旅游开发|改革开放时期|融入现代|识别工作/.test(
      segment,
    ) ||
    (/古镇|聚居|所城|屯堡人|村寨/.test(segment) && !/从|迁自|调集/.test(segment))

  if (settleHint && settlement) {
    return { lat: settlement.lat, lng: settlement.lng }
  }

  const localDetail = coordsFromPlaceChunk(segment)
  if (localDetail && settlement) {
    const d =
      Math.hypot(localDetail.lat - settlement.lat, localDetail.lng - settlement.lng) * 111
    if (d < 120) return localDetail
  }

  for (const [name, [lat, lng]] of getSortedPlaces()) {
    if (segment.includes(name)) return { lat, lng }
  }

  return settlement
}

export function haversineKm(a, b) {
  if (!a || !b) return 0
  const R = 6371
  const dLat = ((b.lat - a.lat) * Math.PI) / 180
  const dLng = ((b.lng - a.lng) * Math.PI) / 180
  const x =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((a.lat * Math.PI) / 180) *
      Math.cos((b.lat * Math.PI) / 180) *
      Math.sin(dLng / 2) ** 2
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(x)))
}

/** 仅用「叙事地名」段或去掉「定居地」尾巴，避免定居地全文里的「四川省」等省名插进迁徙链 */
function textForMergedGeoHints(geographicLine) {
  const g = (geographicLine || '').trim()
  if (!g) return ''
  const m = g.match(/叙事地名：([^；]+)/)
  if (m) return m[1].trim()
  const i = g.indexOf('定居地（源表')
  if (i >= 0) return g.slice(0, i).trim()
  return g.slice(0, 200)
}

/**
 * 叙事顺序合并地名：先 stage 正文，再 geographic 行中尚未出现过的词
 * @param {string} stageText
 * @param {string} geographicLine
 * @returns {string[]}
 */
export function mergeOrderedHints(stageText, geographicLine) {
  const primary = orderedPlaceHintsInText(stageText || '')
  const seen = new Set(primary)
  const out = [...primary]
  const geoPart = textForMergedGeoHints(geographicLine)
  for (const name of orderedPlaceHintsInText(geoPart)) {
    if (!seen.has(name)) {
      seen.add(name)
      out.push(name)
    }
  }
  return out
}

/**
 * 为「地点：A、B、C…」式列表拉取行政区面：合并 plot 标签与 geographic 行中的叙事地名/地点分词。
 * @param {string[]} plotLabels inferPlotPathAndLabels 的 labels（与前端「地点」串一致）
 * @param {string} geographicLine buildGeographicLine 结果
 * @returns {string[]}
 */
export function mergeDistrictKeywordsForShadows(plotLabels, geographicLine) {
  const seen = new Set()
  const out = []
  const push = (s) => {
    const t = String(s ?? '').trim()
    if (!t || t === '定居地' || t === '示意点') return
    if (seen.has(t)) return
    seen.add(t)
    out.push(t)
  }
  for (const lab of plotLabels || []) push(lab)
  const g = String(geographicLine ?? '').trim()
  const mNarr = g.match(/叙事地名：\s*([^；]+)/)
  if (mNarr) {
    for (const part of mNarr[1].split(/[、，,；;]/)) push(part)
  }
  const mPlace = g.match(/地点[：:]\s*([^；\n]+)/)
  if (mPlace) {
    for (const part of mPlace[1].split(/[、，,；;]/)) push(part)
  }
  return out.slice(0, 40)
}

/**
 * 单条时段内：叙事中出现的多个地名各打一个点，顺序与文本一致，供前端曲线串联
 * @param {string} stageText
 * @param {string} geographicLine
 * @param {{ lat: number, lng: number } | null} settlement 个案示意中心（通常即 location 同步结果）
 * @returns {{ path: { lat: number, lng: number }[], labels: string[] }}
 */
export function inferPlotPathAndLabels(stageText, geographicLine, settlement) {
  const maxPts = 20
  const names = mergeOrderedHints(stageText, geographicLine).slice(0, maxPts)
  const pmap = new Map(PLACE_COORDS)
  const path = []
  const labels = []
  for (const name of names) {
    const c = pmap.get(name)
    if (!c) continue
    const p = { lat: c[0], lng: c[1] }
    const last = path[path.length - 1]
    if (last && last.lat === p.lat && last.lng === p.lng) continue
    path.push(p)
    labels.push(name)
  }

  if (
    settlement &&
    settlement.lat != null &&
    settlement.lng != null &&
    Number.isFinite(settlement.lat) &&
    Number.isFinite(settlement.lng)
  ) {
    const last = path[path.length - 1]
    const skm = last ? haversineKm(last, settlement) : 999
    if (skm > 22) {
      path.push({ lat: settlement.lat, lng: settlement.lng })
      labels.push('定居地')
    }
  }

  if (path.length === 0 && settlement?.lat != null && settlement?.lng != null) {
    return {
      path: [{ lat: settlement.lat, lng: settlement.lng }],
      labels: ['定居地'],
    }
  }

  if (path.length === 0) {
    const fb = inferPlotCoords(stageText || '', settlement)
    if (fb) return { path: [fb], labels: ['示意点'] }
    return { path: [], labels: [] }
  }

  return { path, labels }
}

/**
 * @param {object} row
 * @param {string} row.island_case
 * @param {string} row.immigration_type
 * @param {string} row.geographic_location
 * @param {string} row.historical_context
 * @param {{ lat: number, lng: number } | null} settlement
 * @returns {object[]}
 */
export function buildTimeRowsFromCase(row, settlement) {
  const anchor = (row.geographic_location ?? '').trim()
  const segments = splitHistoricalSegments(row.historical_context ?? '')
  if (segments.length === 0) {
    return [
      {
        island_case: row.island_case,
        immigration_type: row.immigration_type ?? null,
        sort_order: 0,
        start_year: null,
        end_year: null,
        open_end: 0,
        dynasty_label: null,
        geographic_location: anchor || '—',
        stage_description: '（无历史脉络文本）',
        plot_lat: settlement?.lat ?? null,
        plot_lng: settlement?.lng ?? null,
      },
    ]
  }

  return segments.map((seg, i) => {
    const t = extractTimeFields(seg)
    const geoLine = buildGeographicLine(seg, anchor)
    const plot = inferPlotCoords(seg, settlement)
    return {
      island_case: row.island_case,
      immigration_type: row.immigration_type ?? null,
      sort_order: i,
      start_year: t.startYear,
      end_year: t.endYear,
      open_end: t.openEnd ? 1 : 0,
      dynasty_label: t.dynastyLabel,
      geographic_location: geoLine,
      stage_description: seg.slice(0, 4000),
      plot_lat: plot?.lat ?? null,
      plot_lng: plot?.lng ?? null,
    }
  })
}

