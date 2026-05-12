/**
 * 将 `building` 窄表行 + `building_attachment` 合并为前端沿用的 BuildingRow 形状。
 * @param {import('mysql2/promise').Pool} pool
 */
export async function fetchBuildingRowsForApi(pool) {
  let dimRows = []
  try {
    ;[dimRows] = await pool.query(
      `SELECT \`island_case\`, \`type\`, \`value\`, COALESCE(\`updated_at\`, \`created_at\`) AS ts
       FROM \`building\`
       ORDER BY \`island_case\` ASC, \`type\` ASC`,
    )
  } catch (e) {
    if (e?.code !== 'ER_NO_SUCH_TABLE') throw e
    dimRows = []
  }

  let attRows = []
  try {
    ;[attRows] = await pool.query(
      `SELECT ba.id, ba.island_case,
              COALESCE(NULLIF(TRIM(ba.\`type\`), ''), 'link') AS \`type\`,
              COALESCE(NULLIF(TRIM(ba.title), ''), r.title) AS title,
              COALESCE(NULLIF(TRIM(ba.url), ''), r.url) AS url,
              ba.resource_id, ba.created_at
       FROM \`building_attachment\` ba
       LEFT JOIN \`resources\` r ON r.id = ba.resource_id
       ORDER BY ba.island_case ASC, ba.id DESC`,
    )
  } catch (e) {
    if (e?.code === 'ER_NO_SUCH_TABLE') {
      attRows = []
    } else {
      throw e
    }
  }

  /** @type {Map<string, Record<string, string|null>>} */
  const byCase = new Map()
  /** @type {Map<string, string|null>} */
  const dimUpdated = new Map()

  for (const r of dimRows) {
    const ic = String(r.island_case ?? '')
    const zh = String(r.type ?? '')
    const field = ZH_TO_FIELD[zh]
    if (!field) continue
    if (!byCase.has(ic)) {
      byCase.set(ic, {})
      dimUpdated.set(ic, null)
    }
    const o = byCase.get(ic)
    o[field] = r.value != null ? String(r.value) : null
    const prev = dimUpdated.get(ic)
    const t = r.ts ? String(r.ts) : null
    if (t && (!prev || t > prev)) dimUpdated.set(ic, t)
  }

  /** @type {object[]} */
  const out = []

  for (const [island_case, fields] of byCase) {
    out.push({
      id: islandCaseDimensionRowId(island_case),
      island_case,
      type: 'link',
      title: '建筑维度（识别）',
      url: null,
      geographic_relation: null,
      cultural_tags: fields.cultural_tags ?? null,
      form_style: fields.form_style ?? null,
      materials: fields.materials ?? null,
      structure: fields.structure ?? null,
      defensive_design: fields.defensive_design ?? null,
      cultural_symbols: fields.cultural_symbols ?? null,
      resource_id: null,
      created_at: dimUpdated.get(island_case) ?? undefined,
    })
  }

  for (const a of attRows) {
    out.push({
      id: a.id,
      island_case: a.island_case,
      type: a.type === 'file' ? 'file' : 'link',
      title: a.title,
      url: a.url,
      resource_id: a.resource_id,
      created_at: a.created_at,
    })
  }

  out.sort((a, b) => {
    const ca = String(a.island_case ?? '')
    const cb = String(b.island_case ?? '')
    if (ca !== cb) return ca.localeCompare(cb, 'zh-Hans-CN')
    return Number(b.id) - Number(a.id)
  })

  return out
}

/** API / DeepSeek 英文字段 → 表 enum 中文标签（不含 geographic_relation，该字段不入窄表） */
export const FIELD_TO_ZH = {
  cultural_tags: '文化标签',
  form_style: '形制',
  materials: '材料',
  structure: '结构',
  defensive_design: '防御设计',
  cultural_symbols: '文化符号',
}

const ZH_TO_FIELD = Object.fromEntries(
  Object.entries(FIELD_TO_ZH).map(([k, v]) => [v, k]),
)

/**
 * 与个案绑定的稳定负整数 id，用于合并后的「维度行」；不与 building_attachment 正 id 冲突。
 * @param {string} island_case
 */
export function islandCaseDimensionRowId(island_case) {
  let h = 2166136261
  const s = String(island_case ?? '')
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i)
    h = Math.imul(h, 16777619)
  }
  const n = h | 0
  return -Math.abs(n) || -1
}
