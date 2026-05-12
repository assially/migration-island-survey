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

 * 从「宗教信仰」正文归纳礼制保留程度、与中原/周边异同、仪式环节结构。

 * 需在环境变量中配置 DEEPSEEK_API_KEY。

 *

 * @param {string} religiousBeliefText

 * @returns {Promise<{

 *   preservation_level: string | null

 *   central_surrounding_diff: string | null

 *   ceremony_stages: { category: string; steps: string[] }[]

 * }>}

 */

export async function deepseekExtractReligionStructured(religiousBeliefText) {

  const key = normalizeApiKey(process.env.DEEPSEEK_API_KEY)

  if (!key) {

    const e = new Error('未配置 DEEPSEEK_API_KEY')

    e.code = 'MISSING_DEEPSEEK_KEY'

    throw e

  }



  const base = (process.env.DEEPSEEK_API_BASE ?? 'https://api.deepseek.com/v1').replace(/\/$/, '')

  const url = `${base}/chat/completions`

  const model = process.env.DEEPSEEK_MODEL ?? 'deepseek-chat'



  const system = `你是汉族移民岛田野材料研究助手。用户会提供「宗教信仰」维度长段正文（信仰体系、祖先崇拜、佛道与民间信仰、祭祀习俗、庙会醮仪等）。

请从原文归纳以下结构化信息，须紧扣原文，不要编造；若某方面原文未提及，用空字符串 "" 或空数组 []。

字段说明：

- preservation_level：礼制/祭祀礼俗在传统信仰实践中的保留程度一句话归纳（可选用：较高/中等/较低/混杂/断层 等，或结合原文的简短判断，不超过30字）。

- central_surrounding_diff：与中原礼俗、与周边少数民族或地域信仰实践的异同（可分段叙述，200–600字为宜；原文信息少则短写）。

- ceremony_stages：仪式环节结构化数组。每项含 category（大类，如：祖先祭祀、佛道法会、庙会巡游、人生关口祭祀、自然/地方神崇拜等）与 steps（该大类下的环节名称列表，按原文顺序）。



只输出一个 JSON 对象，键名必须完全一致，不要 Markdown、不要代码围栏、不要解释。格式示例：

{"preservation_level":"","central_surrounding_diff":"","ceremony_stages":[{"category":"祖先祭祀","steps":["清明祭扫","中元祭祖"]}]}`



  const text = String(religiousBeliefText ?? '')

  if (!text.trim()) {

    const e = new Error('宗教信仰正文为空')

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



  const preservation_level = normText(obj.preservation_level)

  const central_surrounding_diff = normText(obj.central_surrounding_diff)

  /** @type {{ category: string; steps: string[] }[]} */

  const ceremony_stages = []

  const rawStages = obj.ceremony_stages

  if (Array.isArray(rawStages)) {

    for (const s of rawStages) {

      if (!s || typeof s !== 'object') continue

      const cat = normText(s.category) ?? '其他'

      const stepsArr = Array.isArray(s.steps) ? s.steps : []

      const steps = stepsArr

        .map((x) => normText(x))

        .filter((x) => x != null)

      ceremony_stages.push({ category: cat, steps: /** @type {string[]} */ (steps) })

    }

  }



  return { preservation_level, central_surrounding_diff, ceremony_stages }

}

