/**
 * 饮食关键词词表（按类型）。同一词可属多类（如糍粑、重阳酒），提取时按类分别计数写入 food 表。
 * 匹配规则：非重叠向前扫描，较长词优先需在同类内排序（避免「炒米」抢在「炒米油茶」前可选）；
 * 此处按「同类内长词优先」对每类 keywords 排序后再计数。
 */

export const FOOD_CATEGORY_ORDER = [
  '主食类',
  '肉食/副食类',
  '豆制品/素食类',
  '节庆/仪式食品',
  '调味/饮品类',
]

/** @type {Record<string, string[]>} */
const LEXICON_RAW = {
  '主食类': [
    '大米',
    '玉米',
    '小麦',
    '土豆',
    '荞麦',
    '红薯',
    '糍粑',
    '饵块',
    '米线',
    '卷粉',
    '凉糕',
    '炒米油茶',
    '玉米粑',
    '荞麦饼',
  ],
  '肉食/副食类': [
    '腊肉',
    '血豆腐',
    '腌鱼',
    '酸鱼',
    '酸肉',
    '卤鹅',
    '羊肉汤',
    '炸肝花',
    '鱼生',
    '腊味',
    '棕包炒肉',
  ],
  '豆制品/素食类': ['豆花', '霉豆腐', '酿豆腐', '豆腐笋', '印盒粑'],
  '节庆/仪式食品': ['糍粑', '粽子', '米花糖', '周岁糕', '重阳酒', '三朝酒', '油茶'],
  '调味/饮品类': ['酥油茶', '黄酒', '重阳酒', '酸食', '糟辣', '麻辣卤料'],
}

/**
 * 每类内关键词按长度降序，减少短词抢先占用区间（仍按类独立计数，主要优化同类长包含短的情形）
 */
export const LEXICON_BY_CATEGORY = Object.fromEntries(
  Object.entries(LEXICON_RAW).map(([cat, words]) => {
    const uniq = [...new Set(words)]
    uniq.sort((a, b) => b.length - a.length)
    return [cat, uniq]
  }),
)

/**
 * 在全文中的非重叠出现次数（从左到右贪心）
 * @param {string} text
 * @param {string} keyword
 */
export function countNonOverlapping(text, keyword) {
  if (!keyword || !text) return 0
  let count = 0
  let pos = 0
  while (pos <= text.length) {
    const i = text.indexOf(keyword, pos)
    if (i === -1) break
    count++
    pos = i + keyword.length
  }
  return count
}

/**
 * 对单个个案饮食文本，按类、按词输出命中（仅 hit_count>0）
 * @param {string | null | undefined} dietText
 * @returns {{ category: string, keyword: string, hit_count: number }[]}
 */
export function extractFoodHitsForCase(dietText) {
  const text = String(dietText ?? '')
  /** @type {{ category: string, keyword: string, hit_count: number }[]} */
  const out = []
  for (const category of FOOD_CATEGORY_ORDER) {
    const words = LEXICON_BY_CATEGORY[category] ?? []
    /** 已占用区间，避免同类内「炒米」与「炒米油茶」重复计（长词优先扫一遍） */
    const used = []
    const markUsed = (start, len) => {
      used.push([start, start + len])
    }
    const isOverlap = (start, end) =>
      used.some(([a, b]) => !(end <= a || start >= b))

    for (const keyword of words) {
      let pos = 0
      let hit = 0
      while (pos <= text.length) {
        const i = text.indexOf(keyword, pos)
        if (i === -1) break
        const end = i + keyword.length
        if (!isOverlap(i, end)) {
          hit++
          markUsed(i, keyword.length)
          pos = end
        } else {
          pos = i + 1
        }
      }
      if (hit > 0) out.push({ category, keyword, hit_count: hit })
    }
  }
  return out
}
