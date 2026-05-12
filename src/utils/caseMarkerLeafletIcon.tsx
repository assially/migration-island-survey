import { EnvironmentOutlined } from '@ant-design/icons'
import L from 'leaflet'
import { renderToStaticMarkup } from 'react-dom/server'
import { MIGRATION_TYPE_SHADOW_FALLBACK } from './migrationTypeShadowColors'

/** 与 Element Plus「地点」标相当：antd EnvironmentOutlined */
export const CASE_MARKER_ICON_PX = 18

const caseMarkerIconCache = new Map<string, L.DivIcon>()
const caseMarkerGlyphCache = new Map<string, string>()

function escapeHtmlAttr(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
    .replace(/</g, '&lt;')
}

export function getCaseMarkerGlyphHtml(color: string): string {
  const c = color || MIGRATION_TYPE_SHADOW_FALLBACK
  let html = caseMarkerGlyphCache.get(c)
  if (!html) {
    html = renderToStaticMarkup(
      <EnvironmentOutlined
        style={{
          fontSize: CASE_MARKER_ICON_PX,
          color: c,
        }}
      />,
    )
    caseMarkerGlyphCache.set(c, html)
  }
  return html
}

/**
 * 空间与地理 / 历史脉络地图共用的个案地点 DivIcon（针形 EnvironmentOutlined）
 */
/**
 * 多案导出：针标旁序号 + 个案名缩略，与地图左下角图例、右侧说明编号一致。
 * 不做缓存（导出频次低、标题多变）。
 */
export function buildCaseMarkerIconWithExportIndex(
  color: string,
  title: string,
  exportIndex: number,
): L.DivIcon {
  const c = color || MIGRATION_TYPE_SHADOW_FALLBACK
  const glyph = getCaseMarkerGlyphHtml(c)
  const badge = exportIndex > 99 ? '99' : String(exportIndex)
  const safeTitle = escapeHtmlAttr(title)
  const short = escapeHtmlAttr(
    title.length > 36 ? `${title.slice(0, 34)}…` : title,
  )
  return L.divIcon({
    className: 'island-case-marker-icon island-case-marker-icon--export-index',
    html: `<div class="island-case-marker-export-bundle" title="${safeTitle}">
      <div class="island-case-marker-export-bundle__label">${short}</div>
      <div class="island-case-marker-export-bundle__pinrow">
        <span class="island-case-marker-export-bundle__badge">${badge}</span>
        <div class="island-case-marker-wrap">${glyph}</div>
      </div>
    </div>`,
    iconSize: [100, 52],
    iconAnchor: [50, 52],
    popupAnchor: [0, -52],
  })
}

/** 导出截图：定位点上方固定显示个案名（无序号），供单案或需强调名称时打印 */
export function buildCaseMarkerIconWithCaseNameLabel(
  color: string,
  title: string,
): L.DivIcon {
  const c = color || MIGRATION_TYPE_SHADOW_FALLBACK
  const glyph = getCaseMarkerGlyphHtml(c)
  const safeTitle = escapeHtmlAttr(title)
  const short = escapeHtmlAttr(
    title.length > 44 ? `${title.slice(0, 42)}…` : title,
  )
  return L.divIcon({
    className:
      'island-case-marker-icon island-case-marker-icon--export-index island-case-marker-icon--name-label-only',
    html: `<div class="island-case-marker-export-bundle island-case-marker-export-bundle--name-only" title="${safeTitle}">
      <div class="island-case-marker-export-bundle__label island-case-marker-export-bundle__label--print">${short}</div>
      <div class="island-case-marker-export-bundle__pinrow island-case-marker-export-bundle__pinrow--solo">
        <div class="island-case-marker-wrap">${glyph}</div>
      </div>
    </div>`,
    iconSize: [120, 58],
    iconAnchor: [60, 58],
    popupAnchor: [0, -58],
  })
}

export function getCaseMarkerIcon(
  color: string,
  title: string,
  options?: { emphasized?: boolean },
): L.DivIcon {
  const emphasized = Boolean(options?.emphasized)
  const c = color || MIGRATION_TYPE_SHADOW_FALLBACK
  const key = `${c}\0${title}\0${emphasized ? '1' : '0'}`
  let icon = caseMarkerIconCache.get(key)
  if (!icon) {
    const t = escapeHtmlAttr(title)
    const glyph = getCaseMarkerGlyphHtml(c)
    const wrapClass = emphasized ?
        'island-case-marker-wrap island-case-marker-wrap--emphasized'
      : 'island-case-marker-wrap'
    icon = L.divIcon({
      className: 'island-case-marker-icon',
      html: `<div class="${wrapClass}" title="${t}">${glyph}</div>`,
      iconSize: [CASE_MARKER_ICON_PX, CASE_MARKER_ICON_PX],
      iconAnchor: [CASE_MARKER_ICON_PX / 2, CASE_MARKER_ICON_PX],
      popupAnchor: [0, -CASE_MARKER_ICON_PX],
    })
    caseMarkerIconCache.set(key, icon)
  }
  return icon
}
