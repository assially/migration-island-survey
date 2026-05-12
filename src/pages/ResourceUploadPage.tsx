import { CloudUploadOutlined, DeleteOutlined, PlusOutlined } from '@ant-design/icons'
import {
  Alert,
  App,
  AutoComplete,
  Button,
  Card,
  Input,
  Select,
  Space,
  Table,
  Tabs,
  Typography,
  Upload,
} from 'antd'
import type { ColumnsType } from 'antd/es/table'
import type { UploadProps } from 'antd/es/upload'
import { useEffect, useMemo, useState } from 'react'
import { useIslandCases } from '../hooks/useIslandCases'
import { useAuthStore } from '../stores/useAuthStore'
import { caseOptionsForFilter } from '../utils/islandCaseStats'
import { apiUrl } from '../utils/apiBase'
import { extractTextFromUploadBinary } from '../utils/extractResourceUploadText'
import {
  RESOURCE_CATEGORY_OPTIONS,
  RESOURCE_DEFAULT_CATEGORY,
  RESOURCE_DEFAULT_SUBCATEGORY,
  RESOURCE_SUBCATEGORY_SUGGESTIONS,
} from '../constants/resourceCategories'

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

function newRowId(): string {
  return typeof crypto !== 'undefined' && crypto.randomUUID
    ? crypto.randomUUID()
    : `r-${Date.now()}-${Math.random().toString(36).slice(2)}`
}

function fileExtLower(file: File): string {
  const n = file.name.toLowerCase()
  const i = n.lastIndexOf('.')
  return i >= 0 ? n.slice(i + 1) : ''
}

/** Word / PDF 在浏览器内抽文本，不能 FileReader.readAsText */
const TEXT_UPLOAD_BINARY_EXT = new Set(['pdf', 'doc', 'docx'])

type DraftLinkRow = {
  key: string
  title: string
  url: string
  category: string
  subcategory: string
}

type PendingFileRow = {
  key: string
  file: File
  title: string
  category: string
  subcategory: string
}

const DEFAULT_CATEGORY = RESOURCE_DEFAULT_CATEGORY
const DEFAULT_SUB = RESOURCE_DEFAULT_SUBCATEGORY

export function ResourceUploadPage() {
  const { message } = App.useApp()
  const token = useAuthStore((s) => s.token)
  const { data: islandData } = useIslandCases()
  const caseOpts = caseOptionsForFilter(islandData?.cases ?? [])

  const [islandCase, setIslandCase] = useState('')
  useEffect(() => {
    if (!caseOpts.length) return
    setIslandCase((prev) => {
      if (prev && caseOpts.some((o) => o.value === prev)) return prev
      return caseOpts[0].value
    })
  }, [caseOpts])
  const [parseLoading, setParseLoading] = useState(false)
  const [importLinksLoading, setImportLinksLoading] = useState(false)
  const [uploadLoading, setUploadLoading] = useState(false)
  const [rawFileName, setRawFileName] = useState<string | null>(null)
  const [rawText, setRawText] = useState('')

  const [linkRows, setLinkRows] = useState<DraftLinkRow[]>([])

  const [pendingFiles, setPendingFiles] = useState<PendingFileRow[]>([])

  const caseSelectOptions = useMemo(
    () => caseOpts.map((o) => ({ value: o.value, label: o.label ?? o.value })),
    [caseOpts],
  )

  const runParse = async () => {
    if (!token) return
    const t = rawText.trim()
    if (!t) {
      message.warning('请先粘贴或上传文本内容')
      return
    }
    setParseLoading(true)
    try {
      const res = await fetch(apiUrl('/api/resources/parse-text'), {
        method: 'POST',
        headers: jsonAuthHeaders(token),
        body: JSON.stringify({ text: t }),
      })
      if (!res.ok) throw new Error(await parseApiError(res))
      const j = (await res.json()) as { items?: { title: string; url: string }[] }
      const items = Array.isArray(j.items) ? j.items : []
      setLinkRows(
        items.map((it) => ({
          key: newRowId(),
          title: (it.title ?? '').trim(),
          url: (it.url ?? '').trim(),
          category: DEFAULT_CATEGORY,
          subcategory: DEFAULT_SUB,
        })),
      )
      message.success(`已解析 ${items.length} 条链接，请核对后导入`)
    } catch (e) {
      console.error(e)
      message.error(e instanceof Error ? e.message : '解析失败')
    } finally {
      setParseLoading(false)
    }
  }

  const onTextFile: UploadProps['beforeUpload'] = (file) => {
    const f = file as File
    const ext = fileExtLower(f)
    if (!TEXT_UPLOAD_BINARY_EXT.has(ext)) {
      const r = new FileReader()
      r.onload = () => {
        setRawText(typeof r.result === 'string' ? r.result : '')
        setRawFileName(f.name)
      }
      r.readAsText(f, 'UTF-8')
      return false
    }
    return (async () => {
      try {
        const t = await extractTextFromUploadBinary(f)
        setRawText(t)
        setRawFileName(f.name)
        if (!t.trim()) {
          message.warning('未能从该文件中提取到可读文本，可换文件或改用粘贴正文')
        }
      } catch (e) {
        console.error(e)
        message.error(e instanceof Error ? e.message : '文件解析失败')
      }
      return false
    })()
  }

  const updateLinkRow = (key: string, patch: Partial<DraftLinkRow>) => {
    setLinkRows((prev) =>
      prev.map((row) => (row.key === key ? { ...row, ...patch } : row)),
    )
  }

  const removeLinkRow = (key: string) => {
    setLinkRows((prev) => prev.filter((r) => r.key !== key))
  }

  const addEmptyLinkRow = () => {
    setLinkRows((prev) => [
      ...prev,
      {
        key: newRowId(),
        title: '',
        url: '',
        category: DEFAULT_CATEGORY,
        subcategory: DEFAULT_SUB,
      },
    ])
  }

  const importLinks = async () => {
    if (!token || !islandCase) {
      message.warning('请选择所属个案')
      return
    }
    const valid = linkRows.filter((r) => r.url.trim() && r.title.trim())
    if (!valid.length) {
      message.warning('没有可导入的行（需同时填写标题与链接）')
      return
    }
    setImportLinksLoading(true)
    let ok = 0
    let fail = 0
    try {
      for (const r of valid) {
        const body: Record<string, unknown> = {
          island_case: islandCase,
          category: r.category,
          title: r.title.trim(),
          url: r.url.trim(),
          resource_type: 'link',
          type: 'link',
        }
        body.subcategory = (r.subcategory || DEFAULT_SUB).trim() || DEFAULT_SUB
        const res = await fetch(apiUrl('/api/resources'), {
          method: 'POST',
          headers: jsonAuthHeaders(token),
          body: JSON.stringify(body),
        })
        if (res.ok) ok++
        else fail++
      }
      if (fail === 0) message.success(`已成功导入 ${ok} 条外链`)
      else message.warning(`导入完成：成功 ${ok} 条，失败 ${fail} 条`)
      if (ok > 0) setLinkRows([])
    } finally {
      setImportLinksLoading(false)
    }
  }

  const updateFileRow = (key: string, patch: Partial<PendingFileRow>) => {
    setPendingFiles((prev) =>
      prev.map((row) => (row.key === key ? { ...row, ...patch } : row)),
    )
  }

  const removeFileRow = (key: string) => {
    setPendingFiles((prev) => prev.filter((r) => r.key !== key))
  }

  const fileBeforeUpload: UploadProps['beforeUpload'] = (file) => {
    const f = file as File
    setPendingFiles((prev) => [
      ...prev,
      {
        key: newRowId(),
        file: f,
        title: f.name.replace(/\.[^.]+$/, '').slice(0, 255) || '附件',
        category: DEFAULT_CATEGORY,
        subcategory: DEFAULT_SUB,
      },
    ])
    return false
  }

  const importFiles = async () => {
    if (!token || !islandCase) {
      message.warning('请选择所属个案')
      return
    }
    if (!pendingFiles.length) return
    setUploadLoading(true)
    let ok = 0
    let fail = 0
    try {
      for (const row of pendingFiles) {
        const fd = new FormData()
        fd.append('file', row.file)
        fd.append('island_case', islandCase)
        fd.append('title', row.title.trim() || row.file.name)
        fd.append('category', row.category)
        fd.append('subcategory', (row.subcategory || DEFAULT_SUB).trim() || DEFAULT_SUB)
        const res = await fetch(apiUrl('/api/resources/upload'), {
          method: 'POST',
          headers: { Authorization: `Bearer ${token}` },
          body: fd,
        })
        if (res.ok) ok++
        else fail++
      }
      if (fail === 0) message.success(`已成功上传 ${ok} 个附件并写入 resources`)
      else message.warning(`上传结束：成功 ${ok} 个，失败 ${fail} 个`)
      if (ok > 0) setPendingFiles([])
    } finally {
      setUploadLoading(false)
    }
  }

  const linkColumns: ColumnsType<DraftLinkRow> = [
    {
      title: '标题',
      dataIndex: 'title',
      width: '22%',
      render: (_, r) => (
        <Input
          value={r.title}
          onChange={(e) => updateLinkRow(r.key, { title: e.target.value })}
          placeholder="资源名称"
        />
      ),
    },
    {
      title: '链接',
      dataIndex: 'url',
      render: (_, r) => (
        <Input
          value={r.url}
          onChange={(e) => updateLinkRow(r.key, { url: e.target.value })}
          placeholder="https://"
        />
      ),
    },
    {
      title: '大类',
      dataIndex: 'category',
      width: 120,
      render: (_, r) => (
        <Select
          style={{ width: '100%' }}
          value={r.category}
          options={[...RESOURCE_CATEGORY_OPTIONS]}
          onChange={(v) =>
            updateLinkRow(r.key, {
              category: v,
              subcategory: (r.subcategory || '').trim() || DEFAULT_SUB,
            })
          }
        />
      ),
    },
    {
      title: '子类',
      dataIndex: 'subcategory',
      width: 130,
      render: (_, r) => (
        <AutoComplete
          style={{ width: '100%' }}
          value={r.subcategory || DEFAULT_SUB}
          options={RESOURCE_SUBCATEGORY_SUGGESTIONS.map((s) => ({ value: s }))}
          placeholder="子类别"
          onChange={(v) => updateLinkRow(r.key, { subcategory: v })}
        />
      ),
    },
    {
      title: '',
      key: 'act',
      width: 56,
      render: (_, r) => (
        <Button type="text" danger icon={<DeleteOutlined />} onClick={() => removeLinkRow(r.key)} />
      ),
    },
  ]

  const fileColumns: ColumnsType<PendingFileRow> = [
    {
      title: '文件名',
      dataIndex: 'file',
      width: '28%',
      render: (_, r) => (
        <Typography.Text ellipsis title={r.file.name}>
          {r.file.name}
        </Typography.Text>
      ),
    },
    {
      title: '标题（写入 resources）',
      dataIndex: 'title',
      render: (_, r) => (
        <Input
          value={r.title}
          onChange={(e) => updateFileRow(r.key, { title: e.target.value })}
        />
      ),
    },
    {
      title: '大类',
      dataIndex: 'category',
      width: 120,
      render: (_, r) => (
        <Select
          style={{ width: '100%' }}
          value={r.category}
          options={[...RESOURCE_CATEGORY_OPTIONS]}
          onChange={(v) =>
            updateFileRow(r.key, {
              category: v,
              subcategory: (r.subcategory || '').trim() || DEFAULT_SUB,
            })
          }
        />
      ),
    },
    {
      title: '子类',
      dataIndex: 'subcategory',
      width: 130,
      render: (_, r) => (
        <AutoComplete
          style={{ width: '100%' }}
          value={r.subcategory || DEFAULT_SUB}
          options={RESOURCE_SUBCATEGORY_SUGGESTIONS.map((s) => ({ value: s }))}
          placeholder="子类别"
          onChange={(v) => updateFileRow(r.key, { subcategory: v })}
        />
      ),
    },
    {
      title: '',
      key: 'act',
      width: 56,
      render: (_, r) => (
        <Button type="text" danger icon={<DeleteOutlined />} onClick={() => removeFileRow(r.key)} />
      ),
    },
  ]

  return (
    <div style={{ maxWidth: 1120, margin: '0 auto' }}>
      <Typography.Title level={4} style={{ marginTop: 0, marginBottom: 16 }}>
        资源导入
      </Typography.Title>

      <Space direction="vertical" size={16} style={{ width: '100%' }}>
        <Card size="small">
          <Space wrap align="center">
            <Typography.Text>所属个案</Typography.Text>
            <Select
              style={{ minWidth: 200 }}
              value={islandCase}
              options={caseSelectOptions}
              onChange={setIslandCase}
              placeholder="选择个案"
            />
          </Space>
        </Card>

        <Tabs
          items={[
            {
              key: 'text',
              label: '文本解析（获得外部链接字段）',
              children: (
                <Space direction="vertical" size={16} style={{ width: '100%' }}>
                  <Alert
                    type="info"
                    showIcon
                    message="粘贴含链接的正文或上传文档，AI 解析后核对分类与标题再导入。"
                  />
                  <Upload
                    beforeUpload={onTextFile}
                    showUploadList={false}
                    accept=".txt,.text,.md,.markdown,.pdf,.doc,.docx,application/pdf,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
                  >
                    <Button icon={<CloudUploadOutlined />}>上传文件（txt、word、pdf）</Button>
                  </Upload>
                  {rawFileName ? (
                    <Typography.Text type="secondary">已载入：{rawFileName}</Typography.Text>
                  ) : null}
                  <Input.TextArea
                    rows={5}
                    value={rawText}
                    onChange={(e) => setRawText(e.target.value)}
                    placeholder="或直接粘贴含链接的正文…"
                  />
                  <Space wrap>
                    <Button type="primary" loading={parseLoading} onClick={() => void runParse()}>
                      AI解析
                    </Button>
                    <Button icon={<PlusOutlined />} onClick={addEmptyLinkRow}>
                      添加一行（手工填写）
                    </Button>
                  </Space>
                  <Table<DraftLinkRow>
                    size="small"
                    rowKey="key"
                    columns={linkColumns}
                    dataSource={linkRows}
                    pagination={false}
                    locale={{ emptyText: '解析后或手工添加的行将显示在此' }}
                  />
                  <Button
                    type="primary"
                    loading={importLinksLoading}
                    disabled={!linkRows.some((r) => r.url.trim() && r.title.trim())}
                    onClick={() => void importLinks()}
                  >
                    导入全部有效行到 resources
                  </Button>
                </Space>
              ),
            },
            {
              key: 'file',
              label: '附件上传',
              children: (
                <Space direction="vertical" size={16} style={{ width: '100%' }}>
                  <Alert
                    type="info"
                    showIcon
                    message="选择附件并填写标题与分类，核对后批量导入（文件型资源）。"
                  />
                  <Upload
                    beforeUpload={fileBeforeUpload}
                    showUploadList={false}
                    multiple
                    accept="image/*,application/pdf,.doc,.docx,.ppt,.pptx,.xls,.xlsx,.zip,.rar,.7z"
                  >
                    <Button icon={<CloudUploadOutlined />}>选择附件（可多选）</Button>
                  </Upload>
                  <Table<PendingFileRow>
                    size="small"
                    rowKey="key"
                    columns={fileColumns}
                    dataSource={pendingFiles}
                    pagination={false}
                    locale={{ emptyText: '请选择要上传的附件' }}
                  />
                  <Button
                    type="primary"
                    loading={uploadLoading}
                    disabled={!pendingFiles.length}
                    onClick={() => void importFiles()}
                  >
                    上传并导入全部
                  </Button>
                </Space>
              ),
            },
          ]}
        />
      </Space>
    </div>
  )
}
