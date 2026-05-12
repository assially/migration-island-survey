import type { ThemeConfig } from 'antd'

/** 赭陶主色：与 `index.css` 中地图附注兜底色保持一致 */
export const humanitiesPrimary = '#9d5c3c'

/** 方案 A：一笔人文 · 学术极简（主色 + 略大圆角） */
export const humanitiesMinimalTheme: ThemeConfig = {
  token: {
    colorPrimary: humanitiesPrimary,
    borderRadius: 8,
  },
}
