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
 * 从用户提供的纯文本中识别「标题 + 外部链接」对（http/https），供人工确认后写入 resources。
 * @param {string} rawText
 * @returns {Promise<{ items: { title: string, url: string }[] }>}
 */
export async function deepseekExtractResourceLinks(rawText) {
  const key = normalizeApiKey(process.env.DEEPSEEK_API_KEY)
  if (!key) {
    const e = new Error('未配置 DEEPSEEK_API_KEY')
    e.code = 'MISSING_DEEPSEEK_KEY'
    throw e
  }

  const base = (process.env.DEEPSEEK_API_BASE ?? 'https://api.deepseek.com/v1').replace(/\/$/, '')
  const url = `${base}/chat/completions`
  const model = process.env.DEEPSEEK_MODEL ?? 'deepseek-chat'

  const text = String(rawText ?? '')
  if (!text.trim()) {
    const e = new Error('文本为空')
    e.code = 'BAD_INPUT'
    throw e
  }

  const system = `你是资料整理助手。用户会粘贴一段可能含有多个外部网页链接的纯文本。
任务：找出文中出现的 **http:// 或 https://** 开头的 URL，并为每条链接给出在文中对应的**资源名称/标题**（若紧邻链接前有书名号、顿号分隔的标题、或一行内的说明文字，优先用该文字作标题；否则用域名路径简写或「未命名链接」）。
要求：
- 只输出合法 JSON，不要 Markdown、不要代码围栏、不要解释。
- 格式严格为：{"items":[{"title":"字符串","url":"完整URL"}]}
- 同一 URL 只出现一次；按在文中出现的顺序排列。
- title、url 均为非空字符串；url 必须是 http 或 https。
- 若文中没有任何外链，输出 {"items":[]}`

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
        { role: 'user', content: text.slice(0, 120000) },
      ],
      temperature: 0.1,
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

  const rawItems = Array.isArray(obj.items) ? obj.items : []
  /** @type {Map<string, { title: string, url: string }>} */
  const byUrl = new Map()
  const httpRe = /^https?:\/\//i
  for (const it of rawItems) {
    if (!it || typeof it !== 'object') continue
    const u = String(it.url ?? '').trim()
    const t = String(it.title ?? '').trim().slice(0, 255)
    if (!httpRe.test(u)) continue
    const title = t || u.slice(0, 255)
    if (!byUrl.has(u)) byUrl.set(u, { title, url: u })
  }

  return { items: [...byUrl.values()] }
}
