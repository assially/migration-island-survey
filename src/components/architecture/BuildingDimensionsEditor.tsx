import { App, Button, Input, Space, Typography } from 'antd'
import { useCallback, useEffect, useMemo, useState } from 'react'
import type { BuildingRow } from '../../types/building'
import { apiUrl } from '../../utils/apiBase'
import { useAuthStore } from '../../stores/useAuthStore'

const DIM_KEYS = [
  'geographic_relation',
  'cultural_tags',
  'form_style',
  'materials',
  'structure',
  'defensive_design',
  'cultural_symbols',
] as const

type DimKey = (typeof DIM_KEYS)[number]

const LABELS: Record<DimKey, string> = {
  geographic_relation: '地理关联',
  cultural_tags: '文化标签',
  form_style: '形制',
  materials: '材料',
  structure: '结构',
  defensive_design: '防御设计',
  cultural_symbols: '文化符号',
}

function jsonAuthHeaders(token: string): HeadersInit {
  return { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }
}

async function parseApiError(res: Response): Promise<string> {
  try {
    const j = (await res.json()) as { error?: string }
    if (j?.error) return j.error
  } catch {
    /* ignore */
  }
  return `${res.status} ${res.statusText}`
}

function rowToFields(row: BuildingRow | undefined): Record<DimKey, string> {
  const pick = (k: DimKey) => (row?.[k] != null ? String(row[k]) : '')
  return {
    geographic_relation: pick('geographic_relation'),
    cultural_tags: pick('cultural_tags'),
    form_style: pick('form_style'),
    materials: pick('materials'),
    structure: pick('structure'),
    defensive_design: pick('defensive_design'),
    cultural_symbols: pick('cultural_symbols'),
  }
}

/**
 * DeepSeek 识别七个维度并写入 `building` 表（无 url 的维度行；已存在则更新）。
 */
export function BuildingDimensionsEditor({
  islandCase,
  architectureText,
  buildingRows,
  onSaved,
}: {
  islandCase: string
  architectureText: string
  buildingRows: BuildingRow[]
  onSaved: () => void
}) {
  const { message } = App.useApp()
  const token = useAuthStore((s) => s.token)

  const dimensionRow = useMemo(
    () =>
      buildingRows.find(
        (r) => r.island_case === islandCase && !(r.url != null && String(r.url).trim()),
      ),
    [buildingRows, islandCase],
  )

  const serverSig = useMemo(
    () =>
      dimensionRow
        ? JSON.stringify(DIM_KEYS.map((k) => dimensionRow[k] ?? ''))
        : '',
    [dimensionRow],
  )

  const [fields, setFields] = useState<Record<DimKey, string>>(() => rowToFields(dimensionRow))
  const [aiBusy, setAiBusy] = useState(false)

  useEffect(() => {
    const row = buildingRows.find(
      (r) => r.island_case === islandCase && !(r.url != null && String(r.url).trim()),
    )
    setFields(rowToFields(row))
  }, [serverSig, buildingRows, islandCase])

  const setField = (k: DimKey, v: string) => {
    setFields((prev) => ({ ...prev, [k]: v }))
  }

  const previewAi = useCallback(async () => {
    if (!token) {
      message.warning('请先登录')
      return
    }
    const text = architectureText.trim()
    if (!text) {
      message.warning('当前个案建筑原文为空，无法识别')
      return
    }
    setAiBusy(true)
    try {
      const res = await fetch(apiUrl('/api/island-cases/architecture/ai-preview'), {
        method: 'POST',
        headers: jsonAuthHeaders(token),
        body: JSON.stringify({ architecture_text: text }),
      })
      if (!res.ok) throw new Error(await parseApiError(res))
      const j = (await res.json()) as {
        dimensions?: Partial<Record<DimKey, string | null>>
      }
      const d = j.dimensions
      if (!d) {
        message.warning('接口未返回 dimensions')
        return
      }
      const next = rowToFields(undefined)
      for (const k of DIM_KEYS) {
        const v = d[k]
        next[k] = v != null ? String(v) : ''
      }
      setFields(next)
      const saveRes = await fetch(apiUrl('/api/island-cases/architecture/ai-save'), {
        method: 'POST',
        headers: jsonAuthHeaders(token),
        body: JSON.stringify({ island_case: islandCase, dimensions: next }),
      })
      if (!saveRes.ok) throw new Error(await parseApiError(saveRes))
      message.success('已识别并写入 building 表，可继续编辑后再次保存')
      onSaved()
    } catch (e) {
      message.error(e instanceof Error ? e.message : '识别失败')
    } finally {
      setAiBusy(false)
    }
  }, [token, architectureText, message, islandCase, onSaved])

  const saveToDb = useCallback(async () => {
    if (!token) {
      message.warning('请先登录')
      return
    }
    const hasAny = DIM_KEYS.some((k) => fields[k].trim())
    if (!hasAny && !architectureText.trim()) {
      message.warning('请先填写识别结果或确保建筑原文非空')
      return
    }
    setAiBusy(true)
    try {
      const body: Record<string, unknown> = { island_case: islandCase }
      if (hasAny) {
        body.dimensions = fields
      } else {
        body.architecture_text = architectureText
      }
      const res = await fetch(apiUrl('/api/island-cases/architecture/ai-save'), {
        method: 'POST',
        headers: jsonAuthHeaders(token),
        body: JSON.stringify(body),
      })
      if (!res.ok) throw new Error(await parseApiError(res))
      const j = (await res.json()) as { id?: number; mode?: string }
      message.success(
        j.mode === 'update' ? `已更新 building 记录（id ${j.id ?? '—'}）` : `已写入 building（id ${j.id ?? '—'}）`,
      )
      onSaved()
    } catch (e) {
      message.error(e instanceof Error ? e.message : '保存失败')
    } finally {
      setAiBusy(false)
    }
  }, [token, islandCase, fields, architectureText, message, onSaved])

  return (
    <div style={{ marginTop: 12, maxWidth: 960 }}>
      <Typography.Text type="secondary" style={{ fontSize: 12, display: 'block', marginBottom: 8 }}>
        个案「{islandCase}」建筑维度入库（表{' '}
        <Typography.Text code>building</Typography.Text>
        ，无附件行：六项维度存 building 窄表；地理关联仅界面编辑不入库）
        {dimensionRow?.id != null ? (
          <>
            {' '}
            · 库内维度行 id：<Typography.Text code>{dimensionRow.id}</Typography.Text>
          </>
        ) : null}
      </Typography.Text>
      <Space wrap style={{ marginBottom: 10 }}>
        <Button size="small" type="primary" disabled={!token || aiBusy} onClick={() => void previewAi()}>
          AI 识别并入库
        </Button>
        <Button size="small" disabled={!token || aiBusy} onClick={() => void saveToDb()}>
          写入数据库
        </Button>
      </Space>
      <Space direction="vertical" size={8} style={{ width: '100%' }}>
        {DIM_KEYS.map((k) => (
          <div key={k}>
            <Typography.Text style={{ fontSize: 12, display: 'block', marginBottom: 4 }}>
              {LABELS[k]}
            </Typography.Text>
            <Input.TextArea
              rows={k === 'geographic_relation' || k === 'cultural_tags' ? 2 : 2}
              value={fields[k]}
              onChange={(e) => setField(k, e.target.value)}
              placeholder={token ? '识别或手填' : '登录后可识别并写入'}
              disabled={!token}
            />
          </div>
        ))}
      </Space>
    </div>
  )
}
