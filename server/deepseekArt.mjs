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
 * 从「艺术文化」正文（及可选历史脉络）归纳非遗、艺术形式、来源地标签与个案特色。
 * @param {string} artCultureText
 * @param {string} [historicalContextText]
 */
export async function deepseekExtractArtStructured(artCultureText, historicalContextText) {
  const key = normalizeApiKey(process.env.DEEPSEEK_API_KEY)
  if (!key) {
    const e = new Error('未配置 DEEPSEEK_API_KEY')
    e.code = 'MISSING_DEEPSEEK_KEY'
    throw e
  }

  const base = (process.env.DEEPSEEK_API_BASE ?? 'https://api.deepseek.com/v1').replace(/\/$/, '')
  const url = `${base}/chat/completions`
  const model = process.env.DEEPSEEK_MODEL ?? 'deepseek-chat'

  const art = String(artCultureText ?? '').trim()
  if (!art) {
    const e = new Error('艺术文化正文为空')
    e.code = 'BAD_INPUT'
    throw e
  }
  const hist = String(historicalContextText ?? '').trim()

  const system = `你是汉族移民岛田野材料研究助手。用户会提供「艺术文化」维度正文（传统艺术、民间技艺、戏曲音乐等），可选附带「历史脉络」节选。
请归纳以下结构化信息，须紧扣原文，不要编造；未提及的用空数组 [] 或空字符串 ""。
字段说明：
- ich_items：非物质文化遗产相关条目。每项含 name（如：安顺地戏、建水花灯）、level（国家级/省级/市县级/未标注/文献未称非遗 等，按原文表述简短概括）。
- art_forms：艺术形式列表。每项含 name（具体形式或技艺名）、category（可选大类：戏曲/音乐/舞蹈/工艺/美术/口头传统/其他）。
- migration_origin_tags：与移民来源、祖源地、军籍民系相关的地理或文化标签（如：江淮、江南、南京、江西、湖广、中原、闽南、客家）。优先从正文与历史脉络中提炼；2–8 个短语为宜。
- case_highlights：该个案在艺术文化上的特色提炼，80–400 字。

只输出一个 JSON 对象，键名必须完全一致，不要 Markdown、不要代码围栏、不要解释。格式示例：
{"ich_items":[{"name":"地戏","level":"国家级"}],"art_forms":[{"name":"地戏","category":"戏曲"}],"migration_origin_tags":["江淮"],"case_highlights":""}`

  const userContent = hist
    ? `【艺术文化】\n${art}\n\n【历史脉络（节选）】\n${hist}`
    : `【艺术文化】\n${art}`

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
        { role: 'user', content: userContent },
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
  let outer
  try {
    outer = JSON.parse(rawJson)
  } catch {
    const e = new Error('DeepSeek 响应不是合法 JSON')
    e.code = 'DEEPSEEK_PARSE'
    throw e
  }

  const content = outer?.choices?.[0]?.message?.content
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

  /** @type {{ name: string; level?: string }[]} */
  const ich_items = []
  if (Array.isArray(obj.ich_items)) {
    for (const it of obj.ich_items) {
      if (!it || typeof it !== 'object') continue
      const name = typeof it.name === 'string' ? it.name.trim() : ''
      const level = typeof it.level === 'string' ? it.level.trim() : ''
      if (name || level) {
        ich_items.push({
          name: name || '未命名',
          ...(level ? { level } : {}),
        })
      }
    }
  }

  /** @type {{ name: string; category?: string }[]} */
  const art_forms = []
  if (Array.isArray(obj.art_forms)) {
    for (const it of obj.art_forms) {
      if (!it || typeof it !== 'object') continue
      const name = typeof it.name === 'string' ? it.name.trim() : ''
      const category = typeof it.category === 'string' ? it.category.trim() : ''
      if (name || category) {
        art_forms.push({
          name: name || '其他',
          ...(category ? { category } : {}),
        })
      }
    }
  }

  const migration_origin_tags = Array.isArray(obj.migration_origin_tags)
    ? obj.migration_origin_tags
        .map((x) => (typeof x === 'string' ? x.trim() : ''))
        .filter(Boolean)
    : []

  const ch = typeof obj.case_highlights === 'string' ? obj.case_highlights.trim() : ''

  return {
    ich_items,
    art_forms,
    migration_origin_tags,
    case_highlights: ch || null,
  }
}
