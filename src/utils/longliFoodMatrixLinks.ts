/** 与 sql/food 中个案名一致；配图 URL 见 src/media/longliFoodImages.ts（public/longli-food，npm run sync:longli-food-media） */
export const LONGLI_CASE_NAME_FOR_MEDIA = '隆里汉族移民'

export { LONGLI_CASE_DIET_IMAGE_URL, LONGLI_CHAOMI_IMAGE_URL } from '../media/longliFoodImages'

export function isLongliCaseForMatrix(islandCase: string): boolean {
  return islandCase === LONGLI_CASE_NAME_FOR_MEDIA
}

/** 仅精确匹配「炒米」，不含炒米油茶、炒米圆子等 */
export function isLongliChaomiKeyword(keyword: string, islandCase: string): boolean {
  return islandCase === LONGLI_CASE_NAME_FOR_MEDIA && keyword === '炒米'
}
