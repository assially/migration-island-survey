import { CloseOutlined } from '@ant-design/icons'
import {
  App,
  Button,
  Form,
  Input,
  Modal,
  Popconfirm,
  Popover,
  Select,
  Space,
  Tag,
  Typography,
  Upload,
} from 'antd'
import type { UploadProps } from 'antd/es/upload'
import { useCallback, useEffect, useState } from 'react'
import type { FoodRow } from '../types/food'
import { FOOD_CATEGORY_OPTIONS } from '../types/food'
import { apiUrl } from '../utils/apiBase'
import { LONGLI_CHAOMI_IMAGE_URL, isLongliChaomiKeyword } from '../utils/longliFoodMatrixLinks'

async function parseApiError(res: Response): Promise<string> {
  try {
    const j = (await res.json()) as { error?: string; hint?: string }
    if (j?.error) {
      return j.hint ? `${j.error}（${j.hint}）` : j.error
    }
  } catch {
    /* ignore */
  }
  return `${res.status} ${res.statusText}`
}

function jsonAuthHeaders(token: string): HeadersInit {
  return { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }
}

type PreviewDietTag = {
  key: string
  keyword: string
  category: string
  foodId?: number
  photo_path?: string | null
}

function newTagKey() {
  return typeof crypto !== 'undefined' && crypto.randomUUID
    ? crypto.randomUUID()
    : `t-${Date.now()}-${Math.random().toString(36).slice(2)}`
}

function keywordsRecordToPreviewTags(kw: Record<string, string[]> | undefined): PreviewDietTag[] {
  const out: PreviewDietTag[] = []
  if (!kw || typeof kw !== 'object') return out
  for (const cat of FOOD_CATEGORY_OPTIONS) {
    const arr = kw[cat]
    if (!Array.isArray(arr)) continue
    for (const w of arr) {
      const s = String(w ?? '').trim()
      if (!s) continue
      out.push({ key: newTagKey(), keyword: s, category: cat })
    }
  }
  return out
}

function previewTagsToKeywordsRecord(tags: PreviewDietTag[]): Record<string, string[]> {
  const m: Record<string, string[]> = {}
  for (const c of FOOD_CATEGORY_OPTIONS) m[c] = []
  for (const t of tags) {
    const w = t.keyword.trim()
    if (!w) continue
    if (!m[t.category]) m[t.category] = []
    m[t.category].push(w)
  }
  for (const c of FOOD_CATEGORY_OPTIONS) {
    m[c] = [...new Set((m[c] ?? []).map((x) => x.trim()).filter(Boolean))]
  }
  return m
}

/** 与 ChartsPage 饮食矩阵单元格内 Tag 样式一致 */
const FOOD_MATRIX_CELL_TAG_STYLE = {
  margin: 0,
  fontSize: 11,
  lineHeight: 1.2,
  padding: '0 5px',
} as const

const PREVIEW_ADD_TAG_POPOVER_KEY = '__add__'

type CaseDietAttachment = {
  id: number
  island_case: string
  kind: string
  title: string | null
  url: string
  created_at?: string
}

export function CaseDietAttachmentsPanel({
  islandCase,
  token,
}: {
  islandCase: string
  token: string | null
}) {
  const { message } = App.useApp()
  const [list, setList] = useState<CaseDietAttachment[]>([])
  const [loading, setLoading] = useState(false)
  const [linkTitle, setLinkTitle] = useState('')
  const [linkUrl, setLinkUrl] = useState('')

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const res = await fetch(
        apiUrl(
          `/api/case-diet-attachments?island_case=${encodeURIComponent(islandCase)}`,
        ),
      )
      if (!res.ok) throw new Error(await parseApiError(res))
      const j = (await res.json()) as { attachments?: CaseDietAttachment[] }
      setList(j.attachments ?? [])
    } catch (e) {
      message.error(e instanceof Error ? e.message : '加载附件失败')
      setList([])
    } finally {
      setLoading(false)
    }
  }, [islandCase, message])

  useEffect(() => {
    void load()
  }, [load])

  const addLink = async () => {
    if (!token) return
    const u = linkUrl.trim()
    if (!u) {
      message.warning('请填写链接')
      return
    }
    const res = await fetch(apiUrl('/api/case-diet-attachments'), {
      method: 'POST',
      headers: jsonAuthHeaders(token),
      body: JSON.stringify({
        island_case: islandCase,
        kind: 'link',
        title: linkTitle.trim() || null,
        url: u,
      }),
    })
    if (!res.ok) {
      message.error(await parseApiError(res))
      return
    }
    message.success('已添加')
    setLinkUrl('')
    setLinkTitle('')
    void load()
  }

  const uploadProps: UploadProps = {
    showUploadList: false,
    customRequest: async ({ file, onSuccess, onError }) => {
      if (!token) return
      const fd = new FormData()
      fd.append('file', file as File)
      fd.append('island_case', islandCase)
      try {
        const res = await fetch(apiUrl('/api/case-diet-attachments/upload'), {
          method: 'POST',
          headers: { Authorization: `Bearer ${token}` },
          body: fd,
        })
        if (!res.ok) throw new Error(await parseApiError(res))
        message.success('已上传')
        onSuccess?.(await res.json())
        void load()
      } catch (e) {
        message.error(e instanceof Error ? e.message : '上传失败')
        onError?.(e instanceof Error ? e : new Error(String(e)))
      }
    },
  }

  return (
    <div>
      <Typography.Text type="secondary" style={{ fontSize: 12, display: 'block', marginBottom: 8 }}>
        个案饮食相关附件
      </Typography.Text>
      {loading ? (
        <Typography.Text type="secondary">加载中…</Typography.Text>
      ) : null}
      <Space direction="vertical" style={{ width: '100%' }} size={8}>
        {list.map((a) => (
          <Space key={a.id} wrap>
            <Typography.Link href={a.url} target="_blank" rel="noreferrer">
              {a.title || a.url}
            </Typography.Link>
            {token ? (
              <Popconfirm
                title="删除此附件？"
                onConfirm={async () => {
                  const res = await fetch(apiUrl(`/api/case-diet-attachments/${a.id}`), {
                    method: 'DELETE',
                    headers: { Authorization: `Bearer ${token}` },
                  })
                  if (!res.ok) {
                    message.error(await parseApiError(res))
                    return
                  }
                  message.success('已删除')
                  void load()
                }}
              >
                <Button size="small" danger type="link">
                  删除
                </Button>
              </Popconfirm>
            ) : null}
          </Space>
        ))}
      </Space>
      {token ? (
        <div style={{ marginTop: 12 }}>
          <Typography.Text type="secondary" style={{ fontSize: 12 }}>
            添加链接
          </Typography.Text>
          <Space wrap style={{ marginTop: 6 }}>
            <Input
              placeholder="标题（可选）"
              value={linkTitle}
              onChange={(e) => setLinkTitle(e.target.value)}
              style={{ width: 120 }}
            />
            <Input
              placeholder="URL"
              value={linkUrl}
              onChange={(e) => setLinkUrl(e.target.value)}
              style={{ width: 200 }}
            />
            <Button size="small" onClick={() => void addLink()}>
              添加
            </Button>
          </Space>
          <div style={{ marginTop: 8 }}>
            <Upload {...uploadProps}>
              <Button size="small">上传文件</Button>
            </Upload>
          </div>
        </div>
      ) : null}
    </div>
  )
}

export function DietMatrixExpandedRow({
  islandCase,
  dietNarrative,
  token,
  onAfterChange,
}: {
  islandCase: string
  dietNarrative: string
  token: string | null
  onAfterChange: () => void
}) {
  const { message } = App.useApp()
  const [text, setText] = useState(dietNarrative)
  useEffect(() => {
    setText(dietNarrative)
  }, [dietNarrative])

  const [aiBusy, setAiBusy] = useState(false)
  const [previewOpen, setPreviewOpen] = useState(false)
  const [previewTags, setPreviewTags] = useState<PreviewDietTag[]>([])

  const [popoverKey, setPopoverKey] = useState<string | null>(null)
  const [editingTag, setEditingTag] = useState<PreviewDietTag | null>(null)
  const [form] = Form.useForm<{ keyword: string; category: string }>()
  const watchKeyword = Form.useWatch('keyword', form)
  const [photoUploading, setPhotoUploading] = useState(false)

  const isAddPopover = popoverKey === PREVIEW_ADD_TAG_POPOVER_KEY

  const closeKeywordPopover = useCallback(() => {
    setPopoverKey(null)
    setEditingTag(null)
  }, [])

  const syncPreviewTagIdsFromApi = useCallback(async () => {
    if (!token) return
    const res = await fetch(
      apiUrl(`/api/food?island_case=${encodeURIComponent(islandCase)}`),
      { headers: { Authorization: `Bearer ${token}` } },
    )
    if (!res.ok) return
    const j = (await res.json()) as { rows?: FoodRow[] }
    const rows = j.rows ?? []
    setPreviewTags((prev) =>
      prev.map((t) => {
        const row = rows.find((r) => r.keyword === t.keyword && r.category === t.category)
        if (!row?.id) return { ...t, foodId: undefined, photo_path: null }
        return {
          ...t,
          foodId: row.id,
          photo_path: row.photo_path ?? null,
        }
      }),
    )
  }, [islandCase, token])

  const previewDeepseek = async () => {
    if (!token) return
    setAiBusy(true)
    setPreviewOpen(true)
    try {
      const res = await fetch(apiUrl('/api/island-cases/diet/ai-preview'), {
        method: 'POST',
        headers: jsonAuthHeaders(token),
        body: JSON.stringify({ diet_text: text }),
      })
      if (!res.ok) throw new Error(await parseApiError(res))
      const j = (await res.json()) as { keywords?: Record<string, string[]> }
      const tags = keywordsRecordToPreviewTags(j.keywords)
      setPreviewTags(tags)
      message.success(tags.length ? '已生成抽词预览，可在下方编辑后确认保存' : '未抽到关键词，可手动添加')
    } catch (e) {
      message.error(e instanceof Error ? e.message : 'DeepSeek 预览失败')
      setPreviewOpen(false)
    } finally {
      setAiBusy(false)
    }
  }

  const saveWithDeepseek = async () => {
    if (!token) return
    setAiBusy(true)
    try {
      const res = await fetch(apiUrl('/api/island-cases/diet/ai-save'), {
        method: 'POST',
        headers: jsonAuthHeaders(token),
        body: JSON.stringify({ island_case: islandCase, diet_text: text }),
      })
      if (!res.ok) throw new Error(await parseApiError(res))
      const j = (await res.json()) as {
        foodRowsLexicon?: number
        foodRowsLlmAdded?: number
      }
      message.success(
        `已保存原文。词库命中 ${j.foodRowsLexicon ?? 0} 条，模型补录 ${j.foodRowsLlmAdded ?? 0} 条`,
      )
      onAfterChange()
    } catch (e) {
      message.error(e instanceof Error ? e.message : 'DeepSeek 保存失败')
    } finally {
      setAiBusy(false)
    }
  }

  const savePreviewConfirm = async () => {
    if (!token) return
    const keywords = previewTagsToKeywordsRecord(previewTags)
    setAiBusy(true)
    try {
      const res = await fetch(apiUrl('/api/island-cases/diet/ai-save'), {
        method: 'POST',
        headers: jsonAuthHeaders(token),
        body: JSON.stringify({
          island_case: islandCase,
          diet_text: text,
          keywords,
        }),
      })
      if (!res.ok) throw new Error(await parseApiError(res))
      const j = (await res.json()) as { foodRowsLexicon?: number }
      message.success(`已保存原文与关键词（写入 ${j.foodRowsLexicon ?? 0} 条）`)
      onAfterChange()
      await syncPreviewTagIdsFromApi()
    } catch (e) {
      message.error(e instanceof Error ? e.message : '保存失败')
    } finally {
      setAiBusy(false)
    }
  }

  const removePreviewTag = (key: string) => {
    setPreviewTags((prev) => prev.filter((t) => t.key !== key))
    setPopoverKey((k) => (k === key ? null : k))
    setEditingTag((cur) => (cur?.key === key ? null : cur))
  }

  const submitKeywordPopover = async () => {
    const v = await form.validateFields()
    const kw = v.keyword.trim()
    if (!kw) {
      message.warning('请填写关键词')
      return
    }
    if (!editingTag) return
    const dup = previewTags.some(
      (t) =>
        t.key !== editingTag.key &&
        t.keyword === kw &&
        t.category === v.category,
    )
    if (dup) {
      message.warning('已存在相同类型与关键词')
      return
    }
    if (isAddPopover) {
      setPreviewTags((prev) => [...prev, { ...editingTag, keyword: kw, category: v.category }])
    } else {
      setPreviewTags((prev) =>
        prev.map((t) =>
          t.key === editingTag.key ? { ...t, keyword: kw, category: v.category } : t,
        ),
      )
    }
    closeKeywordPopover()
  }

  const uploadPhotoInEditor = async (file: File) => {
    if (!token || !editingTag?.foodId) return
    setPhotoUploading(true)
    try {
      const fd = new FormData()
      fd.append('file', file)
      const res = await fetch(apiUrl(`/api/food/${editingTag.foodId}/photo`), {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
        body: fd,
      })
      if (!res.ok) throw new Error(await parseApiError(res))
      const j = (await res.json()) as { photo_path?: string }
      const path = j.photo_path ?? null
      setPreviewTags((prev) =>
        prev.map((t) =>
          t.key === editingTag.key ? { ...t, photo_path: path } : t,
        ),
      )
      setEditingTag((cur) => (cur ? { ...cur, photo_path: path } : null))
      message.success('配图已更新')
      onAfterChange()
    } catch (e) {
      message.error(e instanceof Error ? e.message : '上传失败')
    } finally {
      setPhotoUploading(false)
    }
  }

  const keywordPopoverInner = (
    <div style={{ width: 260 }} onMouseDown={(e) => e.stopPropagation()}>
      <Form form={form} layout="vertical" style={{ marginBottom: 0 }}>
        <Form.Item
          name="category"
          label="饮食类型"
          rules={[{ required: true, message: '请选择类型' }]}
          style={{ marginBottom: 8 }}
        >
          <Select
            size="small"
            options={FOOD_CATEGORY_OPTIONS.map((c) => ({ label: c, value: c }))}
          />
        </Form.Item>
        <Form.Item
          name="keyword"
          label="关键词"
          rules={[{ required: true, message: '请填写关键词' }]}
          style={{ marginBottom: 0 }}
        >
          <Input size="small" placeholder="须与正文中用字一致" />
        </Form.Item>
      </Form>
      {editingTag &&
      isLongliChaomiKeyword(
        String(watchKeyword ?? editingTag.keyword ?? '').trim(),
        islandCase,
      ) ? (
        <div style={{ marginTop: 8, marginBottom: 8 }}>
          <Typography.Text type="secondary" style={{ fontSize: 12, display: 'block', marginBottom: 4 }}>
            隆里 · 炒米参考图
          </Typography.Text>
          <img
            src={LONGLI_CHAOMI_IMAGE_URL}
            alt="炒米"
            style={{ maxWidth: '100%', maxHeight: 140, borderRadius: 4, display: 'block' }}
          />
        </div>
      ) : null}
      {editingTag?.foodId ? (
        <div style={{ marginTop: 8 }}>
          <Typography.Text type="secondary" style={{ fontSize: 12, display: 'block', marginBottom: 4 }}>
            配图
          </Typography.Text>
          {editingTag.photo_path ? (
            <img
              src={editingTag.photo_path}
              alt=""
              style={{
                maxWidth: '100%',
                marginBottom: 6,
                display: 'block',
                borderRadius: 4,
              }}
            />
          ) : null}
          <Upload
            showUploadList={false}
            beforeUpload={(file) => {
              void uploadPhotoInEditor(file)
              return false
            }}
            disabled={photoUploading}
          >
            <Button size="small" loading={photoUploading}>
              选择图片上传
            </Button>
          </Upload>
        </div>
      ) : (
        <Typography.Text type="secondary" style={{ fontSize: 12, display: 'block', marginTop: 8 }}>
          保存关键词至数据库后，可在此上传配图。
        </Typography.Text>
      )}
      <Space style={{ marginTop: 10, justifyContent: 'flex-end', width: '100%' }}>
        <Button size="small" onClick={closeKeywordPopover}>
          取消
        </Button>
        <Button type="primary" size="small" onClick={() => void submitKeywordPopover()}>
          确定
        </Button>
      </Space>
    </div>
  )

  const tagsByCategory = FOOD_CATEGORY_OPTIONS.map((cat) => ({
    cat,
    items: previewTags.filter((t) => t.category === cat),
  })).filter(({ items }) => items.length > 0)

  return (
    <div style={{ padding: '8px 12px', maxWidth: 900 }}>
      {!token ? (
        <Typography.Paragraph style={{ marginBottom: 8, whiteSpace: 'pre-wrap' }}>
          {dietNarrative || '（无原文）'}
        </Typography.Paragraph>
      ) : null}
      {token ? (
        <>
          <Typography.Text type="secondary" style={{ fontSize: 12, display: 'block', marginBottom: 6 }}>
            编辑「饮食」维度原文
          </Typography.Text>
          <Input.TextArea rows={5} value={text} onChange={(e) => setText(e.target.value)} />
          <Space style={{ marginTop: 8 }} wrap>
            <Button size="small" loading={aiBusy} onClick={() => void previewDeepseek()}>
              抽词预览
            </Button>
            <Button type="primary" size="small" loading={aiBusy} onClick={() => void saveWithDeepseek()}>
              抽词并保存
            </Button>
          </Space>

          {previewOpen ? (
            <div style={{ marginTop: 8 }}>
              <Space direction="vertical" size={8} style={{ width: '100%' }}>
                {tagsByCategory.map(({ cat, items }) => (
                  <div key={cat}>
                    <Typography.Text style={{ fontSize: 12, marginRight: 8 }}>{cat}</Typography.Text>
                    <Space size={[2, 4]} wrap style={{ display: 'inline-flex', verticalAlign: 'top' }}>
                      {items.map((t) => (
                        <Popover
                          key={t.key}
                          trigger="click"
                          placement="rightTop"
                          zIndex={1100}
                          destroyOnHidden
                          title="编辑关键词"
                          open={popoverKey === t.key}
                          onOpenChange={(vis) => {
                            if (vis) {
                              setPopoverKey(t.key)
                              setEditingTag(t)
                              form.setFieldsValue({ keyword: t.keyword, category: t.category })
                            } else if (popoverKey === t.key) {
                              setPopoverKey(null)
                              setEditingTag(null)
                            }
                          }}
                          content={keywordPopoverInner}
                        >
                          <span
                            className="diet-preview-tag-wrap"
                            style={{ position: 'relative', display: 'inline-block' }}
                          >
                            <Tag
                              color="blue"
                              style={{
                                ...FOOD_MATRIX_CELL_TAG_STYLE,
                                paddingRight: 12,
                                cursor: 'pointer',
                              }}
                            >
                              {t.keyword}
                            </Tag>
                            <Button
                              type="text"
                              size="small"
                              className="diet-preview-tag-close"
                              icon={<CloseOutlined style={{ fontSize: 10 }} />}
                              onClick={(e) => {
                                e.stopPropagation()
                                removePreviewTag(t.key)
                              }}
                              style={{
                                position: 'absolute',
                                top: -4,
                                right: -2,
                                width: 18,
                                height: 18,
                                minWidth: 18,
                                padding: 0,
                                lineHeight: 1,
                                opacity: 0,
                                transition: 'opacity 0.15s',
                              }}
                              aria-label="删除"
                            />
                          </span>
                        </Popover>
                      ))}
                    </Space>
                  </div>
                ))}
                <div>
                  <Popover
                    trigger="click"
                    placement="rightTop"
                    zIndex={1100}
                    destroyOnHidden
                    title="添加关键词"
                    open={popoverKey === PREVIEW_ADD_TAG_POPOVER_KEY}
                    onOpenChange={(vis) => {
                      if (vis) {
                        const key = newTagKey()
                        const blank: PreviewDietTag = {
                          key,
                          keyword: '',
                          category: FOOD_CATEGORY_OPTIONS[0],
                        }
                        setPopoverKey(PREVIEW_ADD_TAG_POPOVER_KEY)
                        setEditingTag(blank)
                        form.setFieldsValue({ keyword: '', category: FOOD_CATEGORY_OPTIONS[0] })
                      } else if (popoverKey === PREVIEW_ADD_TAG_POPOVER_KEY) {
                        setPopoverKey(null)
                        setEditingTag(null)
                      }
                    }}
                    content={keywordPopoverInner}
                  >
                    <Tag
                      style={{
                        margin: 0,
                        fontSize: 11,
                        lineHeight: 1.2,
                        borderStyle: 'dashed',
                        cursor: 'pointer',
                        background: 'transparent',
                      }}
                    >
                      + 添加关键词
                    </Tag>
                  </Popover>
                </div>
              </Space>
              <Space style={{ marginTop: 8 }} wrap>
                <Button type="primary" size="small" loading={aiBusy} onClick={() => void savePreviewConfirm()}>
                  确认保存
                </Button>
                <Button size="small" onClick={() => setPreviewOpen(false)}>
                  收起预览
                </Button>
              </Space>
            </div>
          ) : null}

          <style>{`
            .diet-preview-tag-wrap:hover .diet-preview-tag-close {
              opacity: 1 !important;
            }
          `}</style>

        </>
      ) : null}
    </div>
  )
}

export function FoodPhotoQuickModal({
  open,
  row,
  token,
  onClose,
  onSaved,
}: {
  open: boolean
  row: { id: number; keyword: string; photo_path: string | null } | null
  token: string
  onClose: () => void
  onSaved: () => void
}) {
  const { message } = App.useApp()
  const [uploading, setUploading] = useState(false)

  const upload = async (file: File) => {
    if (!row) return
    setUploading(true)
    try {
      const fd = new FormData()
      fd.append('file', file)
      const res = await fetch(apiUrl(`/api/food/${row.id}/photo`), {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
        body: fd,
      })
      if (!res.ok) throw new Error(await parseApiError(res))
      message.success('配图已更新')
      onSaved()
      onClose()
    } catch (e) {
      message.error(e instanceof Error ? e.message : '上传失败')
    } finally {
      setUploading(false)
    }
  }

  return (
    <Modal
      open={open}
      onCancel={onClose}
      title={row ? `配图：${row.keyword}` : '配图'}
      footer={null}
      destroyOnHidden
      width={320}
      centered
      styles={{
        body: { paddingTop: 12 },
      }}
    >
      {row?.photo_path ? (
        <img
          src={row.photo_path}
          alt=""
          style={{ maxWidth: '100%', maxHeight: 220, marginBottom: 8, display: 'block', borderRadius: 4 }}
        />
      ) : null}
      <Upload
        showUploadList={false}
        beforeUpload={(file) => {
          void upload(file)
          return false
        }}
        disabled={uploading}
      >
        <Button size="small" loading={uploading}>
          选择图片上传
        </Button>
      </Upload>
    </Modal>
  )
}
