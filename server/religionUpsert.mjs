/**

 * @param {unknown} v

 * @returns {string|null}

 */

function normShort(v) {

  if (v == null) return null

  const s = String(v).trim()

  if (!s) return null

  return s.slice(0, 64)

}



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

function normCeremonyStages(raw) {

  if (!Array.isArray(raw) || raw.length === 0) return null

  /** @type {object[]} */

  const out = []

  for (const item of raw) {

    if (!item || typeof item !== 'object') continue

    const category =

      typeof item.category === 'string' ? item.category.trim().slice(0, 64) : ''

    const stepsRaw = item.steps

    const steps = Array.isArray(stepsRaw)

      ? stepsRaw

          .map((s) => (typeof s === 'string' ? s.trim() : ''))

          .filter(Boolean)

          .map((s) => s.slice(0, 200))

      : []

    if (category || steps.length) {

      out.push({ category: category || '其他', steps })

    }

  }

  return out.length ? out : null

}



/**

 * @param {import('mysql2/promise').Pool} pool

 * @param {string} island_case

 * @param {{

 *   preservation_level?: string | null

 *   central_surrounding_diff?: string | null

 *   ceremony_stages?: unknown

 * }} data

 */

export async function upsertReligion(pool, island_case, data) {

  const preservation = normShort(data.preservation_level)

  const diff = normText(data.central_surrounding_diff)

  const stages = normCeremonyStages(data.ceremony_stages)

  const jsonVal = stages ? JSON.stringify(stages) : null

  await pool.query(

    `INSERT INTO \`religion\` (\`island_case\`, \`preservation_level\`, \`central_surrounding_diff\`, \`ceremony_stages_json\`)

     VALUES (?, ?, ?, ?)

     ON DUPLICATE KEY UPDATE

       \`preservation_level\` = VALUES(\`preservation_level\`),

       \`central_surrounding_diff\` = VALUES(\`central_surrounding_diff\`),

       \`ceremony_stages_json\` = VALUES(\`ceremony_stages_json\`)`,

    [island_case, preservation, diff, jsonVal],

  )

}

