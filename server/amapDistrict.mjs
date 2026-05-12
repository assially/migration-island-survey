/**
 * 高德行政区划查询 v3 → GeoJSON（polyline 为 GCJ-02，与高德底图一致）
 * https://lbs.amap.com/api/webservice/guide/api/district
 */

import https from 'https'

function httpsGetJson(url) {
  return new Promise((resolve, reject) => {
    https
      .get(url, (res) => {
        let buf = ''
        res.setEncoding('utf8')
        res.on('data', (c) => {
          buf += c
        })
        res.on('end', () => {
          try {
            resolve(JSON.parse(buf))
          } catch (e) {
            reject(e)
          }
        })
      })
      .on('error', reject)
  })
}

/**
 * 叙事/库里常见省级简称 → 高德 keywords 宜用规范全称，否则省级 `polyline` 常为空（县级如怀远县一般正常）。
 */
const PROVINCE_KEYWORD_EXPAND = {
  北京: '北京市',
  天津: '天津市',
  上海: '上海市',
  重庆: '重庆市',
  江西: '江西省',
  福建: '福建省',
  广东: '广东省',
  浙江: '浙江省',
  江苏: '江苏省',
  安徽: '安徽省',
  湖南: '湖南省',
  湖北: '湖北省',
  河南: '河南省',
  河北: '河北省',
  山东: '山东省',
  山西: '山西省',
  陕西: '陕西省',
  甘肃: '甘肃省',
  青海: '青海省',
  海南: '海南省',
  四川: '四川省',
  贵州: '贵州省',
  云南: '云南省',
  辽宁: '辽宁省',
  吉林: '吉林省',
  黑龙江: '黑龙江省',
  广西: '广西壮族自治区',
  内蒙古: '内蒙古自治区',
  宁夏: '宁夏回族自治区',
  新疆: '新疆维吾尔自治区',
  西藏: '西藏自治区',
  香港: '香港特别行政区',
  澳门: '澳门特别行政区',
  台湾: '台湾省',
}

/**
 * @param {string} keywords
 * @returns {string[]}
 */
export function districtKeywordVariants(keywords) {
  const t = String(keywords ?? '').trim()
  if (!t) return []
  const seen = new Set()
  const out = []
  const push = (s) => {
    const x = String(s).trim()
    if (!x || seen.has(x)) return
    seen.add(x)
    out.push(x)
  }
  const exp = PROVINCE_KEYWORD_EXPAND[t]
  if (exp) push(exp)
  push(t)
  if (t.endsWith('省') && t.length >= 3 && t.length <= 5) {
    const bare = t.replace(/省$/, '')
    if (bare && PROVINCE_KEYWORD_EXPAND[bare]) push(PROVINCE_KEYWORD_EXPAND[bare])
    push(bare)
  }
  return out
}

async function fetchDistrictJson(keywords, key) {
  const u = new URL('https://restapi.amap.com/v3/config/district')
  u.searchParams.set('keywords', String(keywords).trim())
  u.searchParams.set('subdistrict', '0')
  u.searchParams.set('extensions', 'all')
  u.searchParams.set('key', key.trim())
  return httpsGetJson(u.toString())
}

function pickDistrict(raw) {
  if (String(raw.status) !== '1' || !Array.isArray(raw.districts) || !raw.districts.length) {
    return null
  }
  return raw.districts[0]
}

/**
 * @param {string} polyline  lng,lat;lng,lat|...
 * @returns {{ type: 'Polygon' | 'MultiPolygon', coordinates: unknown } | null}
 */
export function amapPolylineToGeometry(polyline) {
  if (!polyline || typeof polyline !== 'string') return null
  const parts = polyline
    .split('|')
    .map((segment) => {
      const pts = segment
        .split(';')
        .map((pair) => {
          const [a, b] = pair.split(',')
          const lng = Number(a)
          const lat = Number(b)
          if (!Number.isFinite(lng) || !Number.isFinite(lat)) return null
          return [lng, lat]
        })
        .filter(Boolean)
      if (pts.length < 3) return null
      const first = pts[0]
      const last = pts[pts.length - 1]
      if (first[0] !== last[0] || first[1] !== last[1])
        pts.push([first[0], first[1]])
      return pts
    })
    .filter(Boolean)

  if (parts.length === 0) return null
  if (parts.length === 1) return { type: 'Polygon', coordinates: [parts[0]] }
  return { type: 'MultiPolygon', coordinates: parts.map((ring) => [ring]) }
}

/**
 * @param {string} keywords
 * @param {string} key 高德 Web 服务 Key（需开通行政区查询）
 * @returns {Promise<{ type: 'Feature', properties: object, geometry: object } | null>}
 */
export async function fetchAmapDistrictFeature(keywords, key) {
  if (!keywords?.trim() || !key?.trim()) return null

  for (const kw of districtKeywordVariants(keywords)) {
    let raw = await fetchDistrictJson(kw, key)
    let d = pickDistrict(raw)
    if (!d) continue

    let geometry = amapPolylineToGeometry(d.polyline)
    if (!geometry && d.adcode != null && String(d.adcode).trim()) {
      raw = await fetchDistrictJson(String(d.adcode).trim(), key)
      const d2 = pickDistrict(raw)
      if (d2) {
        d = d2
        geometry = amapPolylineToGeometry(d2.polyline)
      }
    }

    if (geometry) {
      return {
        type: 'Feature',
        properties: {
          name: d.name,
          adcode: d.adcode,
          level: d.level,
        },
        geometry,
      }
    }
  }
  return null
}

/** 省 / 市 / 区县 / 街道（乡镇级常见落在 district 或 street；街道可能无 polyline） */
const ADMIN_POLYGON_LEVELS = new Set(['province', 'city', 'district', 'street'])

/**
 * 仅保留标准行政区划级别，排除国家等；level 缺省时为兼容旧数据仍接受。
 * @param {unknown} level
 * @returns {boolean}
 */
export function isAmapAdminPolygonLevel(level) {
  const L = String(level ?? '')
    .toLowerCase()
    .trim()
  if (!L) return true
  if (L === 'country') return false
  return ADMIN_POLYGON_LEVELS.has(L)
}
