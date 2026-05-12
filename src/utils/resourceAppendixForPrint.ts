import type { FoodRow } from '../types/food'
import type { ResourceRow } from '../types/resource'
import {
  LONGLI_CASE_DIET_IMAGE_URL,
  LONGLI_CHAOMI_IMAGE_URL,
  isLongliCaseForMatrix,
  isLongliChaomiKeyword,
} from './longliFoodMatrixLinks'

/** 与 `case_diet_attachment` 表及 GET /api/case-diet-attachments 对齐 */
export type CaseDietAttachmentRow = {
  id: number
  island_case: string
  kind: string
  title: string | null
  url: string
}

/** 避免与 resources 表正数主键冲突 */
const SYNTH_ID_CASE_DIET = -1_000_000_000
const SYNTH_ID_FOOD_PHOTO = -2_000_000_000
const SYNTH_ID_LONGli_CASE_DIET_IMG_BASE = -2_950_000_000

export function caseDietAttachmentToResourceRow(a: CaseDietAttachmentRow): ResourceRow {
  const k = a.kind === 'file' ? 'file' : 'link'
  return {
    id: SYNTH_ID_CASE_DIET - a.id,
    island_case: a.island_case,
    category: '个案饮食',
    subcategory: '个案饮食附件',
    title: (a.title?.trim() || (k === 'file' ? '上传文件' : '外链')).slice(0, 255),
    url: a.url,
    resource_type: k,
  }
}

/** 当前矩阵筛选内的食品行：有配图或隆里「炒米」内置图 */
export function foodRowToDietExportResourceRow(food: FoodRow): ResourceRow | null {
  const fid = food.id
  if (typeof fid !== 'number' || !Number.isFinite(fid) || fid < 1) return null
  let url = (food.photo_path ?? '').trim()
  if (!url && isLongliChaomiKeyword(food.keyword, food.island_case)) {
    url = LONGLI_CHAOMI_IMAGE_URL
  }
  if (!url) return null
  return {
    id: SYNTH_ID_FOOD_PHOTO - fid,
    island_case: food.island_case,
    category: '食品词',
    subcategory: `饮食 · ${food.category}`,
    title: `${food.keyword}（配图）`.slice(0, 255),
    url,
    resource_type: 'file',
  }
}

function islandCaseSynthSuffix(island_case: string): number {
  let h = 0
  for (let i = 0; i < island_case.length; i++) {
    h = Math.imul(31, h) + island_case.charCodeAt(i)
  }
  return Math.abs(h) % 900_000
}

/** 与饮食个案弹窗中「隆里汉族移民 · 饮食配图」一致 */
export function longliCaseDietMatrixImageResourceRow(island_case: string): ResourceRow | null {
  if (!isLongliCaseForMatrix(island_case)) return null
  return {
    id: SYNTH_ID_LONGli_CASE_DIET_IMG_BASE - islandCaseSynthSuffix(island_case),
    island_case,
    category: '个案饮食',
    subcategory: '饮食配图（内置）',
    title: '隆里汉族移民 · 饮食配图',
    url: LONGLI_CASE_DIET_IMAGE_URL,
    resource_type: 'file',
  }
}

export function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

export function escapeAttr(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
}

export function resourceAbsoluteUrl(url: string): string {
  const u = (url ?? '').trim()
  if (!u) return ''
  if (/^https?:\/\//i.test(u)) return u
  if (u.startsWith('//')) return `${window.location.protocol}${u}`
  if (u.startsWith('/')) return `${window.location.origin}${u}`
  return `${window.location.origin}/${u.replace(/^\//, '')}`
}

export function fileKindFromUrl(url: string): 'image' | 'video' | 'pdf' | 'other' {
  const path = url.split('?')[0].toLowerCase()
  if (/\.(jpg|jpeg|png|gif|webp|bmp)$/i.test(path)) return 'image'
  if (/\.(mp4|webm|ogg)$/i.test(path)) return 'video'
  if (/\.pdf$/i.test(path)) return 'pdf'
  return 'other'
}

function isResourceFileMedia(url: string): boolean {
  const k = fileKindFromUrl(url)
  return k === 'image' || k === 'video'
}

/** 与 BuildingAttachmentsPanel partitionDocsAndMedia 一致：图片与视频 vs 附件文档 */
export function partitionResourcesForExportPrint(resources: ResourceRow[]): {
  media: ResourceRow[]
  links: ResourceRow[]
  docs: ResourceRow[]
} {
  const links = resources.filter((r) => r.resource_type === 'link')
  const files = resources.filter((r) => r.resource_type === 'file')
  const media = files.filter((r) => isResourceFileMedia(r.url))
  const docs = files.filter((r) => !isResourceFileMedia(r.url))
  const sortByCaseThenId = (a: ResourceRow, b: ResourceRow) => {
    const c = a.island_case.localeCompare(b.island_case, 'zh-Hans-CN')
    if (c !== 0) return c
    return a.id - b.id
  }
  media.sort(sortByCaseThenId)
  links.sort(sortByCaseThenId)
  docs.sort(sortByCaseThenId)
  return { media, links, docs }
}

function resourceAppendixRowHtml(r: ResourceRow): string {
  const abs = resourceAbsoluteUrl(r.url)
  if (!abs) return ''
  const title = escapeHtml(
    (r.title ?? '').trim() || (r.resource_type === 'link' ? '链接' : '附件'),
  )
  const lineMeta = escapeHtml([r.island_case, r.subcategory].filter(Boolean).join(' · '))
  if (r.resource_type === 'link') {
    return `<div class="res" style="margin-bottom:16px"><div class="res-meta">${lineMeta}</div><strong>${title}</strong><br/><a href="${escapeAttr(abs)}">${escapeHtml(abs)}</a></div>`
  }
  if (r.resource_type === 'file') {
    const k = fileKindFromUrl(r.url)
    if (k === 'image') {
      return `<div class="res" style="margin-bottom:16px"><div class="res-meta">${lineMeta}</div><strong>${title}</strong><br/><img src="${escapeAttr(abs)}" alt="" style="max-width:100%;height:auto"/></div>`
    }
    if (k === 'video') {
      return `<div class="res" style="margin-bottom:16px"><div class="res-meta">${lineMeta}</div><strong>${title}</strong><p style="margin:8px 0;font-size:12px;word-break:break-all"><a href="${escapeAttr(abs)}">${escapeHtml(abs)}</a>（打印时若画面空白请用链接打开）</p><video controls src="${escapeAttr(abs)}" style="max-width:100%;max-height:360px"></video></div>`
    }
    if (k === 'pdf') {
      return `<div class="res" style="margin-bottom:16px"><div class="res-meta">${lineMeta}</div><strong>${title}</strong><p style="margin:8px 0;font-size:12px;word-break:break-all"><a href="${escapeAttr(abs)}">${escapeHtml(abs)}</a>（打印时若内嵌空白请用链接打开 PDF）</p><iframe src="${escapeAttr(abs)}" style="width:100%;height:420px;border:1px solid #eee"></iframe></div>`
    }
    return `<div class="res" style="margin-bottom:16px"><div class="res-meta">${lineMeta}</div><strong>${title}</strong><br/><a href="${escapeAttr(abs)}">${escapeHtml(abs)}</a></div>`
  }
  return ''
}

/** 浏览器打印预览：分区顺序与个案弹窗一致 */
export function buildResourceAppendixPrintHtml(rows: ResourceRow[]): string {
  if (!rows.length) return ''
  const { media, links, docs } = partitionResourcesForExportPrint(rows)
  const blocks: string[] = []
  const pushSec = (heading: string, list: ResourceRow[]) => {
    if (!list.length) return
    const inner = list.map((r) => resourceAppendixRowHtml(r)).join('')
    blocks.push(
      `<h4 class="apx-sec">${escapeHtml(heading)}</h4><div class="apx-sec-body">${inner}</div>`,
    )
  }
  pushSec('图片与视频', media)
  pushSec('外部链接', links)
  pushSec('附件文档', docs)
  return blocks.join('')
}

export async function waitForImages(el: HTMLElement | null): Promise<void> {
  if (!el) return
  const imgs = [...el.querySelectorAll('img')]
  await Promise.all(
    imgs.map(
      (img) =>
        img.complete ?
          Promise.resolve()
        : new Promise<void>((resolve) => {
            img.onload = () => resolve()
            img.onerror = () => resolve()
          }),
    ),
  )
}
