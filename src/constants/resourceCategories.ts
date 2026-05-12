/** 资源大类（写入 resources.category） */
export const RESOURCE_CATEGORY_VALUES = [
  '资讯报道',
  '地方史料',
  '研究专著',
  '学术论文',
  '影像图志',
] as const
export type ResourceMajorCategory = (typeof RESOURCE_CATEGORY_VALUES)[number]
export const RESOURCE_CATEGORY_OPTIONS = RESOURCE_CATEGORY_VALUES.map((value) => ({
  value,
  label: value,
}))
/** 解析/新增行、各分析模块写入 resources 时的默认大类 */
export const RESOURCE_DEFAULT_CATEGORY: ResourceMajorCategory = '资讯报道'

/** 未指定子类时的默认值（与各模块 props 的默认子类一致） */
export const RESOURCE_DEFAULT_SUBCATEGORY = '建筑文化'
export const RESOURCE_MODULE_DEFAULT_CATEGORY = RESOURCE_DEFAULT_CATEGORY
/** 常见子类；可手工输入其它值 */
export const RESOURCE_SUBCATEGORY_SUGGESTIONS = [
  '建筑文化',
  '艺术文化',
  '宗教信仰',
  '人生仪礼',
  '服饰文化',
  '方言文化',
  '民俗文化',
  '饮食',
  '历史起源',
] as const

export function isResourceMajorCategory(v: string): v is ResourceMajorCategory {
  return (RESOURCE_CATEGORY_VALUES as readonly string[]).includes(v)
}
