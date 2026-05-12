import type { ResourceRow } from '../../types/resource'
import {
  fileKindFromUrl,
  partitionResourcesForExportPrint,
  resourceAbsoluteUrl,
} from '../../utils/resourceAppendixForPrint'

/** PDF 附录屏外截图：分区顺序与个案弹窗一致 */
export function ResourceAppendixPdfCaptureBlock({ rows }: { rows: ResourceRow[] }) {
  if (!rows.length) return null
  const { media, links, docs } = partitionResourcesForExportPrint(rows)
  const renderFileBlock = (r: ResourceRow) => {
    const abs = resourceAbsoluteUrl(r.url)
    const label = (r.title ?? '').trim() || '附件'
    const meta = [r.island_case, r.subcategory].filter(Boolean).join(' · ')
    const k = fileKindFromUrl(r.url)
    return (
      <div key={r.id} style={{ marginBottom: 14 }}>
        <div style={{ fontSize: 12, color: '#666', marginBottom: 4 }}>{meta}</div>
        <div style={{ fontWeight: 600, marginBottom: 6 }}>{label}</div>
        {k === 'image' ?
          <img
            src={abs}
            alt={label}
            style={{
              maxWidth: '100%',
              maxHeight: 420,
              objectFit: 'contain',
              display: 'block',
            }}
          />
        : k === 'video' ?
          <>
            <div
              style={{
                wordBreak: 'break-all',
                fontSize: 12,
                lineHeight: 1.5,
                marginBottom: 8,
                padding: 8,
                background: '#f9f9f9',
                border: '1px solid #e8e8e8',
                borderRadius: 6,
              }}
            >
              <div style={{ fontWeight: 600, marginBottom: 4 }}>视频地址（截图无法内嵌画面）</div>
              <div>{abs}</div>
            </div>
            <video controls src={abs} style={{ maxWidth: '100%', maxHeight: 220 }} />
          </>
        : k === 'pdf' ?
          <>
            <div
              style={{
                wordBreak: 'break-all',
                fontSize: 12,
                lineHeight: 1.5,
                marginBottom: 8,
                padding: 8,
                background: '#f9f9f9',
                border: '1px solid #e8e8e8',
                borderRadius: 6,
              }}
            >
              <div style={{ fontWeight: 600, marginBottom: 4 }}>PDF 文件地址（截图无法内嵌阅读器）</div>
              <div>{abs}</div>
            </div>
            <iframe
              title={label}
              src={abs}
              style={{ width: '100%', height: 280, border: '1px solid #ddd' }}
            />
          </>
        : <div style={{ wordBreak: 'break-all', fontSize: 12 }}>{abs}</div>}
      </div>
    )
  }
  const sectionTitle = (t: string, opts?: { isFirst?: boolean }) => (
    <div
      style={{
        fontSize: 15,
        fontWeight: 600,
        marginTop: opts?.isFirst ? 4 : 14,
        marginBottom: 8,
        borderBottom: '1px solid #f0f0f0',
        paddingBottom: 4,
      }}
    >
      {t}
    </div>
  )
  let firstSec = true
  const title = (t: string) => {
    const el = sectionTitle(t, { isFirst: firstSec })
    firstSec = false
    return el
  }
  return (
    <>
      {media.length > 0 ?
        <>
          {title('图片与视频')}
          {media.map((r) => renderFileBlock(r))}
        </>
      : null}
      {links.length > 0 ?
        <>
          {title('外部链接')}
          {links.map((r) => {
            const abs = resourceAbsoluteUrl(r.url)
            const label = (r.title ?? '').trim() || '链接'
            const meta = [r.island_case, r.subcategory].filter(Boolean).join(' · ')
            return (
              <div key={r.id} style={{ marginBottom: 14 }}>
                <div style={{ fontSize: 12, color: '#666', marginBottom: 4 }}>{meta}</div>
                <div style={{ fontWeight: 600, marginBottom: 4 }}>{label}</div>
                <div style={{ wordBreak: 'break-all', color: '#1a1a1a', fontSize: 12 }}>{abs}</div>
              </div>
            )
          })}
        </>
      : null}
      {docs.length > 0 ?
        <>
          {title('附件文档')}
          {docs.map((r) => renderFileBlock(r))}
        </>
      : null}
    </>
  )
}
