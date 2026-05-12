import { App, Button, Input, Space, Typography } from 'antd'
import { useCallback, useEffect, useState } from 'react'
import type { BuildingRow } from '../../types/building'
import type { ArchitectureTableRow } from '../../utils/architectureAnalysis'
import { useAuthStore } from '../../stores/useAuthStore'
import { apiUrl } from '../../utils/apiBase'
import { ArchitectureExpandableSegmentsTable } from './ArchitectureExpandableSegmentsTable'

async function parseApiError(res: Response): Promise<string> {
  try {
    const j = (await res.json()) as { error?: string }
    if (j?.error) return j.error
  } catch {
    /* ignore */
  }
  return `${res.status} ${res.statusText}`
}

export function ArchitectureExpandableRowContent({
  record,
  buildingRows,
  onRefreshCases,
  onRefreshBuilding,
}: {
  record: ArchitectureTableRow
  buildingRows: BuildingRow[]
  onRefreshCases: () => void
  onRefreshBuilding: () => void
}) {
  const { message } = App.useApp()
  const token = useAuthStore((s) => s.token)
  const [narrative, setNarrative] = useState(() => record.narrative ?? '')
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    setNarrative(record.narrative ?? '')
  }, [record.island_case, record.narrative])

  const saveNarrative = useCallback(async () => {
    if (!token) {
      message.warning('请先登录')
      return
    }
    setSaving(true)
    try {
      const res = await fetch(apiUrl('/api/island-cases/architecture'), {
        method: 'PUT',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          island_case: record.island_case,
          architecture_text: narrative,
        }),
      })
      if (!res.ok) throw new Error(await parseApiError(res))
      message.success('已保存建筑原文至主表')
      onRefreshCases()
    } catch (e) {
      message.error(e instanceof Error ? e.message : '保存失败')
    } finally {
      setSaving(false)
    }
  }, [token, narrative, record.island_case, message, onRefreshCases])

  return (
    <div style={{ maxWidth: 'min(100%, 1280px)' }}>
      <div style={{ marginBottom: 12 }}>
        <Typography.Text strong style={{ display: 'block', marginBottom: 8 }}>
          建筑（原文）
        </Typography.Text>
        <Input.TextArea
          value={narrative}
          onChange={(e) => setNarrative(e.target.value)}
          placeholder="建筑维度正文"
          disabled={!token}
          autoSize={{ minRows: 4, maxRows: 24 }}
          style={{ width: '100%' }}
        />
        <Space style={{ marginTop: 8 }}>
          <Button size="small" type="primary" loading={saving} disabled={!token} onClick={() => void saveNarrative()}>
            保存原文
          </Button>
        </Space>
      </div>
      <ArchitectureExpandableSegmentsTable
        islandCase={record.island_case}
        archRow={record}
        buildingRows={buildingRows}
        architectureText={narrative}
        onSaved={onRefreshBuilding}
      />
    </div>
  )
}
