import {
  FilePdfOutlined,
  FileTextOutlined,
  LinkOutlined,
  PaperClipOutlined,
  PictureOutlined,
} from '@ant-design/icons'
import { App, Button, Image, Input, Modal, Popconfirm, Space, Typography, Upload } from 'antd'
import type { UploadProps } from 'antd/es/upload'
import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import type { BuildingRow } from '../../types/building'
import type { ResourceRow } from '../../types/resource'
import { apiUrl } from '../../utils/apiBase'
import { useAuthStore } from '../../stores/useAuthStore'
import { RESOURCE_MODULE_DEFAULT_CATEGORY } from '../../constants/resourceCategories'

async function parseApiError(res: Response): Promise<string> {
  try {
    const j = (await res.json()) as { error?: string }
    if (j?.error) return j.error
  } catch {
    /* ignore */
  }
  return `${res.status} ${res.statusText}`
}

function jsonAuthHeaders(token: string): HeadersInit {
  return { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }
}

/** 附件标题：与所选文件名一致（不含路径） */
function fileBaseTitle(file: File): string {
  const n = typeof file.name === 'string' ? file.name.trim() : ''
  return n ? n.slice(0, 255) : '附件'
}

function fileKindFromUrl(url: string): 'image' | 'video' | 'pdf' | 'other' {
  const path = url.split('?')[0].toLowerCase()
  if (/\.(jpg|jpeg|png|gif|webp|bmp)$/i.test(path)) return 'image'
  if (/\.(mp4|webm|ogg)$/i.test(path)) return 'video'
  if (/\.pdf$/i.test(path)) return 'pdf'
  return 'other'
}

function isMediaUrl(url: string): boolean {
  const k = fileKindFromUrl(url)
  return k === 'image' || k === 'video'
}

function partitionDocsAndMedia<T extends { url: string }>(rows: T[]): { docs: T[]; media: T[] } {
  const docs: T[] = []
  const media: T[] = []
  for (const r of rows) {
    if (isMediaUrl(r.url)) media.push(r)
    else docs.push(r)
  }
  return { docs, media }
}

/** resources 表默认子类；各模块可通过 props 覆盖 */
const DEFAULT_CULTURE_SUB = '建筑文化'

const docFilenameWrap: CSSProperties = {
  whiteSpace: 'normal',
  wordBreak: 'break-word',
  overflowWrap: 'anywhere',
}

function BuildingFilePreview({
  url,
  title,
  variant = 'default',
  /** 已在列表上方展示文件名时隐藏 PDF 行内标题，避免重复 */
  hideInlinePdfTitle = false,
}: {
  url: string
  title: string | null
  /** strip：横向滚动条内紧凑预览 */
  variant?: 'default' | 'strip'
  hideInlinePdfTitle?: boolean
}) {
  const [pdfOpen, setPdfOpen] = useState<{ title: string; u: string } | null>(null)
  const k = fileKindFromUrl(url)
  const strip = variant === 'strip'

  if (k === 'image') {
    return (
      <Image
        src={url}
        alt={title ?? ''}
        style={
          strip
            ? { width: '100%', height: 132, objectFit: 'cover', borderRadius: 6 }
            : { maxWidth: '100%', maxHeight: 200, objectFit: 'contain' }
        }
        preview={{ movable: true }}
      />
    )
  }
  if (k === 'video') {
    return (
      <video
        controls
        src={url}
        style={
          strip
            ? { width: '100%', maxHeight: 180, borderRadius: 6, background: '#000' }
            : { maxWidth: '100%', maxHeight: 240 }
        }
      >
        <track kind="captions" />
      </video>
    )
  }
  if (k === 'pdf') {
    return (
      <>
        <Space wrap align="start" style={{ width: '100%' }}>
          <FilePdfOutlined style={{ flexShrink: 0, marginTop: 4 }} />
          {!hideInlinePdfTitle ? (
            <Typography.Text style={{ ...docFilenameWrap, flex: '1 1 auto', minWidth: 0 }}>
              {title || 'PDF'}
            </Typography.Text>
          ) : (
            <Typography.Text type="secondary" style={{ fontSize: 12 }}>
              PDF
            </Typography.Text>
          )}
          <Button type="link" size="small" onClick={() => setPdfOpen({ title: title || 'PDF', u: url })}>
            内嵌预览
          </Button>
          <Typography.Link href={url} target="_blank" rel="noreferrer">
            新窗口打开
          </Typography.Link>
        </Space>
        <Modal
          title={pdfOpen?.title}
          open={pdfOpen != null}
          onCancel={() => setPdfOpen(null)}
          footer={null}
          width="min(960px, 96vw)"
          destroyOnHidden
        >
          {pdfOpen ? (
            <iframe
              title={pdfOpen.title}
              src={pdfOpen.u}
              style={{ width: '100%', height: '72vh', border: 'none' }}
            />
          ) : null}
        </Modal>
      </>
    )
  }
  return (
    <Typography.Link href={url} target="_blank" rel="noreferrer">
      <PaperClipOutlined /> 打开 / 下载
    </Typography.Link>
  )
}

type FileAttachmentRow = { id: number; url: string; title: string | null }

type SplitFilesMode = 'both' | 'docs' | 'media'

/** 先文档列表，再图片与视频横向滚动（避免纵向平铺占满屏幕） */
function SplitFileAttachmentsList({
  rows,
  renderRowActions,
  showTitleAboveDocs = false,
  /** both：文档 + 媒体；docs / media：仅渲染对应块（用于弹窗分区） */
  mode = 'both',
}: {
  rows: FileAttachmentRow[]
  renderRowActions: (row: FileAttachmentRow) => ReactNode
  /** building 表附件：在文档行上方显示文件名 */
  showTitleAboveDocs?: boolean
  mode?: SplitFilesMode
}) {
  const { docs, media } = partitionDocsAndMedia(rows)
  const showDocs = mode !== 'media' && docs.length > 0
  const showMedia = mode !== 'docs' && media.length > 0
  const innerHeading = mode === 'both'

  return (
    <Space direction="vertical" size={12} style={{ width: '100%' }}>
      {showDocs ? (
        <div>
          {innerHeading ? (
            <Typography.Text type="secondary" style={{ fontSize: 12, display: 'block', marginBottom: 8 }}>
              文档
            </Typography.Text>
          ) : null}
          <Space direction="vertical" size={10} style={{ width: '100%' }}>
            {docs.map((r) => (
              <div key={r.id} style={{ borderBottom: '1px solid #f0f0f0', paddingBottom: 10 }}>
                <Space wrap align="start" style={{ width: '100%' }}>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    {showTitleAboveDocs ? (
                      <Typography.Text
                        type="secondary"
                        style={{ fontSize: 12, display: 'block', marginBottom: 6, ...docFilenameWrap }}
                      >
                        {(r.title ?? '').trim() || r.url}
                      </Typography.Text>
                    ) : null}
                    <BuildingFilePreview
                      url={r.url}
                      title={r.title}
                      hideInlinePdfTitle={showTitleAboveDocs && fileKindFromUrl(r.url) === 'pdf'}
                    />
                  </div>
                  {renderRowActions(r)}
                </Space>
              </div>
            ))}
          </Space>
        </div>
      ) : null}
      {showMedia ? (
        <div>
          {innerHeading ? (
            <Typography.Text type="secondary" style={{ fontSize: 12, display: 'block', marginBottom: 8 }}>
              图片与视频
            </Typography.Text>
          ) : null}
          <div
            style={{
              display: 'flex',
              gap: 12,
              overflowX: 'auto',
              paddingBottom: 4,
              WebkitOverflowScrolling: 'touch',
            }}
          >
            {media.map((r) => (
              <div
                key={r.id}
                style={{
                  flex: '0 0 auto',
                  width: 220,
                  border: '1px solid #f0f0f0',
                  borderRadius: 8,
                  padding: 8,
                  background: '#fafafa',
                }}
              >
                <BuildingFilePreview variant="strip" url={r.url} title={r.title} />
                {(r.title ?? '').trim() ? (
                  <Typography.Text
                    ellipsis={{ tooltip: (r.title ?? '').trim() }}
                    style={{ fontSize: 11, display: 'block', marginTop: 6, color: 'rgba(0,0,0,0.65)' }}
                  >
                    {(r.title ?? '').trim()}
                  </Typography.Text>
                ) : null}
                <div style={{ marginTop: 6 }}>{renderRowActions(r)}</div>
              </div>
            ))}
          </div>
        </div>
      ) : null}
    </Space>
  )
}

const resourceSectionBox: CSSProperties = {
  border: '1px solid #f0f0f0',
  borderRadius: 8,
  padding: '12px 14px',
  background: '#fafafa',
}

const resourceActionInset: CSSProperties = {
  marginBottom: 12,
  padding: '10px 12px',
  background: '#fff',
  borderRadius: 6,
  border: '1px solid #e8e8e8',
}

/** 弹窗内各分区列表独立滚动，控制纵向占位 */
const resourceListScroll: CSSProperties = {
  maxHeight: 192,
  overflowY: 'auto',
  overflowX: 'hidden',
  paddingRight: 4,
  marginTop: 0,
  WebkitOverflowScrolling: 'touch',
}

const resourceMediaListScroll: CSSProperties = {
  ...resourceListScroll,
  maxHeight: 220,
  overflowX: 'auto',
}

function ResourceModalSectionTitle({ icon, title }: { icon: ReactNode; title: string }) {
  return (
    <div style={{ marginBottom: 10 }}>
      <Space align="center" size={8}>
        <span style={{ color: 'rgba(0,0,0,0.88)', fontWeight: 600, fontSize: 14 }}>{icon}</span>
        <Typography.Text strong style={{ fontSize: 14 }}>
          {title}
        </Typography.Text>
      </Space>
    </div>
  )
}

/**
 * 建筑附件：`building` 表 + 上传 / 外链（权限与饮食个案附件一致）
 */
export function BuildingAttachmentsPanel({
  islandCase,
  rows,
  onRefresh,
  /** 仅展示 resources 表指定子类外链与附件（用于个案名弹窗，不含 building 表管理与上传） */
  resourcesOnly = false,
  /** resources 表子类名（与 RESOURCE_MODULE_DEFAULT_CATEGORY 搭配），默认建筑文化 */
  cultureSubcategory = DEFAULT_CULTURE_SUB,
}: {
  islandCase: string
  rows: BuildingRow[]
  onRefresh: () => void
  resourcesOnly?: boolean
  cultureSubcategory?: string
}) {
  const cultureSub = cultureSubcategory.trim() || DEFAULT_CULTURE_SUB
  const { message } = App.useApp()
  const token = useAuthStore((s) => s.token)
  const [linkTitle, setLinkTitle] = useState('')
  const [linkUrl, setLinkUrl] = useState('')
  const [cultureRes, setCultureRes] = useState<ResourceRow[]>([])
  const [cultureLoading, setCultureLoading] = useState(false)
  /** resourcesOnly 弹窗内增删后刷新列表 */
  const [cultureFetchNonce, setCultureFetchNonce] = useState(0)

  /** 批量上传：并发请求结束后合并提示、只刷新一次列表 */
  const resourceUploadBatchRef = useRef({ active: 0, ok: 0, fail: 0 })
  const buildingUploadBatchRef = useRef({ active: 0, ok: 0, fail: 0 })

  useEffect(() => {
    let cancelled = false
    const load = async () => {
      setCultureLoading(true)
      try {
        const q = new URLSearchParams({
          island_case: islandCase,
          subcategory: cultureSub,
        })
        const res = await fetch(apiUrl(`/api/resources?${q.toString()}`))
        const j = (await res.json()) as { rows?: ResourceRow[] }
        if (!cancelled) setCultureRes(Array.isArray(j.rows) ? j.rows : [])
      } catch {
        if (!cancelled) setCultureRes([])
      } finally {
        if (!cancelled) setCultureLoading(false)
      }
    }
    void load()
    return () => {
      cancelled = true
    }
  }, [islandCase, cultureSub, cultureFetchNonce])

  const cultureLinks = cultureRes.filter((r) => r.resource_type === 'link')
  const cultureFiles = cultureRes.filter((r) => r.resource_type === 'file')

  const addLink = async () => {
    if (!token) return
    const u = linkUrl.trim()
    if (!u) {
      message.warning('请填写链接')
      return
    }
    const res = await fetch(apiUrl('/api/building'), {
      method: 'POST',
      headers: jsonAuthHeaders(token),
      body: JSON.stringify({
        island_case: islandCase,
        type: 'link',
        title: linkTitle.trim() || null,
        url: u,
      }),
    })
    if (!res.ok) {
      message.error(await parseApiError(res))
      return
    }
    message.success('已添加链接')
    setLinkUrl('')
    setLinkTitle('')
    onRefresh()
  }

  const uploadProps: UploadProps = {
    multiple: true,
    showUploadList: false,
    customRequest: async ({ file, onSuccess, onError }) => {
      if (!token) return
      const b = buildingUploadBatchRef.current
      if (b.active === 0) {
        b.ok = 0
        b.fail = 0
      }
      b.active++
      const fd = new FormData()
      const f = file as File
      fd.append('file', f)
      fd.append('island_case', islandCase)
      fd.append('title', fileBaseTitle(f))
      try {
        const res = await fetch(apiUrl('/api/building/upload'), {
          method: 'POST',
          headers: { Authorization: `Bearer ${token}` },
          body: fd,
        })
        if (!res.ok) throw new Error(await parseApiError(res))
        onSuccess?.(await res.json())
        b.ok++
      } catch (e) {
        b.fail++
        onError?.(e instanceof Error ? e : new Error(String(e)))
      } finally {
        b.active--
        if (b.active === 0) {
          const { ok, fail } = b
          if (ok > 0 && fail === 0) message.success(`已上传 ${ok} 个文件`)
          else if (ok > 0 && fail > 0)
            message.warning(`上传结束：成功 ${ok} 个，失败 ${fail} 个`)
          else if (fail > 0) message.error(`上传失败（${fail} 个）`)
          if (ok > 0) onRefresh()
        }
      }
    },
  }

  const addResourceLink = async () => {
    if (!token) return
    const u = linkUrl.trim()
    if (!u) {
      message.warning('请填写链接')
      return
    }
    const res = await fetch(apiUrl('/api/resources'), {
      method: 'POST',
      headers: jsonAuthHeaders(token),
      body: JSON.stringify({
        island_case: islandCase,
        category: RESOURCE_MODULE_DEFAULT_CATEGORY,
        subcategory: cultureSub,
        title: linkTitle.trim() || null,
        url: u,
        type: 'link',
        resource_type: 'link',
      }),
    })
    if (!res.ok) {
      message.error(await parseApiError(res))
      return
    }
    message.success('已保存到 resources 表')
    setLinkUrl('')
    setLinkTitle('')
    setCultureFetchNonce((n) => n + 1)
  }

  const resourceUploadProps: UploadProps = {
    multiple: true,
    showUploadList: false,
    customRequest: async ({ file, onSuccess, onError }) => {
      if (!token) return
      const b = resourceUploadBatchRef.current
      if (b.active === 0) {
        b.ok = 0
        b.fail = 0
      }
      b.active++
      const fd = new FormData()
      const f = file as File
      fd.append('file', f)
      fd.append('island_case', islandCase)
      fd.append('title', fileBaseTitle(f))
      fd.append('into', 'resources')
      fd.append('category', RESOURCE_MODULE_DEFAULT_CATEGORY)
      fd.append('subcategory', cultureSub)
      try {
        const res = await fetch(apiUrl('/api/building/upload'), {
          method: 'POST',
          headers: { Authorization: `Bearer ${token}` },
          body: fd,
        })
        if (!res.ok) throw new Error(await parseApiError(res))
        onSuccess?.(await res.json())
        b.ok++
      } catch (e) {
        b.fail++
        onError?.(e instanceof Error ? e : new Error(String(e)))
      } finally {
        b.active--
        if (b.active === 0) {
          const { ok, fail } = b
          if (ok > 0 && fail === 0)
            message.success(`已上传 ${ok} 个文件并写入 resources 表`)
          else if (ok > 0 && fail > 0)
            message.warning(`上传结束：成功 ${ok} 个，失败 ${fail} 个（已写入 resources）`)
          else if (fail > 0) message.error(`上传失败（${fail} 个）`)
          if (ok > 0) setCultureFetchNonce((n) => n + 1)
        }
      }
    },
  }

  const deleteResourceRow = async (id: number) => {
    if (!token) return
    const res = await fetch(apiUrl(`/api/resources/${id}`), {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${token}` },
    })
    if (!res.ok) {
      message.error(await parseApiError(res))
      return
    }
    message.success('已删除')
    setCultureFetchNonce((n) => n + 1)
  }

  const hasCulture = cultureLinks.length > 0 || cultureFiles.length > 0

  const buildingLinkRows = rows.filter((a) => (a.url ?? '').trim() && a.type === 'link')
  const buildingFileRows = rows.filter((a) => (a.url ?? '').trim() && a.type === 'file')

  if (resourcesOnly) {
    const resourceFileRows = cultureFiles.map((r) => ({ id: r.id, url: r.url, title: r.title }))
    const { docs: resourceDocRows, media: resourceMediaRows } = partitionDocsAndMedia(resourceFileRows)
    const resourceFileDeleteActions = (r: FileAttachmentRow) =>
      token ? (
        <Popconfirm title="从 resources 表删除此条？" onConfirm={() => void deleteResourceRow(r.id)}>
          <Button size="small" danger type="link">
            删除
          </Button>
        </Popconfirm>
      ) : null

    return (
      <div>
        {cultureLoading ? (
          <Typography.Text type="secondary" style={{ fontSize: 12 }}>
            加载中…
          </Typography.Text>
        ) : (
          <Space direction="vertical" size={16} style={{ width: '100%' }}>
            <div style={resourceSectionBox}>
              <ResourceModalSectionTitle icon={<PictureOutlined />} title="图片与视频" />
              {resourceMediaRows.length > 0 ? (
                <div style={resourceMediaListScroll}>
                  <SplitFileAttachmentsList
                    mode="media"
                    rows={resourceMediaRows}
                    renderRowActions={resourceFileDeleteActions}
                  />
                </div>
              ) : (
                <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                  暂无图片与视频
                </Typography.Text>
              )}
            </div>

            <div style={resourceSectionBox}>
              <ResourceModalSectionTitle icon={<LinkOutlined />} title="外部链接" />
              {token ? (
                <div style={resourceActionInset}>
                  <div
                    style={{
                      display: 'flex',
                      flexWrap: 'wrap',
                      gap: 8,
                      alignItems: 'center',
                      width: '100%',
                    }}
                  >
                    <Input
                      placeholder="标题（可选）"
                      value={linkTitle}
                      onChange={(e) => setLinkTitle(e.target.value)}
                      allowClear
                      style={{ width: 108, flexShrink: 0 }}
                    />
                    <Input
                      placeholder="https://..."
                      value={linkUrl}
                      onChange={(e) => setLinkUrl(e.target.value)}
                      allowClear
                      style={{ flex: '1 1 160px', minWidth: 0 }}
                    />
                    <Button
                      type="primary"
                      size="small"
                      onClick={() => void addResourceLink()}
                      style={{ flexShrink: 0 }}
                    >
                      添加外链
                    </Button>
                  </div>
                </div>
              ) : null}
              {cultureLinks.length > 0 ? (
                <div style={resourceListScroll}>
                  <Space direction="vertical" size={8} style={{ width: '100%' }}>
                    {cultureLinks.map((r) => (
                      <div
                        key={r.id}
                        style={{
                          display: 'flex',
                          alignItems: 'flex-start',
                          justifyContent: 'space-between',
                          gap: 8,
                          padding: '8px 10px',
                          background: '#fff',
                          borderRadius: 6,
                          border: '1px solid #f0f0f0',
                        }}
                      >
                        <Typography.Link
                          href={r.url}
                          target="_blank"
                          rel="noreferrer"
                          style={{ ...docFilenameWrap, wordBreak: 'break-all', flex: 1, minWidth: 0 }}
                        >
                          <LinkOutlined /> {r.title?.trim() || r.url}
                        </Typography.Link>
                        {resourceFileDeleteActions({ id: r.id, url: r.url, title: r.title })}
                      </div>
                    ))}
                  </Space>
                </div>
              ) : (
                <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                  暂无外链
                </Typography.Text>
              )}
            </div>

            <div style={resourceSectionBox}>
              <ResourceModalSectionTitle icon={<FileTextOutlined />} title="附件文档" />
              {token ? (
                <div style={resourceActionInset}>
                  <Upload {...resourceUploadProps}>
                    <Button type="primary" size="small" icon={<PaperClipOutlined />}>
                      选择文件上传
                    </Button>
                  </Upload>
                </div>
              ) : null}
              {resourceDocRows.length > 0 ? (
                <div style={resourceListScroll}>
                  <SplitFileAttachmentsList
                    mode="docs"
                    showTitleAboveDocs
                    rows={resourceDocRows}
                    renderRowActions={resourceFileDeleteActions}
                  />
                </div>
              ) : (
                <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                  暂无附件文档
                </Typography.Text>
              )}
            </div>
          </Space>
        )}

      </div>
    )
  }

  return (
    <div>
      <Space direction="vertical" size={14} style={{ width: '100%' }}>
        <div>
          <Typography.Text strong style={{ display: 'block', marginBottom: 8 }}>
            resources 表 · {RESOURCE_MODULE_DEFAULT_CATEGORY}（{cultureSub}）
          </Typography.Text>
          {cultureLoading ? (
            <Typography.Text type="secondary" style={{ fontSize: 12 }}>
              加载中…
            </Typography.Text>
          ) : !hasCulture ? (
            <Typography.Text type="secondary" style={{ fontSize: 12 }}>
              暂无该子类资源（subcategory={cultureSub}，resource_type 为 link 或 file）。
            </Typography.Text>
          ) : (
            <Space direction="vertical" size={14} style={{ width: '100%' }}>
              <div>
                <Typography.Text type="secondary" style={{ fontSize: 12, display: 'block', marginBottom: 6 }}>
                  外部链接
                </Typography.Text>
                {cultureLinks.length > 0 ? (
                  <Space direction="vertical" size={6} style={{ width: '100%' }}>
                    {cultureLinks.map((r) => (
                      <Typography.Link key={r.id} href={r.url} target="_blank" rel="noreferrer">
                        <LinkOutlined /> {r.title?.trim() || r.url}
                      </Typography.Link>
                    ))}
                  </Space>
                ) : (
                  <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                    暂无外链
                  </Typography.Text>
                )}
              </div>
              <div>
                <Typography.Text type="secondary" style={{ fontSize: 12, display: 'block', marginBottom: 6 }}>
                  附件
                </Typography.Text>
                {cultureFiles.length > 0 ? (
                  <SplitFileAttachmentsList
                    rows={cultureFiles.map((r) => ({ id: r.id, url: r.url, title: r.title }))}
                    renderRowActions={() => null}
                  />
                ) : (
                  <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                    暂无附件
                  </Typography.Text>
                )}
              </div>
            </Space>
          )}
        </div>

        <div>
          <Typography.Text strong style={{ display: 'block', marginBottom: 8 }}>
            building_attachment（个案上传 / 外链）
          </Typography.Text>
          {token ? (
            <div style={{ marginBottom: 10 }}>
              <div
                style={{
                  display: 'flex',
                  flexWrap: 'wrap',
                  gap: 8,
                  alignItems: 'center',
                  width: '100%',
                }}
              >
                <Input
                  placeholder="标题（可选）"
                  value={linkTitle}
                  onChange={(e) => setLinkTitle(e.target.value)}
                  style={{ width: 108, flexShrink: 0 }}
                />
                <Input
                  placeholder="https://..."
                  value={linkUrl}
                  onChange={(e) => setLinkUrl(e.target.value)}
                  style={{ flex: '1 1 160px', minWidth: 0 }}
                />
                <Button size="small" type="primary" onClick={() => void addLink()} style={{ flexShrink: 0 }}>
                  添加外链
                </Button>
              </div>
            </div>
          ) : null}
          <Typography.Text type="secondary" style={{ fontSize: 12, display: 'block', marginBottom: 6 }}>
            外部链接
          </Typography.Text>
          {buildingLinkRows.length > 0 ? (
            <Space direction="vertical" size={8} style={{ width: '100%', marginBottom: 12 }}>
              {buildingLinkRows.map((a) => {
                const u = (a.url ?? '').trim()
                return (
                  <div key={a.id} style={{ borderBottom: '1px solid #f0f0f0', paddingBottom: 10 }}>
                    <Space wrap align="start">
                      <Typography.Link href={u} target="_blank" rel="noreferrer">
                        <LinkOutlined /> {a.title?.trim() || u}
                      </Typography.Link>
                      {token ? (
                        <Popconfirm
                          title="删除此条记录？"
                          onConfirm={async () => {
                            const res = await fetch(apiUrl(`/api/building/${a.id}`), {
                              method: 'DELETE',
                              headers: { Authorization: `Bearer ${token}` },
                            })
                            if (!res.ok) {
                              message.error(await parseApiError(res))
                              return
                            }
                            message.success('已删除')
                            onRefresh()
                          }}
                        >
                          <Button size="small" danger type="link">
                            删除
                          </Button>
                        </Popconfirm>
                      ) : null}
                    </Space>
                  </div>
                )
              })}
            </Space>
          ) : (
            <Typography.Text type="secondary" style={{ fontSize: 12, display: 'block', marginBottom: 12 }}>
              暂无外链
            </Typography.Text>
          )}

          {token ? (
            <div style={{ marginBottom: 10 }}>
              <Typography.Text type="secondary" style={{ fontSize: 12, display: 'block', marginBottom: 6 }}>
                上传附件
              </Typography.Text>
              <Upload {...uploadProps}>
                <Button size="small">批量上传附件（可多选，单文件最大约 80MB）</Button>
              </Upload>
            </div>
          ) : null}
          <Typography.Text type="secondary" style={{ fontSize: 12, display: 'block', marginBottom: 6 }}>
            附件
          </Typography.Text>
          {buildingFileRows.length > 0 ? (
            <SplitFileAttachmentsList
              showTitleAboveDocs
              rows={buildingFileRows.map((a) => ({
                id: a.id,
                url: (a.url ?? '').trim(),
                title: a.title,
              }))}
              renderRowActions={(r) =>
                token ? (
                  <Popconfirm
                    title="删除此条记录？"
                    onConfirm={async () => {
                      const res = await fetch(apiUrl(`/api/building/${r.id}`), {
                        method: 'DELETE',
                        headers: { Authorization: `Bearer ${token}` },
                      })
                      if (!res.ok) {
                        message.error(await parseApiError(res))
                        return
                      }
                      message.success('已删除')
                      onRefresh()
                    }}
                  >
                    <Button size="small" danger type="link">
                      删除
                    </Button>
                  </Popconfirm>
                ) : null
              }
            />
          ) : (
            <Typography.Text type="secondary" style={{ fontSize: 12 }}>
              暂无附件
            </Typography.Text>
          )}

        </div>
      </Space>

      {!token ? (
        <Typography.Paragraph type="secondary" style={{ marginTop: 8, marginBottom: 0, fontSize: 12 }}>
          登录后可为此个案添加外链或上传附件（building_attachment 需已执行 sql/building.sql 建表）。
        </Typography.Paragraph>
      ) : null}
    </div>
  )
}
