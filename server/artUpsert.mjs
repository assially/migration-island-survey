/**
 * @param {unknown} v
 * @returns {string|null}
 */
function normText(v) {
  if (v == null) return null
  const s = String(v).trim()
  return s || null
}

/**
 * @param {unknown} raw
 * @returns {object[]|null}
 */
function normIchItems(raw) {
  if (!Array.isArray(raw) || raw.length === 0) return null
  /** @type {object[]} */
  const out = []
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue
    const name =
      typeof item.name === 'string' ? item.name.trim().slice(0, 128) : ''
    const level =
      typeof item.level === 'string' ? item.level.trim().slice(0, 32) : ''
    if (name || level) {
      out.push({
        name: name || '未命名',
        ...(level ? { level } : {}),
      })
    }
  }
  return out.length ? out : null
}

/**
 * @param {unknown} raw
 * @returns {object[]|null}
 */
function normArtForms(raw) {
  if (!Array.isArray(raw) || raw.length === 0) return null
  /** @type {object[]} */
  const out = []
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue
    const name =
      typeof item.name === 'string' ? item.name.trim().slice(0, 128) : ''
    const category =
      typeof item.category === 'string' ? item.category.trim().slice(0, 64) : ''
    if (name || category) {
      out.push({
        name: name || '其他',
        ...(category ? { category } : {}),
      })
    }
  }
  return out.length ? out : null
}

/**
 * @param {unknown} raw
 * @returns {string[]|null}
 */
function normOriginTags(raw) {
  if (!Array.isArray(raw) || raw.length === 0) return null
  const out = raw
    .map((x) => (typeof x === 'string' ? x.trim().slice(0, 64) : ''))
    .filter(Boolean)
  return out.length ? [...new Set(out)] : null
}

/**
 * @param {import('mysql2/promise').Pool} pool
 * @param {string} island_case
 * @param {{
 *   ich_items?: unknown
 *   art_forms?: unknown
 *   migration_origin_tags?: unknown
 *   case_highlights?: string | null
 * }} data
 */
export async function upsertArt(pool, island_case, data) {
  const ich = normIchItems(data.ich_items)
  const forms = normArtForms(data.art_forms)
  const tags = normOriginTags(data.migration_origin_tags)
  const highlights = normText(data.case_highlights)
  const ichJson = ich ? JSON.stringify(ich) : null
  const formsJson = forms ? JSON.stringify(forms) : null
  const tagsJson = tags ? JSON.stringify(tags) : null
  await pool.query(
    `INSERT INTO \`art\` (\`island_case\`, \`ich_items_json\`, \`art_forms_json\`, \`migration_origin_tags_json\`, \`case_highlights\`)
     VALUES (?, ?, ?, ?, ?)
     ON DUPLICATE KEY UPDATE
       \`ich_items_json\` = VALUES(\`ich_items_json\`),
       \`art_forms_json\` = VALUES(\`art_forms_json\`),
       \`migration_origin_tags_json\` = VALUES(\`migration_origin_tags_json\`),
       \`case_highlights\` = VALUES(\`case_highlights\`)`,
    [island_case, ichJson, formsJson, tagsJson, highlights],
  )
}
