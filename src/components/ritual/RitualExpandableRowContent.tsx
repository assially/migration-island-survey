import { App, Button, Input, Space, Table, Typography } from 'antd'
import type { ColumnsType } from 'antd/es/table'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { useAuthStore } from '../../stores/useAuthStore'
import type { CeremonyStageGroup } from '../../types/ritual'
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

function stagesToRows(stages: CeremonyStageGroup[]): { key: string; category: string; stepsLine: string }[] {
  return stages.map((s, i) => ({
    key: `${i}`,
    category: s.category,
    stepsLine: s.steps.join('、'),
  }))
}

function rowsToStages(rows: { category: string; stepsLine: string }[]): CeremonyStageGroup[] {
  return rows
    .map((r) => {
      const cat = r.category.trim()
      const steps = r.stepsLine
        .split(/[,，、;；]/)
        .map((x) => x.trim())
        .filter(Boolean)
      if (!cat && !steps.length) return null
      return { category: cat || '其他', steps }
    })
    .filter((x): x is CeremonyStageGroup => x != null)
}

export function RitualExpandableRowContent({
  islandCase,
  initialNarrative,
  initialStructured,
  onAfterSave,
}: {
  islandCase: string
  initialNarrative: string
  initialStructured: {
    preservation_level: string | null
    central_surrounding_diff: string | null
    ceremony_stages: CeremonyStageGroup[]
  } | null
  onAfterSave: () => void
}) {
  const { message } = App.useApp()
  const token = useAuthStore((s) => s.token)
  const [narrative, setNarrative] = useState(initialNarrative)
  const [preservation, setPreservation] = useState(
    () => initialStructured?.preservation_level ?? '',
  )
  const [diffText, setDiffText] = useState(() => initialStructured?.central_surrounding_diff ?? '')
  const [stageRows, setStageRows] = useState(() =>
    stagesToRows(initialStructured?.ceremony_stages ?? []),
  )
  const [savingText, setSavingText] = useState(false)
  const [previewing, setPreviewing] = useState(false)
  const [savingRitual, setSavingRitual] = useState(false)

  useEffect(() => {
    setNarrative(initialNarrative)
  }, [islandCase, initialNarrative])

  useEffect(() => {
    setPreservation(initialStructured?.preservation_level ?? '')
    setDiffText(initialStructured?.central_surrounding_diff ?? '')
    setStageRows(stagesToRows(initialStructured?.ceremony_stages ?? []))
  }, [islandCase, initialStructured])

  const saveNarrative = useCallback(async () => {
    if (!token) {
      message.warning('请先登录')
      return
    }
    setSavingText(true)
    try {
      const res = await fetch(apiUrl('/api/island-cases/life-ritual'), {
        method: 'PUT',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          island_case: islandCase,
          life_ritual_text: narrative,
        }),
      })
      if (!res.ok) throw new Error(await parseApiError(res))
      message.success('已保存人生仪礼原文至主表')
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
      message.warning('请先填写或保留原文')
      return
    }
    setPreviewing(true)
    try {
      const res = await fetch(apiUrl('/api/island-cases/life-ritual/ai-preview'), {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ life_ritual_text: text }),
      })
      const j = (await res.json()) as {
        error?: string
        preservation_level?: string | null
        central_surrounding_diff?: string | null
        ceremony_stages?: CeremonyStageGroup[]
      }
      if (!res.ok) throw new Error(j.error ?? (await parseApiError(res)))
      setPreservation(j.preservation_level ?? '')
      setDiffText(j.central_surrounding_diff ?? '')
      setStageRows(stagesToRows(Array.isArray(j.ceremony_stages) ? j.ceremony_stages : []))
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
    setSavingRitual(true)
    try {
      const life_ritual_structured = {
        preservation_level: preservation.trim() || null,
        central_surrounding_diff: diffText.trim() || null,
        ceremony_stages: rowsToStages(stageRows),
      }
      const res = await fetch(apiUrl('/api/island-cases/life-ritual/ai-save'), {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          island_case: islandCase,
          life_ritual_structured,
        }),
      })
      const j = (await res.json()) as { error?: string }
      if (!res.ok) throw new Error(j.error ?? (await parseApiError(res)))
      message.success('已写入 ritual 表')
      onAfterSave()
    } catch (e) {
      message.error(e instanceof Error ? e.message : '保存失败')
    } finally {
      setSavingRitual(false)
    }
  }, [token, islandCase, preservation, diffText, stageRows, message, onAfterSave])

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
    setSavingRitual(true)
    try {
      const res = await fetch(apiUrl('/api/island-cases/life-ritual/ai-save'), {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          island_case: islandCase,
          life_ritual_text: text,
        }),
      })
      const j = (await res.json()) as {
        error?: string
        preservation_level?: string | null
        central_surrounding_diff?: string | null
        ceremony_stages?: CeremonyStageGroup[]
      }
      if (!res.ok) throw new Error(j.error ?? (await parseApiError(res)))
      setPreservation(j.preservation_level ?? '')
      setDiffText(j.central_surrounding_diff ?? '')
      setStageRows(stagesToRows(Array.isArray(j.ceremony_stages) ? j.ceremony_stages : []))
      message.success('已归纳并写入 ritual 表')
      onAfterSave()
    } catch (e) {
      message.error(e instanceof Error ? e.message : '写入失败')
    } finally {
      setSavingRitual(false)
    }
  }, [token, narrative, islandCase, message, onAfterSave])

  const stageColumns: ColumnsType<{ key: string; category: string; stepsLine: string }> = useMemo(
    () => [
      {
        title: '礼仪大类',
        dataIndex: 'category',
        width: 140,
        render: (_v, record) => (
          <Input
            size="small"
            value={record.category}
            placeholder="如：婚礼"
            disabled={!token}
            onChange={(e) => {
              const v = e.target.value
              setStageRows((prev) =>
                prev.map((r) => (r.key === record.key ? { ...r, category: v } : r)),
              )
            }}
          />
        ),
      },
      {
        title: '环节（顿号或逗号分隔）',
        dataIndex: 'stepsLine',
        render: (_v, record) => (
          <Input
            size="small"
            value={record.stepsLine}
            placeholder="议婚、说亲、拜堂"
            disabled={!token}
            onChange={(e) => {
              const v = e.target.value
              setStageRows((prev) =>
                prev.map((r) => (r.key === record.key ? { ...r, stepsLine: v } : r)),
              )
            }}
          />
        ),
      },
      {
        title: '',
        key: 'act',
        width: 72,
        render: (_v, record) => (
          <Button
            type="link"
            size="small"
            danger
            disabled={!token}
            onClick={() =>
              setStageRows((prev) => prev.filter((r) => r.key !== record.key))
            }
          >
            删除
          </Button>
        ),
      },
    ],
    [token],
  )

  return (
    <div style={{ maxWidth: 'min(100%, 1280px)' }}>
      <Typography.Text strong style={{ display: 'block', marginBottom: 6 }}>
        人生仪礼（原文）
      </Typography.Text>
      <Input.TextArea
        value={narrative}
        onChange={(e) => setNarrative(e.target.value)}
        placeholder="人生仪礼维度正文"
        disabled={!token}
        autoSize={{ minRows: 3, maxRows: 18 }}
        style={{ width: '100%' }}
      />
      <Space style={{ marginTop: 6 }} wrap size="small">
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

      <Typography.Text type="secondary" style={{ display: 'block', marginTop: 8, marginBottom: 6, fontSize: 12 }}>
        结构化归纳：「礼制保留程度」见主表列（悬停可看全文）；此处编辑礼仪大类与环节。可先「AI 预览」再「确认写入」，或「AI
        归纳并写入」。
      </Typography.Text>
      <Space style={{ marginBottom: 8 }} wrap size="small">
        <Button size="small" loading={previewing} disabled={!token} onClick={() => void runPreview()}>
          AI 预览（不写入）
        </Button>
        <Button size="small" loading={savingRitual} disabled={!token} onClick={() => void aiSaveFromText()}>
          AI 归纳并写入 ritual 表
        </Button>
        <Button
          size="small"
          type="primary"
          loading={savingRitual}
          disabled={!token}
          onClick={() => void saveStructured()}
        >
          确认当前表单写入 ritual 表
        </Button>
      </Space>

      <Typography.Text strong style={{ display: 'block', marginTop: 4, marginBottom: 6 }}>
        编辑礼仪大类与环节
      </Typography.Text>
      <Table
        size="small"
        pagination={false}
        rowKey="key"
        columns={stageColumns}
        dataSource={stageRows}
        locale={{ emptyText: '暂无环节，可点击下方添加' }}
      />
      <Button
        size="small"
        style={{ marginTop: 6 }}
        disabled={!token}
        onClick={() =>
          setStageRows((prev) => [
            ...prev,
            { key: `n-${Date.now()}`, category: '', stepsLine: '' },
          ])
        }
      >
        添加礼仪大类
      </Button>
    </div>
  )
}
