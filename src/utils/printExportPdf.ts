import html2canvas from 'html2canvas'
import L from 'leaflet'
import { PDFDocument } from 'pdf-lib'

/** A4 横向（pt） */
const PAGE_W = 841.89
const PAGE_H = 595.28
const MARGIN = 36

/**
 * 多页 PDF：每页一张 PNG（同 A4 横向缩放规则）；中文标题写入文档元数据。
 */
export async function buildPrintExportPdfFromPngPages(
  mapPngDataUrls: string[],
  docTitle: string,
): Promise<Blob> {
  const pngChunks: Uint8Array[] = []
  for (const mapPngDataUrl of mapPngDataUrls) {
    const m = mapPngDataUrl.match(/^data:image\/png;base64,(.+)$/i)
    if (!m) continue
    pngChunks.push(Uint8Array.from(atob(m[1]), (c) => c.charCodeAt(0)))
  }
  if (!pngChunks.length) throw new Error('截图为空或格式不是 PNG')

  const pdfDoc = await PDFDocument.create()
  pdfDoc.setTitle(docTitle)
  pdfDoc.setSubject(`导出时间 ${new Date().toLocaleString('zh-CN', { hour12: false })}`)

  for (const pngBytes of pngChunks) {
    const pngImage = await pdfDoc.embedPng(pngBytes)
    const page = pdfDoc.addPage([PAGE_W, PAGE_H])
    const iw = pngImage.width
    const ih = pngImage.height
    const maxW = PAGE_W - MARGIN * 2
    const maxH = PAGE_H - MARGIN * 2
    const scale = Math.min(maxW / iw, maxH / ih)
    const w = iw * scale
    const h = ih * scale
    const x = (PAGE_W - w) / 2
    const y = (PAGE_H - h) / 2
    page.drawImage(pngImage, { x, y, width: w, height: h })
  }

  const bytes = await pdfDoc.save()
  return new Blob([new Uint8Array(bytes)], { type: 'application/pdf' })
}

/**
 * 单页 PDF：嵌入一张 PNG；中文标题写入文档元数据。
 */
export async function buildPrintExportPdfFromPng(
  mapPngDataUrl: string,
  docTitle: string,
): Promise<Blob> {
  return buildPrintExportPdfFromPngPages([mapPngDataUrl], docTitle)
}

export type CaptureLeafletOptions = {
  /** 在 html2canvas 之前调用（例如临时展开 overflow 以截全量侧栏文字） */
  beforeRasterize?: () => void | Promise<void>
  /** 与 beforeRasterize 成对恢复 DOM（在 finally 中调用） */
  afterRasterize?: () => void | Promise<void>
}

/** 截图前同步 Leaflet 尺寸，减轻瓦片与覆盖物错位 */
export async function captureLeafletWrapToPngDataUrl(
  wrapEl: HTMLElement,
  leafletMap: L.Map | null,
  opts?: CaptureLeafletOptions,
): Promise<string> {
  leafletMap?.invalidateSize({ animate: false })
  await new Promise<void>((r) => requestAnimationFrame(() => r()))
  await new Promise<void>((r) => setTimeout(r, 300))
  leafletMap?.invalidateSize({ animate: false })
  leafletMap?.eachLayer((layer) => {
    const p = layer as { redraw?: () => void }
    if (typeof p.redraw === 'function') p.redraw()
  })
  await new Promise<void>((r) => setTimeout(r, 120))

  try {
    await opts?.beforeRasterize?.()
    const canvas = await html2canvas(wrapEl, {
      useCORS: true,
      backgroundColor: '#ffffff',
      scale: Math.min(2, window.devicePixelRatio || 1),
      logging: false,
      foreignObjectRendering: false,
      ignoreElements: (node) =>
        node instanceof HTMLElement &&
        node.classList.contains('leaflet-control-container'),
    })
    return canvas.toDataURL('image/png')
  } finally {
    await opts?.afterRasterize?.()
  }
}

/**
 * 将节点内 `<img>` 的地址换成本地 data URL，避免 html2canvas 因跨域或未返回 CORS 头而画出空白。
 * 仅处理 `image/*` 响应；失败则保留原 `src`。
 */
export async function inlineImagesForHtml2Canvas(root: HTMLElement): Promise<void> {
  const imgs = [...root.querySelectorAll('img')]
  await Promise.all(
    imgs.map(async (img) => {
      const src = (img.getAttribute('src') ?? '').trim()
      if (!src || src.startsWith('data:')) return
      try {
        const res = await fetch(src, { credentials: 'omit', mode: 'cors' })
        if (!res.ok) return
        const blob = await res.blob()
        if (!blob.size) return
        const dataUrl = await new Promise<string>((resolve, reject) => {
          const fr = new FileReader()
          fr.onload = () => resolve(String(fr.result))
          fr.onerror = () => reject(fr.error)
          fr.readAsDataURL(blob)
        })
        await new Promise<void>((resolve) => {
          const done = () => resolve()
          img.onload = done
          img.onerror = done
          img.removeAttribute('crossorigin')
          img.src = dataUrl
          if (img.complete && img.naturalWidth > 0) done()
        })
      } catch {
        /* 保留原图，由 html2canvas 尽力绘制 */
      }
    }),
  )
}

/** 普通 DOM 区域截图（无 Leaflet），用于表格等静态内容导出 PDF */
export async function captureDomToPngDataUrl(el: HTMLElement): Promise<string> {
  const canvas = await html2canvas(el, {
    useCORS: true,
    backgroundColor: '#ffffff',
    scale: Math.min(2, window.devicePixelRatio || 1),
    logging: false,
    foreignObjectRendering: false,
  })
  return canvas.toDataURL('image/png')
}
