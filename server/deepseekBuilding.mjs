import nodeFetch from 'node-fetch'

if (typeof globalThis.fetch !== 'function') {
  globalThis.fetch = /** @type {typeof fetch} */ (nodeFetch)
}

/**
 * @param {string} raw
 * @returns {string}
 */
function stripJsonFence(raw) {
  let t = String(raw ?? '').trim()
  if (t.startsWith('```')) {
    t = t.replace(/^```(?:json)?\s*/i, '').replace(/\s*```\s*$/s, '')
  }
  return t.trim()
}

/** @param {string | undefined} raw */
function normalizeApiKey(raw) {
  let k = String(raw ?? '').trim().replace(/^\uFEFF/, '')
  if (
    (k.startsWith('"') && k.endsWith('"')) ||
    (k.startsWith("'") && k.endsWith("'"))
  ) {
    k = k.slice(1, -1).trim()
  }
  return k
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
 * 调用 DeepSeek：从「建筑」正文归纳七个字段，**不修改原文**。
 * 需在环境变量中配置 DEEPSEEK_API_KEY。
 *
 * @param {string} architectureText
 * @returns {Promise<{
 *   dimensions: {
 *     geographic_relation: string | null
 *     cultural_tags: string | null
 *     form_style: string | null
 *     materials: string | null
 *     structure: string | null
 *     defensive_design: string | null
 *     cultural_symbols: string | null
 *   }
 * }>}
 */
export async function deepseekExtractBuildingDimensions(architectureText) {
  const key = normalizeApiKey(process.env.DEEPSEEK_API_KEY)
  if (!key) {
    const e = new Error('未配置 DEEPSEEK_API_KEY')
    e.code = 'MISSING_DEEPSEEK_KEY'
    throw e
  }

  const base = (process.env.DEEPSEEK_API_BASE ?? 'https://api.deepseek.com/v1').replace(/\/$/, '')
  const url = `${base}/chat/completions`
  const model = process.env.DEEPSEEK_MODEL ?? 'deepseek-chat'

  const system = `你是建筑民族志与遗产研究助手。用户会提供「建筑」维度长段正文（汉族移民岛田野/个案材料）。
请从原文中识别并归纳以下字段。须紧扣原文，不要编造原文未出现的具体事实；若某方面原文未提及，对应字段用空字符串 ""。
字段说明：
- geographic_relation：与地理区位、聚落格局、与周边山川水系或交通相关的表述（可一小段话）。
- cultural_tags：建筑文化类型标签，多个用顿号「、」连接；可选用：军事防御型、中原合院型、干栏式影响型、中西合璧型、滇南合院型、闽粤石构型、湘黔窨子屋型、客家聚居型、明代城堡型（隆里）等——仅当原文有依据时选用。
- form_style：形制、平面与体量特征。
- materials：材料与用料。
- structure：结构体系（木构、砖石等）。
- defensive_design：防御性设计或军事相关构造。
- cultural_symbols：装饰、符号、象征意义等。

只输出一个 JSON 对象，键名必须完全一致，不要 Markdown、不要代码围栏、不要解释。格式：
{"geographic_relation":"","cultural_tags":"","form_style":"","materials":"","structure":"","defensive_design":"","cultural_symbols":""}`

  const text = String(architectureText ?? '')
  if (!text.trim()) {
    const e = new Error('建筑正文为空')
    e.code = 'BAD_INPUT'
    throw e
  }

  const res = await fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${key}`,
    },
    body: JSON.stringify({
      model,
      messages: [
        { role: 'system', content: system },
        { role: 'user', content: text },
      ],
      temperature: 0.2,
      max_tokens: 8192,
    }),
  })

  const rawJson = await res.text()
  if (!res.ok) {
    let userMsg = `DeepSeek 请求失败（HTTP ${res.status}）`
    try {
      const j = JSON.parse(rawJson)
      const m = j?.error?.message
      if (res.status === 402) {
        userMsg =
          'DeepSeek 账户余额不足，请在开放平台充值后再调用 API（https://platform.deepseek.com/）'
      } else if (res.status === 401) {
        userMsg = `DeepSeek API Key 无效或未通过鉴权${m ? `：${m}` : ''}`
      } else if (m) {
        userMsg = `DeepSeek：${m}`
      }
    } catch {
      userMsg += ` ${rawJson.slice(0, 300)}`
    }
    const e = new Error(userMsg)
    e.code = 'DEEPSEEK_HTTP'
    throw e
  }

  /** @type {{ choices?: { message?: { content?: string } }[] }} */
  let parsed
  try {
    parsed = JSON.parse(rawJson)
  } catch {
    const e = new Error('DeepSeek 响应不是合法 JSON')
    e.code = 'DEEPSEEK_PARSE'
    throw e
  }

  const content = parsed?.choices?.[0]?.message?.content
  if (typeof content !== 'string' || !content.trim()) {
    const e = new Error('DeepSeek 未返回正文内容')
    e.code = 'DEEPSEEK_EMPTY'
    throw e
  }

  let obj
  try {
    obj = JSON.parse(stripJsonFence(content))
  } catch {
    const e = new Error('DeepSeek 返回内容无法解析为 JSON')
    e.code = 'DEEPSEEK_JSON'
    throw e
  }

  const keys = [
    'geographic_relation',
    'cultural_tags',
    'form_style',
    'materials',
    'structure',
    'defensive_design',
    'cultural_symbols',
  ]

  /** @type {Record<string, string | null>} */
  const dimensions = {}
  for (const k of keys) {
    dimensions[k] = normText(obj[k])
  }

  return { dimensions }
}
