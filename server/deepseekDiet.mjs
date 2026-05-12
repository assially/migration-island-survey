import nodeFetch from 'node-fetch'
import { FOOD_CATEGORY_ORDER } from './foodKeywordLexicon.mjs'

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
 * 调用 DeepSeek：仅从原文抽取五类食品关键词，**不修改、不重写正文**。
 * 需在环境变量中配置 DEEPSEEK_API_KEY。
 *
 * @param {string} dietText
 * @returns {Promise<{ keywords: Record<string, string[]> }>}
 */
export async function deepseekExtractDietKeywords(dietText) {
  const key = normalizeApiKey(process.env.DEEPSEEK_API_KEY)
  if (!key) {
    const e = new Error('未配置 DEEPSEEK_API_KEY')
    e.code = 'MISSING_DEEPSEEK_KEY'
    throw e
  }

  const base = (process.env.DEEPSEEK_API_BASE ?? 'https://api.deepseek.com/v1').replace(/\/$/, '')
  const url = `${base}/chat/completions`
  const model = process.env.DEEPSEEK_MODEL ?? 'deepseek-chat'

  const cats = FOOD_CATEGORY_ORDER.join('、')
  const system = `你是饮食民族志助手。用户会提供「饮食」维度长段正文。
你的任务：**只从原文中识别并提取**食品、饮品、节庆食物等相关名词，归入以下五类（类名须完全一致）：${cats}。
严禁改写、摘要、润色或输出正文；不要复述原文。
只输出一个 JSON 对象，不要 Markdown、不要代码围栏、不要解释。格式严格为：
{"keywords":{"主食类":[],"肉食/副食类":[],"豆制品/素食类":[],"节庆/仪式食品":[],"调味/饮品类":[]}}
keywords 中每一类为字符串数组；词必须在用户原文中字面出现；不要重复；用词与原文完全一致（含用字）。`

  const text = String(dietText ?? '')
  if (!text.trim()) {
    const e = new Error('饮食正文为空')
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

  /** @type {Record<string, string[]>} */
  const keywords = {}
  const rawKw = obj.keywords && typeof obj.keywords === 'object' ? obj.keywords : {}
  for (const cat of FOOD_CATEGORY_ORDER) {
    const arr = rawKw[cat]
    keywords[cat] = Array.isArray(arr)
      ? [...new Set(arr.map((x) => String(x ?? '').trim()).filter(Boolean))]
      : []
  }

  return { keywords }
}
