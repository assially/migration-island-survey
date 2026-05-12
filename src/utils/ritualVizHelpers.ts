/**
 * 轻量可视化辅助：非学术判定，仅用于界面提示与分布展示。
 */

export type PreservationViz = {
  percent: number
  status: 'success' | 'normal' | 'exception' | 'active'
  summary: string
}

/** 从礼制保留程度短语文本推断进度条与语义色 */
export function scorePreservationLevel(text: string | null | undefined): PreservationViz {
  const t = String(text ?? '').trim()
  if (!t) {
    return { percent: 0, status: 'normal', summary: '暂无归纳，可在下方填写或运行 AI 归纳' }
  }
  if (/极低|很弱|消解|淡化|罕|式微|消解/.test(t)) {
    return { percent: 16, status: 'exception', summary: '表述偏：礼制色彩较弱或淡化' }
  }
  if (/低|较弱|有限|部分|不多/.test(t)) {
    return { percent: 35, status: 'exception', summary: '表述偏：保留有限' }
  }
  if (/中|一般|兼有|混合|间于/.test(t)) {
    return { percent: 52, status: 'normal', summary: '表述偏：程度居中或兼采' }
  }
  if (/高|较强|显著|严谨|古朴|完整|鲜明|突出/.test(t)) {
    return { percent: 86, status: 'success', summary: '表述偏：礼制要素较显' }
  }
  return { percent: 48, status: 'active', summary: '综合表述（未匹配固定档位词）' }
}
