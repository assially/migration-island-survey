import { MinusCircleOutlined, PlusOutlined } from '@ant-design/icons'
import { App, Button, Input, Space, Table } from 'antd'
import type { ColumnsType } from 'antd/es/table'
import { useCallback, useEffect, useMemo, useState } from 'react'
import type { BuildingRow } from '../../types/building'
import type { ArchitectureTableRow } from '../../utils/architectureAnalysis'
import { splitBuildingFieldToSegments } from '../../utils/architectureAnalysis'
import { apiUrl } from '../../utils/apiBase'
import { useAuthStore } from '../../stores/useAuthStore'

/** 与主表「文化标签…文化符号」六列一一对应（building 表字段） */
const MAIN_ROWS = [
  { dim: 'cultural_tags' as const, label: '文化标签' },
  { dim: 'form_style' as const, label: '形制' },
  { dim: 'materials' as const, label: '材料' },
  { dim: 'structure' as const, label: '结构' },
  { dim: 'defensive_design' as const, label: '防御设计' },
  { dim: 'cultural_symbols' as const, label: '文化符号' },
]

type MainDimKey = (typeof MAIN_ROWS)[number]['dim']

const DIM_KEYS_ALL = [
  'geographic_relation',
  'cultural_tags',
  'form_style',
  'materials',
  'structure',
  'defensive_design',
  'cultural_symbols',
] as const

type DimKeyAll = (typeof DIM_KEYS_ALL)[number]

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

function emptyMainSegments(): Record<MainDimKey, string[]> {
  return {
    cultural_tags: [''],
    form_style: [''],
    materials: [''],
    structure: [''],
    defensive_design: [''],
    cultural_symbols: [''],
  }
}

function initMainSegments(
  dim: BuildingRow | undefined,
  archRow: ArchitectureTableRow,
): Record<MainDimKey, string[]> {
  const out = emptyMainSegments()
  if (dim) {
    for (const { dim: k } of MAIN_ROWS) {
      const raw = dim[k]
      const parts = splitBuildingFieldToSegments(raw)
      out[k] = parts.length ? parts : ['']
    }
  } else {
    out.cultural_tags = archRow.tags.length ? [...archRow.tags] : ['']
    out.form_style = splitBuildingFieldToSegments(archRow.features.form)
    out.materials = splitBuildingFieldToSegments(archRow.features.material)
    out.structure = splitBuildingFieldToSegments(archRow.features.structure)
    out.defensive_design = splitBuildingFieldToSegments(archRow.features.defense)
    out.cultural_symbols = splitBuildingFieldToSegments(archRow.features.symbol)
    for (const { dim: k } of MAIN_ROWS) {
      if (!out[k].length) out[k] = ['']
    }
  }
  return out
}

function joinParts(parts: string[]): string {
  return parts.map((x) => x.trim()).filter(Boolean).join('、')
}

/** 主表未展示「地理关联」，保存时从库或主表摘要保留 */
function buildDimensionsPayload(
  segments: Record<MainDimKey, string[]>,
  dim: BuildingRow | undefined,
  archRow: ArchitectureTableRow,
): Record<DimKeyAll, string> {
  const geo =
    (dim?.geographic_relation != null && String(dim.geographic_relation).trim()) ||
    String(archRow.geography ?? '').trim() ||
    ''
  return {
    geographic_relation: geo,
    cultural_tags: joinParts(segments.cultural_tags).slice(0, 512),
    form_style: joinParts(segments.form_style),
    materials: joinParts(segments.materials),
    structure: joinParts(segments.structure),
    defensive_design: joinParts(segments.defensive_design),
    cultural_symbols: joinParts(segments.cultural_symbols),
  }
}

function rowToFieldsFromDim(row: BuildingRow | undefined): Record<DimKeyAll, string> {
  const pick = (k: DimKeyAll) => (row?.[k] != null ? String(row[k]) : '')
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

function dimensionsApiToMainSegments(d: Partial<Record<DimKeyAll, string | null>>): Record<MainDimKey, string[]> {
  const out = emptyMainSegments()
  for (const { dim: k } of MAIN_ROWS) {
    const v = d[k]
    const parts = splitBuildingFieldToSegments(v != null ? String(v) : '')
    out[k] = parts.length ? parts : ['']
  }
  return out
}

type SegmentsTableRow = { key: string }

export function ArchitectureExpandableSegmentsTable({
  islandCase,
  archRow,
  buildingRows,
  architectureText,
  onSaved,
}: {
  islandCase: string
  archRow: ArchitectureTableRow
  buildingRows: BuildingRow[]
  architectureText: string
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
        ? JSON.stringify(DIM_KEYS_ALL.map((k) => dimensionRow[k] ?? ''))
        : '',
    [dimensionRow],
  )

  const [segments, setSegments] = useState<Record<MainDimKey, string[]>>(() =>
    initMainSegments(dimensionRow, archRow),
  )
  const [aiBusy, setAiBusy] = useState(false)

  useEffect(() => {
    const row = buildingRows.find(
      (r) => r.island_case === islandCase && !(r.url != null && String(r.url).trim()),
    )
    setSegments(initMainSegments(row, archRow))
  }, [serverSig, buildingRows, islandCase, archRow])

  const setSegAt = (k: MainDimKey, i: number, v: string) => {
    setSegments((prev) => {
      const next = { ...prev, [k]: [...prev[k]] }
      next[k][i] = v
      return next
    })
  }

  const addSeg = (k: MainDimKey) => {
    setSegments((prev) => ({ ...prev, [k]: [...prev[k], ''] }))
  }

  const removeSeg = (k: MainDimKey, i: number) => {
    setSegments((prev) => {
      const filtered = prev[k].filter((_, j) => j !== i)
      return { ...prev, [k]: filtered.length ? filtered : [''] }
    })
  }

  const saveToDb = useCallback(async () => {
    if (!token) {
      message.warning('请先登录')
      return
    }
    const dim = buildingRows.find(
      (r) => r.island_case === islandCase && !(r.url != null && String(r.url).trim()),
    )
    const dimensions = buildDimensionsPayload(segments, dim, archRow)
    const hasAny = DIM_KEYS_ALL.some((k) => String(dimensions[k] ?? '').trim())
    if (!hasAny && !architectureText.trim()) {
      message.warning('请先填写句段或确保建筑原文非空')
      return
    }
    setAiBusy(true)
    try {
      const body: Record<string, unknown> = { island_case: islandCase }
      if (hasAny) {
        body.dimensions = dimensions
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
        j.mode === 'update' ? `已更新 building（id ${j.id ?? '—'}）` : `已写入 building（id ${j.id ?? '—'}）`,
      )
      onSaved()
    } catch (e) {
      message.error(e instanceof Error ? e.message : '保存失败')
    } finally {
      setAiBusy(false)
    }
  }, [token, islandCase, segments, archRow, architectureText, message, onSaved, buildingRows])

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
        dimensions?: Partial<Record<DimKeyAll, string | null>>
      }
      const d = j.dimensions
      if (!d) {
        message.warning('接口未返回 dimensions')
        return
      }
      const full = rowToFieldsFromDim(undefined)
      for (const k of DIM_KEYS_ALL) {
        const v = d[k]
        full[k] = v != null ? String(v) : ''
      }
      setSegments(dimensionsApiToMainSegments(full))
      message.success('识别结果已填入下方，确认后请点击「写入数据库」保存至 building')
    } catch (e) {
      message.error(e instanceof Error ? e.message : '识别失败')
    } finally {
      setAiBusy(false)
    }
  }, [token, architectureText, message])

  const dataSource: SegmentsTableRow[] = useMemo(() => [{ key: 'row' }], [])

  const columns: ColumnsType<SegmentsTableRow> = MAIN_ROWS.map(({ dim, label }) => ({
    title: label,
    key: dim,
    width: 132,
    align: 'left',
    onHeaderCell: () => ({ style: { textAlign: 'center', whiteSpace: 'normal' } }),
    onCell: () => ({ style: { verticalAlign: 'top' } }),
    render: () => {
      const k = dim
      const lines = segments[k].length ? segments[k] : ['']
      return (
        <Space direction="vertical" size={4} style={{ width: '100%', minWidth: 96 }}>
          {lines.map((line, i) => (
            <Space key={`${k}-${i}`} style={{ width: '100%' }} align="start">
              <Input.TextArea
                value={line}
                onChange={(e) => setSegAt(k, i, e.target.value)}
                placeholder="句段"
                disabled={!token}
                autoSize={{ minRows: 1, maxRows: 12 }}
                style={{ flex: 1, minWidth: 0 }}
              />
              <Button
                type="text"
                danger
                size="small"
                icon={<MinusCircleOutlined />}
                disabled={!token || lines.length <= 1}
                onClick={() => removeSeg(k, i)}
                aria-label="删除"
              />
            </Space>
          ))}
          <Button
            type="dashed"
            size="small"
            icon={<PlusOutlined />}
            onClick={() => addSeg(k)}
            disabled={!token}
          >
            添加
          </Button>
        </Space>
      )
    },
  }))

  return (
    <div style={{ marginTop: 12, maxWidth: '100%' }}>

      <Space wrap style={{ marginBottom: 10 }}>
        <Button size="small" disabled={!token || aiBusy} onClick={() => void previewAi()}>
          AI 识别预览
        </Button>
        <Button size="small" type="primary" disabled={!token || aiBusy} onClick={() => void saveToDb()}>
          写入数据库
        </Button>
      </Space>
      <Table<SegmentsTableRow>
        className="architecture-expand-segments-table"
        size="small"
        rowKey="key"
        pagination={false}
        columns={columns}
        dataSource={dataSource}
        scroll={{ x: 'max-content' }}
      />
    </div>
  )
}
