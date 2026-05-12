import { App, Button, Input, Space, Table, Typography } from 'antd'
import type { ColumnsType } from 'antd/es/table'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { useAuthStore } from '../../stores/useAuthStore'
import type { ArtFormItem, IchItem } from '../../types/art'
import { apiUrl } from '../../utils/apiBase'

async function parseApiError(res: Response): Promise<string> {
  try {
    const j = (await res.json()) as { error?: string }
    if (j?.error) return j.error
  } catch {
    /* ignore */
  }
  return `${res.status} ${res.statusText}`
}

type IchRow = { key: string; name: string; level: string }
type FormRow = { key: string; name: string; category: string }

function ichToRows(items: IchItem[]): IchRow[] {
  return items.map((x, i) => ({
    key: `ich-${i}`,
    name: x.name ?? '',
    level: x.level ?? '',
  }))
}

function rowsToIch(rows: IchRow[]): IchItem[] {
  return rows
    .map((r) => {
      const name = r.name.trim()
      const level = r.level.trim()
      if (!name && !level) return null
      return { name: name || '未命名', ...(level ? { level } : {}) }
    })
    .filter((x): x is IchItem => x != null)
}

function formsToRows(items: ArtFormItem[]): FormRow[] {
  return items.map((x, i) => ({
    key: `f-${i}`,
    name: x.name ?? '',
    category: x.category ?? '',
  }))
}

function rowsToForms(rows: FormRow[]): ArtFormItem[] {
  return rows
    .map((r) => {
      const name = r.name.trim()
      const category = r.category.trim()
      if (!name && !category) return null
      return { name: name || '其他', ...(category ? { category } : {}) }
    })
    .filter((x): x is ArtFormItem => x != null)
}

export function ArtExpandableRowContent({
  islandCase,
  initialNarrative,
  initialStructured,
  onAfterSave,
}: {
  islandCase: string
  initialNarrative: string
  initialStructured: {
    ich_items: IchItem[]
    art_forms: ArtFormItem[]
    migration_origin_tags: string[]
    case_highlights: string | null
  } | null
  onAfterSave: () => void
}) {
  const { message } = App.useApp()
  const token = useAuthStore((s) => s.token)
  const [narrative, setNarrative] = useState(initialNarrative)
  const [ichRows, setIchRows] = useState<IchRow[]>(() => ichToRows(initialStructured?.ich_items ?? []))
  const [formRows, setFormRows] = useState<FormRow[]>(() => formsToRows(initialStructured?.art_forms ?? []))
  const [originLine, setOriginLine] = useState(() =>
    (initialStructured?.migration_origin_tags ?? []).join('、'),
  )
  const [highlights, setHighlights] = useState(() => initialStructured?.case_highlights ?? '')
  const [savingText, setSavingText] = useState(false)
  const [previewing, setPreviewing] = useState(false)
  const [savingArt, setSavingArt] = useState(false)

  useEffect(() => {
    setNarrative(initialNarrative)
  }, [islandCase, initialNarrative])

  useEffect(() => {
    setIchRows(ichToRows(initialStructured?.ich_items ?? []))
    setFormRows(formsToRows(initialStructured?.art_forms ?? []))
    setOriginLine((initialStructured?.migration_origin_tags ?? []).join('、'))
    setHighlights(initialStructured?.case_highlights ?? '')
  }, [islandCase, initialStructured])

  const saveNarrative = useCallback(async () => {
    if (!token) {
      message.warning('请先登录')
      return
    }
    setSavingText(true)
    try {
      const res = await fetch(apiUrl('/api/island-cases/art-culture'), {
        method: 'PUT',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          island_case: islandCase,
          art_culture_text: narrative,
        }),
      })
      if (!res.ok) throw new Error(await parseApiError(res))
      message.success('已保存艺术文化原文至主表')
      onAfterSave()
    } catch (e) {
      message.error(e instanceof Error ? e.message : '保存失败')
    } finally {
      setSavingText(false)
    }
  }, [token, narrative, islandCase, message, onAfterSave])

  const runPreview = useCallback(async () => {
    if (!token) {
      message.warning('请先登录')
      return
    }
    const text = narrative.trim()
    if (!text) {
      message.warning('请先填写或保留艺术文化原文')
      return
    }
    setPreviewing(true)
    try {
      const res = await fetch(apiUrl('/api/island-cases/art-culture/ai-preview'), {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          art_culture_text: text,
        }),
      })
      const j = (await res.json()) as {
        error?: string
        ich_items?: IchItem[]
        art_forms?: ArtFormItem[]
        migration_origin_tags?: string[]
        case_highlights?: string | null
      }
      if (!res.ok) throw new Error(j.error ?? (await parseApiError(res)))
      setIchRows(ichToRows(Array.isArray(j.ich_items) ? j.ich_items : []))
      setFormRows(formsToRows(Array.isArray(j.art_forms) ? j.art_forms : []))
      setOriginLine((Array.isArray(j.migration_origin_tags) ? j.migration_origin_tags : []).join('、'))
      setHighlights(j.case_highlights ?? '')
      message.success('已生成预览（未写入数据库，可编辑后确认）')
    } catch (e) {
      message.error(e instanceof Error ? e.message : '预览失败')
    } finally {
      setPreviewing(false)
    }
  }, [token, narrative, message])

  const saveStructured = useCallback(async () => {
    if (!token) {
      message.warning('请先登录')
      return
    }
    setSavingArt(true)
    try {
      const migration_origin_tags = originLine
        .split(/[,，、;；\n]/)
        .map((s) => s.trim())
        .filter(Boolean)
      const art_structured = {
        ich_items: rowsToIch(ichRows),
        art_forms: rowsToForms(formRows),
        migration_origin_tags,
        case_highlights: highlights.trim() || null,
      }
      const res = await fetch(apiUrl('/api/island-cases/art-culture/ai-save'), {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          island_case: islandCase,
          art_structured,
        }),
      })
      const j = (await res.json()) as { error?: string }
      if (!res.ok) throw new Error(j.error ?? (await parseApiError(res)))
      message.success('已写入 art 表')
      onAfterSave()
    } catch (e) {
      message.error(e instanceof Error ? e.message : '保存失败')
    } finally {
      setSavingArt(false)
    }
  }, [token, islandCase, ichRows, formRows, originLine, highlights, message, onAfterSave])

  const aiSaveFromText = useCallback(async () => {
    if (!token) {
      message.warning('请先登录')
      return
    }
    const text = narrative.trim()
    if (!text) {
      message.warning('原文为空，无法归纳')
      return
    }
    setSavingArt(true)
    try {
      const res = await fetch(apiUrl('/api/island-cases/art-culture/ai-save'), {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          island_case: islandCase,
          art_culture_text: text,
        }),
      })
      const j = (await res.json()) as {
        error?: string
        ich_items?: IchItem[]
        art_forms?: ArtFormItem[]
        migration_origin_tags?: string[]
        case_highlights?: string | null
      }
      if (!res.ok) throw new Error(j.error ?? (await parseApiError(res)))
      setIchRows(ichToRows(Array.isArray(j.ich_items) ? j.ich_items : []))
      setFormRows(formsToRows(Array.isArray(j.art_forms) ? j.art_forms : []))
      setOriginLine((Array.isArray(j.migration_origin_tags) ? j.migration_origin_tags : []).join('、'))
      setHighlights(j.case_highlights ?? '')
      message.success('已归纳并写入 art 表')
      onAfterSave()
    } catch (e) {
      message.error(e instanceof Error ? e.message : '写入失败')
    } finally {
      setSavingArt(false)
    }
  }, [token, narrative, islandCase, message, onAfterSave])

  const ichColumns: ColumnsType<IchRow> = useMemo(
    () => [
      {
        title: '非遗名称',
        dataIndex: 'name',
        render: (_v, record) => (
          <Input
            size="small"
            value={record.name}
            disabled={!token}
            onChange={(e) => {
              const v = e.target.value
              setIchRows((prev) => prev.map((r) => (r.key === record.key ? { ...r, name: v } : r)))
            }}
          />
        ),
      },
      {
        title: '级别',
        dataIndex: 'level',
        width: 120,
        render: (_v, record) => (
          <Input
            size="small"
            value={record.level}
            placeholder="国家级等"
            disabled={!token}
            onChange={(e) => {
              const v = e.target.value
              setIchRows((prev) => prev.map((r) => (r.key === record.key ? { ...r, level: v } : r)))
            }}
          />
        ),
      },
      {
        title: '',
        key: 'act',
        width: 64,
        render: (_v, record) => (
          <Button
            type="link"
            size="small"
            danger
            disabled={!token}
            onClick={() => setIchRows((prev) => prev.filter((r) => r.key !== record.key))}
          >
            删
          </Button>
        ),
      },
    ],
    [token],
  )

  const formColumns: ColumnsType<FormRow> = useMemo(
    () => [
      {
        title: '艺术形式',
        dataIndex: 'name',
        render: (_v, record) => (
          <Input
            size="small"
            value={record.name}
            disabled={!token}
            onChange={(e) => {
              const v = e.target.value
              setFormRows((prev) => prev.map((r) => (r.key === record.key ? { ...r, name: v } : r)))
            }}
          />
        ),
      },
      {
        title: '大类',
        dataIndex: 'category',
        width: 120,
        render: (_v, record) => (
          <Input
            size="small"
            value={record.category}
            placeholder="戏曲/工艺…"
            disabled={!token}
            onChange={(e) => {
              const v = e.target.value
              setFormRows((prev) => prev.map((r) => (r.key === record.key ? { ...r, category: v } : r)))
            }}
          />
        ),
      },
      {
        title: '',
        key: 'act',
        width: 64,
        render: (_v, record) => (
          <Button
            type="link"
            size="small"
            danger
            disabled={!token}
            onClick={() => setFormRows((prev) => prev.filter((r) => r.key !== record.key))}
          >
            删
          </Button>
        ),
      },
    ],
    [token],
  )

  return (
    <div style={{ maxWidth: 'min(100%, 1280px)' }}>
      <Typography.Text strong style={{ display: 'block', marginBottom: 8 }}>
        艺术文化（原文）
      </Typography.Text>
      <Input.TextArea
        value={narrative}
        onChange={(e) => setNarrative(e.target.value)}
        placeholder="艺术文化维度正文"
        disabled={!token}
        autoSize={{ minRows: 4, maxRows: 22 }}
        style={{ width: '100%' }}
      />
      <Space style={{ marginTop: 8 }} wrap>
        <Button
          size="small"
          type="primary"
          loading={savingText}
          disabled={!token}
          onClick={() => void saveNarrative()}
        >
          保存原文
        </Button>
      </Space>

      <Typography.Paragraph type="secondary" style={{ marginTop: 16, marginBottom: 8 }}>
        结构化归纳（art 表）：非遗条目、艺术形式、来源地标签、个案特色。可先「AI 预览」再编辑确认写入。
      </Typography.Paragraph>
      <Space style={{ marginBottom: 8 }} wrap>
        <Button size="small" loading={previewing} disabled={!token} onClick={() => void runPreview()}>
          AI 预览（不写入）
        </Button>
        <Button size="small" loading={savingArt} disabled={!token} onClick={() => void aiSaveFromText()}>
          AI 归纳并写入 art 表
        </Button>
        <Button
          size="small"
          type="primary"
          loading={savingArt}
          disabled={!token}
          onClick={() => void saveStructured()}
        >
          确认当前表单写入 art 表
        </Button>
      </Space>

      <Typography.Text strong style={{ display: 'block', marginBottom: 8 }}>
        非遗条目
      </Typography.Text>
      <Table
        size="small"
        pagination={false}
        rowKey="key"
        columns={ichColumns}
        dataSource={ichRows}
        locale={{ emptyText: '暂无，可点击下方添加' }}
      />
      <Button
        size="small"
        style={{ marginTop: 8, marginBottom: 16 }}
        disabled={!token}
        onClick={() =>
          setIchRows((prev) => [...prev, { key: `ich-${Date.now()}`, name: '', level: '' }])
        }
      >
        添加非遗条目
      </Button>

      <Typography.Text strong style={{ display: 'block', marginBottom: 8 }}>
        艺术形式
      </Typography.Text>
      <Table
        size="small"
        pagination={false}
        rowKey="key"
        columns={formColumns}
        dataSource={formRows}
        locale={{ emptyText: '暂无，可点击下方添加' }}
      />
      <Button
        size="small"
        style={{ marginTop: 8, marginBottom: 12 }}
        disabled={!token}
        onClick={() =>
          setFormRows((prev) => [...prev, { key: `f-${Date.now()}`, name: '', category: '' }])
        }
      >
        添加艺术形式
      </Button>

      <div style={{ marginBottom: 12 }}>
        <Typography.Text type="secondary" style={{ fontSize: 12 }}>
          移民来源地相关标签（顿号、逗号或换行分隔）
        </Typography.Text>
        <Input.TextArea
          value={originLine}
          onChange={(e) => setOriginLine(e.target.value)}
          placeholder="如：江淮、江南、江西"
          disabled={!token}
          autoSize={{ minRows: 2, maxRows: 6 }}
          style={{ marginTop: 4, width: '100%' }}
        />
      </div>

      <div style={{ marginBottom: 8 }}>
        <Typography.Text type="secondary" style={{ fontSize: 12 }}>
          个案艺术文化特色提炼
        </Typography.Text>
        <Input.TextArea
          value={highlights}
          onChange={(e) => setHighlights(e.target.value)}
          placeholder="归纳该个案在艺术文化上的鲜明特征"
          disabled={!token}
          autoSize={{ minRows: 4, maxRows: 16 }}
          style={{ marginTop: 4, width: '100%' }}
        />
      </div>
    </div>
  )
}
