/**
 * 从「地理位置信息」文本启发式解析省、省级下一级地名、方位摘要与近似坐标/包络。
 * - province：省/自治区/直辖市（含特别行政区省级口径）。
 * - prefecture_city：省级下一级（自治州/地区/盟/地级市或同级「州」「市」/直辖市辖区「区」/自治县等）；不含普通县、乡镇、村。
 *   坐标仍可用更细地名（县/镇等）在 CITY_SPOTS 中匹配以提高落点精度。
 * 不调用外网地理编码 API；坐标来自内置省界包络与常见县乡级参考点。
 */

const CASE_NAME_KEY = '汉族移民岛典型案例'
const MIGRATION_TYPE_KEY = '移民类型'
const LOCATION_KEY = '地理位置信息'

/** @typedef {{ west: number, south: number, east: number, north: number, clng: number, clat: number }} ProvBox */

/** @type {Record<string, ProvBox>} */
const PROVINCE_BOX = {
  北京市: { west: 115.7, south: 39.4, east: 117.4, north: 41.1, clng: 116.407, clat: 39.904 },
  天津市: { west: 116.7, south: 38.6, east: 118.1, north: 40.3, clng: 117.2, clat: 39.13 },
  上海市: { west: 120.9, south: 30.7, east: 122.0, north: 31.9, clng: 121.473, clat: 31.230 },
  重庆市: { west: 105.3, south: 28.0, east: 110.2, north: 32.4, clng: 106.55, clat: 29.56 },
  河北省: { west: 113.4, south: 36.0, east: 119.8, north: 42.6, clng: 114.53, clat: 38.04 },
  山西省: { west: 110.2, south: 34.6, east: 114.6, north: 40.8, clng: 112.55, clat: 37.87 },
  辽宁省: { west: 118.8, south: 38.7, east: 125.5, north: 43.5, clng: 123.43, clat: 41.80 },
  吉林省: { west: 121.4, south: 40.9, east: 131.3, north: 46.6, clng: 125.32, clat: 43.88 },
  黑龙江省: { west: 121.0, south: 43.4, east: 135.1, north: 53.6, clng: 128.05, clat: 47.35 },
  江苏省: { west: 116.2, south: 30.8, east: 121.9, north: 35.3, clng: 118.80, clat: 32.06 },
  浙江省: { west: 118.0, south: 27.1, east: 123.0, north: 31.5, clng: 120.15, clat: 29.28 },
  安徽省: { west: 114.9, south: 29.4, east: 119.3, north: 34.7, clng: 117.28, clat: 31.86 },
  福建省: { west: 115.8, south: 23.5, east: 120.7, north: 28.4, clng: 118.10, clat: 26.08 },
  江西省: { west: 113.5, south: 24.5, east: 118.5, north: 30.8, clng: 115.89, clat: 27.61 },
  山东省: { west: 114.8, south: 34.4, east: 122.7, north: 38.4, clng: 118.00, clat: 36.65 },
  河南省: { west: 110.4, south: 31.2, east: 116.7, north: 36.4, clng: 113.65, clat: 33.88 },
  湖北省: { west: 108.4, south: 29.0, east: 116.1, north: 33.3, clng: 112.29, clat: 30.59 },
  湖南省: { west: 108.8, south: 24.6, east: 114.2, north: 30.1, clng: 111.75, clat: 27.61 },
  广东省: { west: 109.7, south: 20.2, east: 117.3, north: 25.5, clng: 113.26, clat: 23.13 },
  海南省: { west: 108.6, south: 18.1, east: 111.0, north: 20.2, clng: 109.80, clat: 19.20 },
  四川省: { west: 97.4, south: 26.0, east: 108.5, north: 34.4, clng: 104.06, clat: 30.67 },
  贵州省: { west: 103.6, south: 24.5, east: 109.6, north: 29.2, clng: 106.63, clat: 26.65 },
  云南省: { west: 97.5, south: 21.2, east: 106.2, north: 29.3, clng: 102.73, clat: 25.05 },
  陕西省: { west: 105.5, south: 31.4, east: 111.3, north: 39.6, clng: 108.94, clat: 34.26 },
  甘肃省: { west: 92.3, south: 32.1, east: 108.7, north: 42.8, clng: 103.73, clat: 36.03 },
  青海省: { west: 89.4, south: 31.6, east: 103.0, north: 39.2, clng: 96.20, clat: 35.56 },
  台湾省: { west: 119.3, south: 21.9, east: 122.0, north: 25.3, clng: 121.00, clat: 23.70 },
  内蒙古自治区: { west: 97.2, south: 37.4, east: 126.1, north: 53.4, clng: 111.65, clat: 41.82 },
  广西壮族自治区: { west: 104.3, south: 20.9, east: 112.0, north: 26.4, clng: 108.32, clat: 22.82 },
  西藏自治区: { west: 78.4, south: 26.8, east: 99.1, north: 36.5, clng: 89.13, clat: 31.76 },
  宁夏回族自治区: { west: 104.2, south: 35.2, east: 107.6, north: 39.4, clng: 106.27, clat: 37.30 },
  新疆维吾尔自治区: { west: 73.5, south: 34.3, east: 96.4, north: 49.2, clng: 87.68, clat: 43.79 },
  香港特别行政区: { west: 113.8, south: 22.15, east: 114.4, north: 22.57, clng: 114.17, clat: 22.32 },
  澳门特别行政区: { west: 113.53, south: 22.11, east: 113.59, north: 22.22, clng: 113.55, clat: 22.17 },
}

/** 正文中常出现不带「省/自治区」的简称，需映射到 PROVINCE_BOX 键（全称） */
const PROVINCE_ALIASES = [
  ['贵州省', ['贵州', '黔']],
  ['云南省', ['云南', '滇']],
  ['四川省', ['四川']],
  ['青海省', ['青海']],
  ['海南省', ['海南']],
  ['内蒙古自治区', ['内蒙古']],
  ['广西壮族自治区', ['广西省', '广西']],
  ['宁夏回族自治区', ['宁夏']],
  ['新疆维吾尔自治区', ['新疆']],
  ['西藏自治区', ['西藏']],
  ['香港特别行政区', ['香港']],
  ['澳门特别行政区', ['澳门']],
  ['北京市', ['北京']],
  ['天津市', ['天津']],
  ['上海市', ['上海']],
  ['重庆市', ['重庆']],
]

/**
 * 坐标匹配用点位；prefecture_city 列优先来自正文「省下一级」抽取，否则用 prefecture_city_label（县级/乡级落点时对地级名的兜底）。
 * @typedef {{ keys: string[], lng: number, lat: number, name: string, km: number, prefecture_city_label?: string, province_hint?: string }} CitySpot
 */

/** 关键词越长越优先（坐标仍取能匹配到的较细地名） */
const CITY_SPOTS = [
  {
    keys: ['黔东南苗族侗族自治州', '黔东南州', '黔东南'],
    lng: 107.98,
    lat: 26.58,
    name: '黔东南州',
    km: 45,
    province_hint: '贵州省',
  },
  {
    keys: ['锦屏县', '锦屏'],
    lng: 109.202,
    lat: 26.676,
    name: '锦屏县',
    km: 35,
    prefecture_city_label: '黔东南苗族侗族自治州',
    province_hint: '贵州省',
  },
  {
    keys: ['隆里乡', '隆里所', '隆里'],
    lng: 109.195,
    lat: 26.682,
    name: '隆里',
    km: 25,
    prefecture_city_label: '黔东南苗族侗族自治州',
    province_hint: '贵州省',
  },
  {
    keys: ['安顺市', '安顺地区', '安顺'],
    lng: 105.946,
    lat: 26.245,
    name: '安顺市',
    km: 40,
    province_hint: '贵州省',
  },
  {
    keys: ['红河州', '红河哈尼族彝族自治州', '建水县', '建水'],
    lng: 102.827,
    lat: 23.617,
    name: '建水',
    km: 35,
    prefecture_city_label: '红河哈尼族彝族自治州',
    province_hint: '云南省',
  },
  {
    keys: ['腾冲市', '腾冲县', '腾冲', '和顺古镇', '和顺'],
    lng: 98.485,
    lat: 25.022,
    name: '腾冲',
    km: 40,
    prefecture_city_label: '保山市',
    province_hint: '云南省',
  },
  {
    keys: ['木里藏族自治县', '木里县', '木里'],
    lng: 101.28,
    lat: 27.93,
    name: '木里县',
    km: 55,
    prefecture_city_label: '木里藏族自治县',
    province_hint: '四川省',
  },
  {
    keys: ['项脚蒙古族乡', '项脚乡', '凉山州', '凉山彝族自治州'],
    lng: 102.28,
    lat: 28.55,
    name: '凉山州',
    km: 80,
    province_hint: '四川省',
  },
  {
    keys: ['荣昌区', '荣昌'],
    lng: 105.59,
    lat: 29.47,
    name: '荣昌区',
    km: 30,
    province_hint: '重庆市',
  },
  {
    keys: ['田林县', '田林', '岑王老山', '百色市', '百色'],
    lng: 106.23,
    lat: 24.29,
    name: '田林',
    km: 55,
    prefecture_city_label: '百色市',
    province_hint: '广西壮族自治区',
  },
  {
    keys: ['三江侗族自治县', '三江县', '三江', '古宜镇', '丹洲镇'],
    lng: 109.61,
    lat: 25.78,
    name: '三江',
    km: 45,
    prefecture_city_label: '柳州市',
    province_hint: '广西壮族自治区',
  },
  {
    keys: ['辰溪县', '辰溪', '上蒲溪瑶族乡', '怀化市', '怀化'],
    lng: 110.18,
    lat: 27.98,
    name: '辰溪',
    km: 40,
    prefecture_city_label: '怀化市',
    province_hint: '湖南省',
  },
  {
    keys: ['昌江黎族自治县', '昌江县', '昌化镇', '乌烈镇', '昌江'],
    lng: 109.05,
    lat: 19.30,
    name: '昌江',
    km: 50,
    prefecture_city_label: '昌江黎族自治县',
    province_hint: '海南省',
  },
  {
    keys: ['武平县', '武平', '中山镇', '闽粤赣'],
    lng: 116.10,
    lat: 25.10,
    name: '武平县',
    km: 35,
    prefecture_city_label: '龙岩市',
    province_hint: '福建省',
  },
  {
    keys: ['崇武镇', '惠安县', '惠安', '崇武半岛', '泉州'],
    lng: 118.93,
    lat: 24.88,
    name: '崇武',
    km: 25,
    prefecture_city_label: '泉州市',
    province_hint: '福建省',
  },
  {
    keys: ['昆明市', '昆明'],
    lng: 102.83,
    lat: 24.88,
    name: '昆明市',
    km: 55,
    province_hint: '云南省',
  },
  {
    keys: ['贵阳市', '贵阳'],
    lng: 106.63,
    lat: 26.65,
    name: '贵阳市',
    km: 50,
    province_hint: '贵州省',
  },
  {
    keys: ['成都市', '成都'],
    lng: 104.06,
    lat: 30.67,
    name: '成都市',
    km: 55,
    province_hint: '四川省',
  },
  {
    keys: ['福州市', '福州'],
    lng: 119.30,
    lat: 26.08,
    name: '福州市',
    km: 50,
    province_hint: '福建省',
  },
  {
    keys: ['南宁市', '南宁'],
    lng: 108.37,
    lat: 22.82,
    name: '南宁市',
    km: 55,
    province_hint: '广西壮族自治区',
  },
  {
    keys: ['长沙市', '长沙'],
    lng: 112.98,
    lat: 28.26,
    name: '长沙市',
    km: 55,
    province_hint: '湖南省',
  },
  {
    keys: ['海口市', '海口'],
    lng: 110.35,
    lat: 20.02,
    name: '海口市',
    km: 45,
    province_hint: '海南省',
  },
]

function hashJitter(str) {
  let h = 2166136261
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i)
    h = Math.imul(h, 16777619)
  }
  const u = h >>> 0
  const ang = (u % 360) * (Math.PI / 180)
  const dist = 0.06 + (u % 80) / 800
  return [Math.cos(ang) * dist, Math.sin(ang) * dist]
}

function extractExtentSummary(text) {
  if (!text) return null
  const parts = []
  const patterns = [
    /东起[^，。；\n]{2,60}/g,
    /西(?:到|至|抵)[^，。；\n]{2,60}/g,
    /北(?:起|至|抵)[^，。；\n]{2,60}/g,
    /南(?:至|抵)[^，。；\n]{2,60}/g,
    /(?:东至|西至|北至|南至)[^，。；\n]{2,60}/g,
  ]
  for (const p of patterns) {
    const m = text.match(p)
    if (m) for (const s of m) parts.push(s.trim().slice(0, 100))
  }
  if (!parts.length) return null
  return [...new Set(parts)].join('；').slice(0, 512)
}

function resolveProvinceName(raw) {
  if (!raw) return null
  const t = String(raw).trim()
  if (PROVINCE_BOX[t]) return t
  for (const [full, aliases] of PROVINCE_ALIASES) {
    if (aliases.some((a) => t === a || t.startsWith(a))) return full
  }
  return t.endsWith('省') || t.endsWith('市') || t.includes('自治区') || t.includes('特别行政区') ?
      t :
      null
}

function matchProvinceFromText(text) {
  if (!text) return null
  const ordered = Object.keys(PROVINCE_BOX).sort((a, b) => b.length - a.length)
  for (const p of ordered) {
    if (text.includes(p)) return p
  }
  for (const [full, aliases] of PROVINCE_ALIASES) {
    for (const a of aliases) {
      if (text.includes(a)) return full
    }
  }
  const re =
    /([\u4e00-\u9fa5]{2,12}(?:省|自治区|特别行政区)|北京|天津|上海|重庆)/
  const m = text.match(re)
  return m ? resolveProvinceName(m[1]) : null
}

/** 县级市等：名称以「市」结尾但不是省级下一级，正文抽取时跳过 */
const COUNTY_LEVEL_SHI = new Set(['腾冲市'])

/** 数值越小表示行政单元越细（仅用于坐标点位匹配的多命中取舍） */
function coordFinenessRank(label) {
  const s = String(label || '')
  if (/省$/.test(s) || /自治区$/.test(s) || /特别行政区$/.test(s)) return 7
  if (/^(北京|天津|上海|重庆)市?$/.test(s)) return 7
  if (/(村|社区|居委会)$/.test(s)) return 0
  if (/(镇|乡|街道|苏木|民族乡)$/.test(s)) return 1
  if (/(自治县|自治旗|县|林区)$/.test(s)) return 2
  if (/区$/.test(s) && !s.includes('自治区')) return 3
  if (/(自治州|地区|盟)$/.test(s)) return 4
  if (/州$/.test(s)) return 4
  if (/市$/.test(s) && !/^(北京|天津|上海|重庆)市$/.test(s)) return 5
  return 6
}

/**
 * 在 CITY_SPOTS 中找出文本命中的全部条目，保留「行政级别最细」的一条用于经纬度（同级则匹配词更长者优先）。
 * @returns {(CitySpot & { matchedKey: string }) | null}
 */
function matchCitySpotForCoords(text) {
  if (!text) return null
  /** @type {{ spot: CitySpot, matchedKey: string, rank: number }[]} */
  const hits = []
  for (const spot of CITY_SPOTS) {
    let bestKey = null
    for (const k of spot.keys) {
      if (text.includes(k)) {
        if (!bestKey || k.length > bestKey.length) bestKey = k
      }
    }
    if (bestKey) {
      hits.push({
        spot,
        matchedKey: bestKey,
        rank: coordFinenessRank(bestKey),
      })
    }
  }
  if (!hits.length) return null
  hits.sort((a, b) => {
    if (a.rank !== b.rank) return a.rank - b.rank
    return b.matchedKey.length - a.matchedKey.length
  })
  const top = hits[0]
  return { ...top.spot, matchedKey: top.matchedKey }
}

/** 正文中首次出现的省级全称/别称结束位置之后，再识别省下一级单位 */
function firstProvinceEndIndex(text) {
  if (!text) return 0
  let bestIdx = -1
  let bestEnd = 0
  const ordered = Object.keys(PROVINCE_BOX).sort((a, b) => b.length - a.length)
  for (const p of ordered) {
    const i = text.indexOf(p)
    if (i >= 0 && (bestIdx < 0 || i < bestIdx)) {
      bestIdx = i
      bestEnd = i + p.length
    }
  }
  for (const [, aliases] of PROVINCE_ALIASES) {
    for (const a of aliases) {
      const i = text.indexOf(a)
      if (i >= 0 && (bestIdx < 0 || i < bestIdx)) {
        bestIdx = i
        bestEnd = i + a.length
      }
    }
  }
  const re =
    /([\u4e00-\u9fa5]{2,12}(?:省|自治区|特别行政区)|北京|天津|上海|重庆)/
  const m = text.match(re)
  if (m && m.index != null) {
    const i = m.index
    const resolved = resolveProvinceName(m[1])
    if (resolved && PROVINCE_BOX[resolved] && (bestIdx < 0 || i < bestIdx)) {
      bestIdx = i
      bestEnd = i + m[0].length
    }
  }
  return bestIdx >= 0 ? bestEnd : 0
}

/**
 * 自正文抽取省级下一级地名（自治州/地区/盟/地级「市」/直辖「区」/自治县/××州 等），取省名之后最先出现的一条。
 * @returns {string | null}
 */
function extractProvinceChildFromText(text) {
  if (!text) return null
  const start = firstProvinceEndIndex(text)
  /** 避免「贵州省」内「州」参与 `…州` 匹配，仅在省名之后子串上抽取 */
  const tail = text.slice(start)
  /** @type {{ s: string, idx: number }[]} */
  const found = []
  const push = (s, relIdx) => {
    const t = String(s).trim()
    if (t) found.push({ s: t, idx: start + relIdx })
  }

  let m
  const reAzz = /[\u4e00-\u9fa5]{2,24}自治州/g
  while ((m = reAzz.exec(tail)) !== null) push(m[0], m.index)

  const reAzx = /[\u4e00-\u9fa5]{2,22}自治县/g
  while ((m = reAzx.exec(tail)) !== null) push(m[0], m.index)

  const reXian = /[\u4e00-\u9fa5]{2,12}县/g
  while ((m = reXian.exec(tail)) !== null) {
    let s = m[0]
    let idx = m.index
    if (s.endsWith('自治县')) continue
    /* 「百色市田林县」勿整段当作县名，取市之后的「田林县」 */
    const shiIdx = s.indexOf('市')
    if (shiIdx >= 0 && shiIdx < s.length - 1) {
      const after = s.slice(shiIdx + 1)
      if (after.endsWith('县') && after.length >= 2) {
        s = after
        idx = m.index + shiIdx + 1
      }
    }
    push(s, idx)
  }

  const reDqm = /[\u4e00-\u9fa5]{2,14}(?:地区|盟)(?![\u4e00-\u9fa5])/g
  while ((m = reDqm.exec(tail)) !== null) {
    const s = m[0]
    const base = s.replace(/(?:地区|盟)$/, '')
    /* 「中部的安顺地区」应识别为「安顺地区」，勿把方位短语吃进地级名 */
    if (base.includes('的')) continue
    push(s, m.index)
  }

  const reShi = /[\u4e00-\u9fa5]{2,12}市/g
  while ((m = reShi.exec(tail)) !== null) {
    const s = m[0]
    if (/^(北京|天津|上海|重庆)市$/.test(s)) continue
    if (COUNTY_LEVEL_SHI.has(s)) continue
    /* 避免「以安顺市为中心」收成「以安顺市」 */
    if (/^(以|及|在|从|由|向|对|把|被)/.test(s)) continue
    push(s, m.index)
  }

  const reQu = /[\u4e00-\u9fa5]{2,10}区/g
  while ((m = reQu.exec(tail)) !== null) {
    const s = m[0]
    if (s.includes('自治区') || s.includes('特区')) continue
    /* 以「区」结尾的「××地区」由 reDqm 处理，勿把「中部的安顺地区」整段收成区级名 */
    if (s.endsWith('地区')) continue
    push(s, m.index)
  }

  const reZhou = /[\u4e00-\u9fa5]{2,14}州/g
  while ((m = reZhou.exec(tail)) !== null) {
    if (!m[0].endsWith('自治州')) push(m[0], m.index)
  }

  if (!found.length) return null

  /** 「…东起/西至…」范围句中的普通县，不当作省下一级主体（避免盖过「安顺市为中心，东起平坝县」里的安顺市） */
  const extentM = tail.match(/(?:^|[，。])(?:东起|西(?:至|到)|南(?:至|抵)|北(?:起|至))/)
  if (extentM && extentM.index != null) {
    const cut = start + extentM.index
    for (let i = found.length - 1; i >= 0; i--) {
      const f = found[i]
      if (
        f.idx >= cut &&
        /县$/.test(f.s) &&
        !/自治县$/.test(f.s)
      ) {
        found.splice(i, 1)
      }
    }
  }

  /** 「百色市田林县」连写时略去地级市，保留县名（与上条配合仍优先自治县） */
  for (let i = found.length - 1; i >= 0; i--) {
    const f = found[i]
    if (!/市$/.test(f.s) || /^(北京|天津|上海|重庆)/.test(f.s)) continue
    const rest = text.slice(f.idx + f.s.length, f.idx + f.s.length + 16)
    const cm = rest.match(/^[^，。\s]{0,14}县/)
    if (!cm) continue
    if (cm[0].endsWith('自治县')) continue
    found.splice(i, 1)
  }

  if (!found.length) return null

  /**
   * 行政层级：自治州/自治县最细；其次地级市、地区、盟、地级州；再普通县；最后区。
   * 普通县低于地级市，以便「安顺市…东起」取市；「百色市田林县」已去掉市后由县胜出。
   */
  function adminTierForPrefExtract(s) {
    if (/自治州$/.test(s)) return 0
    if (/自治县$/.test(s)) return 1
    if (/(地区|盟)$/.test(s)) return 2
    if (/市$/.test(s) && !/^北京|^天津|^上海|^重庆/.test(s)) return 2
    if (/州$/.test(s)) return 2
    if (/县$/.test(s)) return 3
    if (/区$/.test(s)) return 5
    return 6
  }

  found.sort((a, b) => {
    const da = adminTierForPrefExtract(a.s)
    const db = adminTierForPrefExtract(b.s)
    if (da !== db) return da - db
    if (a.idx !== b.idx) return a.idx - b.idx
    return a.s.length - b.s.length
  })
  return found[0].s
}

function isProvinceNextLevelLabel(name) {
  const s = String(name || '')
  if (!s || /省$/.test(s) || /自治区$/.test(s) || /特别行政区$/.test(s)) return false
  if (/^(北京|天津|上海|重庆)市?$/.test(s)) return false
  if (/自治州$/.test(s)) return true
  if (/县$/.test(s)) return true
  if (/(地区|盟)$/.test(s)) return true
  if (/区$/.test(s) && !s.includes('自治区')) return true
  if (/州$/.test(s)) return true
  if (/市$/.test(s) && !/^(北京|天津|上海|重庆)市$/.test(s) && !COUNTY_LEVEL_SHI.has(s))
    return true
  return false
}

/**
 * @param {string} locationText
 * @param {(CitySpot & { matchedKey: string }) | null} city
 * @returns {string | null}
 */
function resolvePrefectureCity(locationText, city) {
  let pc = extractProvinceChildFromText(locationText)
  if (pc) return pc.slice(0, 128)
  if (city?.prefecture_city_label) return String(city.prefecture_city_label).slice(0, 128)
  if (city && isProvinceNextLevelLabel(city.name)) return String(city.name).slice(0, 128)
  return null
}

/**
 * @param {Record<string, unknown>} caseRow
 * @param {number} sortOrder
 */
export function buildLocationRowFromCase(caseRow, sortOrder) {
  const islandCase = caseRow[CASE_NAME_KEY]
  const migrationType = caseRow[MIGRATION_TYPE_KEY]
  const locationText = String(caseRow[LOCATION_KEY] ?? '').trim()
  const extentSummary = extractExtentSummary(locationText)

  const city = matchCitySpotForCoords(locationText)
  const provinceName = matchProvinceFromText(locationText)

  let centerLng = null
  let centerLat = null
  let uncertaintyKm = 90
  let bboxWest = null
  let bboxSouth = null
  let bboxEast = null
  let bboxNorth = null
  let parseMethod = 'unknown'
  let province = provinceName
  if (!province && city?.province_hint) {
    province = city.province_hint
  }
  let prefectureCity = resolvePrefectureCity(locationText, city)

  if (city) {
    const [jx, jy] = hashJitter(String(islandCase))
    centerLng = city.lng + jx
    centerLat = city.lat + jy
    uncertaintyKm = city.km
    parseMethod = 'city_match'
  }

  const box = province ? PROVINCE_BOX[province] : null
  if (box) {
    bboxWest = box.west
    bboxSouth = box.south
    bboxEast = box.east
    bboxNorth = box.north
  }

  if (centerLng == null && box) {
    const [jx, jy] = hashJitter(String(islandCase))
    centerLng = box.clng + jx * 1.2
    centerLat = box.clat + jy * 1.2
    uncertaintyKm = 110
    parseMethod = 'province_bbox'
    prefectureCity = prefectureCity ?? null
  }

  if (
    centerLng == null &&
    (locationText.includes('重庆') || province === '重庆市')
  ) {
    const boxCq = PROVINCE_BOX['重庆市']
    const [jx, jy] = hashJitter(String(islandCase))
    centerLng = boxCq.clng + jx
    centerLat = boxCq.clat + jy
    uncertaintyKm = 85
    province = '重庆市'
    parseMethod = 'municipality'
    bboxWest = boxCq.west
    bboxSouth = boxCq.south
    bboxEast = boxCq.east
    bboxNorth = boxCq.north
  }

  return {
    island_case: String(islandCase).slice(0, 128),
    migration_type: migrationType != null ? String(migrationType).slice(0, 64) : null,
    location_text: locationText,
    province,
    prefecture_city: prefectureCity,
    center_lng: centerLng != null ? Number(centerLng.toFixed(6)) : null,
    center_lat: centerLat != null ? Number(centerLat.toFixed(6)) : null,
    uncertainty_km: uncertaintyKm,
    bbox_west: bboxWest,
    bbox_south: bboxSouth,
    bbox_east: bboxEast,
    bbox_north: bboxNorth,
    extent_summary: extentSummary,
    parse_method: parseMethod,
    sort_order: sortOrder,
  }
}

export function buildLocationDbRows(cases) {
  const rows = []
  let i = 0
  for (const c of cases) {
    if (!c[CASE_NAME_KEY]) continue
    rows.push(buildLocationRowFromCase(c, i++))
  }
  return rows
}

/**
 * 生成高德行政区关键词候选（由细到粗），用于拉取最小可用行政边界。
 * @param {{ location_text?: string | null, province?: string | null, prefecture_city?: string | null }} row
 * @returns {string[]}
 */
export function getDistrictSearchCandidates(row) {
  const text = String(row.location_text ?? '')
  const province = row.province ?? ''
  const pref = row.prefecture_city ?? ''
  /** @type {string[]} */
  const cands = []

  const push = (s) => {
    const t = String(s).trim()
    if (t && !cands.includes(t)) cands.push(t)
  }

  const spec = [
    ['屯堡', ['西秀区', '安顺市']],
    ['隆里', ['锦屏县', '黔东南苗族侗族自治州']],
    ['建水', ['建水县', '红河哈尼族彝族自治州']],
    ['和顺', ['腾冲市', '保山市']],
    ['崇武', ['惠安县', '泉州市']],
    ['中山镇', ['武平县', '龙岩市']],
    ['项脚', ['木里藏族自治县', '凉山彝族自治州']],
    ['五宝田', ['辰溪县', '怀化市']],
    ['哥隆', ['昌江黎族自治县', '海南省']],
    ['海南村人', ['昌江黎族自治县']],
    ['六甲', ['三江侗族自治县', '古宜镇']],
    ['高山汉', ['田林县', '百色市']],
  ]
  for (const [needle, list] of spec) {
    if (text.includes(needle) || (row.island_case && String(row.island_case).includes(needle))) {
      for (const x of list) push(x)
    }
  }

  if (pref) push(pref)
  if (pref === '建水') push('建水县')
  if (pref === '隆里') push('锦屏县')
  if (pref === '崇武') push('惠安县')
  if (pref === '三江') push('三江侗族自治县')
  if (pref === '田林') push('田林县')
  if (pref === '荣昌区') push('荣昌区')
  if (pref === '木里县') push('木里藏族自治县')

  /* 县名后常接「境内」「北部」等，勿用 (?![\u4e00-\u9fa5])，否则「三江侗族自治县境内」「田林县北部」无法匹配 */
  const countyRe =
    /[\u4e00-\u9fa5]{2,14}(?:自治县|自治旗|林区|特别行政区|县)/g
  let m
  while ((m = countyRe.exec(text)) !== null) push(m[0])

  const distRe = /[\u4e00-\u9fa5]{2,10}区/g
  while ((m = distRe.exec(text)) !== null) {
    const s = m[0]
    if (!s.includes('自治区') && !s.includes('特区')) push(s)
  }

  const cityRe = /[\u4e00-\u9fa5]{2,12}市/g
  while ((m = cityRe.exec(text)) !== null) {
    const s = m[0]
    if (!/^(北京|天津|上海|重庆)市$/.test(s)) push(s)
  }

  const zhouRe = /[\u4e00-\u9fa5]{2,14}(?:自治州|地区|盟)(?![\u4e00-\u9fa5])/g
  while ((m = zhouRe.exec(text)) !== null) push(m[0])

  const provShort = province.replace(
    /(省|自治区|壮族自治区|回族自治区|维吾尔自治区|特别行政区)$/,
    '',
  )
  const refined = []
  for (const c of cands) {
    refined.push(c)
    if (
      provShort &&
      c.length <= 2 &&
      !c.includes('县') &&
      !c.includes('区') &&
      !c.includes('州') &&
      !c.includes('市')
    ) {
      refined.push(`${provShort}${c}`)
    }
  }

  const seen = new Set()
  const out = []
  for (const c of refined) {
    if (!seen.has(c)) {
      seen.add(c)
      out.push(c)
    }
  }

  function adminRank(s) {
    if (/(自治县|自治旗|林区|县|特别行政区)$/.test(s)) return 0
    if (/区$/.test(s) && !s.includes('自治区')) return 1
    if (/(自治州|地区|盟)$/.test(s)) return 2
    if (/市$/.test(s) && !/^(北京|天津|上海|重庆)市$/.test(s)) return 3
    if (/省|壮族自治区|回族自治区|维吾尔自治区|特别行政区/.test(s)) return 5
    return 4
  }

  out.sort((a, b) => {
    const d = adminRank(a) - adminRank(b)
    if (d !== 0) return d
    return b.length - a.length
  })

  if (province && !seen.has(province)) out.push(province)

  return out
}

