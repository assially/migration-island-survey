import { Alert, Card, Col, Modal, Row, Select, Space, Table, Tag, Typography } from 'antd'
import type { ColumnsType } from 'antd/es/table'
import ReactECharts from 'echarts-for-react'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { fetchLocations } from '../../api/locations'
import { useIslandCases } from '../../hooks/useIslandCases'
import { useRitualRows } from '../../hooks/useRitualRows'
import type { IslandCaseRow } from '../../types/islandCase'
import { CASE_NAME_KEY, MIGRATION_TYPE_KEY } from '../../types/islandCase'
import type { LocationRow } from '../../types/location'
import type { RitualRow } from '../../types/ritual'
import { colorForMigrationType } from '../../utils/migrationTypeShadowColors'
import { ritualTableRows } from '../../utils/ritualLocalHints'
import { BuildingAttachmentsPanel } from '../architecture/BuildingAttachmentsPanel'
import { RitualCeremonyFlowchart } from './RitualCeremonyFlowchart'
import { RitualExpandableRowContent } from './RitualExpandableRowContent'

const RITUAL_RESOURCE_SUB = '人生仪礼'

type RitualTableRow = ReturnType<typeof ritualTableRows>[number]

type MergedRitualRow = RitualTableRow & {
  migration_type: string
  province: string
}

export function RitualAnalysisPanel() {
  const { data, loading, error, refetch: refetchCases } = useIslandCases()
  const { rows: ritualRows, loading: ritualLoading, refresh: refreshRitual } = useRitualRows()
  const cases = useMemo(() => data?.cases ?? [], [data])
  const [searchParams] = useSearchParams()
  const caseFromUrl = searchParams.get('case')?.trim() ?? ''

  const [locRows, setLocRows] = useState<LocationRow[]>([])
  const [locError, setLocError] = useState<Error | null>(null)
  const [provinceFilter, setProvinceFilter] = useState<string[]>([])
  const [migrationFilter, setMigrationFilter] = useState<string[]>([])
  const [caseFilter, setCaseFilter] = useState<string[]>([])
  const [focusCase, setFocusCase] = useState<string | null>(null)
  const [attachmentModalCase, setAttachmentModalCase] = useState<string | null>(null)

  const openAttachmentModal = useCallback((islandCase: string) => {
    setFocusCase(islandCase)
    setAttachmentModalCase(islandCase)
  }, [])

  useEffect(() => {
    let cancelled = false
    fetchLocations()
      .then((p) => {
        if (!cancelled) {
          setLocRows(p.locations ?? [])
          setLocError(null)
        }
      })
      .catch((e: unknown) => {
        if (!cancelled) {
          setLocRows([])
          setLocError(e instanceof Error ? e : new Error(String(e)))
        }
      })
    return () => {
      cancelled = true
    }
  }, [])

  useEffect(() => {
    if (!caseFromUrl) return
    setFocusCase(caseFromUrl)
  }, [caseFromUrl])

  const ritualByCase = useMemo(() => {
    const m = new Map<string, RitualRow>()
    for (const r of ritualRows) m.set(r.island_case, r)
    return m
  }, [ritualRows])

  const caseByName = useMemo(() => {
    const m = new Map<string, IslandCaseRow>()
    for (const c of cases) m.set(c[CASE_NAME_KEY], c)
    return m
  }, [cases])

  const locByCase = useMemo(() => {
    const m = new Map<string, LocationRow>()
    for (const r of locRows) m.set(r.island_case, r)
    return m
  }, [locRows])

  const mergedRows: MergedRitualRow[] = useMemo(() => {
    const base = ritualTableRows(cases as IslandCaseRow[], ritualByCase)
    return base.map((r) => {
      const mig = caseByName.get(r.island_case)?.[MIGRATION_TYPE_KEY]
      const migration_type =
        mig != null && String(mig).trim() ? String(mig).trim() : '—'
      const province = locByCase.get(r.island_case)?.province?.trim() || '—'
      return { ...r, migration_type, province }
    })
  }, [cases, ritualByCase, caseByName, locByCase])

  const provinceOptions = useMemo(() => {
    const s = new Set<string>()
    for (const r of locRows) {
      if (r.province?.trim()) s.add(r.province.trim())
    }
    return [...s].sort((a, b) => a.localeCompare(b, 'zh-Hans-CN'))
  }, [locRows])

  const migrationOptions = useMemo(() => {
    const s = new Set<string>()
    for (const r of mergedRows) {
      if (r.migration_type && r.migration_type !== '—') s.add(r.migration_type)
    }
    return [...s].sort((a, b) => a.localeCompare(b, 'zh-Hans-CN'))
  }, [mergedRows])

  const caseOptions = useMemo(
    () =>
      [...mergedRows]
        .map((r) => r.island_case)
        .filter(Boolean)
        .sort((a, b) => a.localeCompare(b, 'zh-Hans-CN')),
    [mergedRows],
  )

  const filteredRows = useMemo(() => {
    let rows = mergedRows
    if (provinceFilter.length) {
      rows = rows.filter((r) => provinceFilter.includes(r.province))
    }
    if (migrationFilter.length) {
      rows = rows.filter((r) => migrationFilter.includes(r.migration_type))
    }
    if (caseFilter.length) {
      rows = rows.filter((r) => caseFilter.includes(r.island_case))
    }
    return rows
  }, [mergedRows, provinceFilter, migrationFilter, caseFilter])

  const categoryBarOption = useMemo(() => {
    const m = new Map<string, number>()
    for (const row of filteredRows) {
      for (const c of row.ceremony_categories) {
        const k = String(c).trim()
        if (!k) continue
        m.set(k, (m.get(k) ?? 0) + 1)
      }
    }
    const pairs = [...m.entries()].sort((a, b) => b[1] - a[1]).slice(0, 16)
    if (!pairs.length) return null
    return {
      title: {
        text: '礼仪大类出现个案数（当前筛选）',
        left: 'center',
        textStyle: { fontSize: 13 },
      },
      tooltip: { trigger: 'axis' as const },
      grid: { left: 12, right: 12, top: 40, bottom: pairs.length > 8 ? 72 : 32, containLabel: true },
      xAxis: {
        type: 'category' as const,
        data: pairs.map(([name]) => name),
        axisLabel: { rotate: pairs.length > 6 ? 26 : 0, fontSize: 10 },
      },
      yAxis: { type: 'value' as const, name: '个案数', minInterval: 1 },
      series: [
        {
          type: 'bar' as const,
          data: pairs.map(([, v]) => v),
          itemStyle: { color: '#722ed1' },
          barMaxWidth: 36,
        },
      ],
    }
  }, [filteredRows])

  const structuredPieOption = useMemo(() => {
    let withRow = 0
    let textOnly = 0
    for (const r of filteredRows) {
      if (r.has_ritual_row) withRow += 1
      else textOnly += 1
    }
    if (withRow + textOnly === 0) return null
    return {
      title: {
        text: '结构化 ritual 表 vs 仅主表原文',
        left: 'center',
        textStyle: { fontSize: 13 },
      },
      tooltip: { trigger: 'item' as const, formatter: '{b}: {c} ({d}%)' },
      legend: { bottom: 0 },
      series: [
        {
          type: 'pie' as const,
          radius: ['34%', '62%'],
          data: [
            { name: '已有 ritual 维度行', value: withRow, itemStyle: { color: '#722ed1' } },
            { name: '尚无结构化行', value: textOnly, itemStyle: { color: '#d9d9d9' } },
          ].filter((d) => d.value > 0),
          label: { fontSize: 10 },
        },
      ],
    }
  }, [filteredRows])

  const refreshAll = useCallback(() => {
    refetchCases()
    void refreshRitual()
  }, [refetchCases, refreshRitual])

  const columns: ColumnsType<MergedRitualRow> = useMemo(
    () => [
      {
        title: '个案',
        dataIndex: 'island_case',
        fixed: 'left',
        width: 140,
        ellipsis: true,
        render: (v: string) => (
          <Typography.Link
            onClick={(e) => {
              e.stopPropagation()
              openAttachmentModal(v)
            }}
            style={{
              whiteSpace: 'normal',
              wordBreak: 'break-word',
              fontWeight: focusCase === v ? 600 : undefined,
            }}
          >
            {v}
          </Typography.Link>
        ),
      },
      {
        title: '移民类型',
        dataIndex: 'migration_type',
        width: 100,
        render: (m: string) =>
          m && m !== '—' ? (
            <Tag color={colorForMigrationType(m)} style={{ margin: 0 }}>
              {m}
            </Tag>
          ) : (
            <Typography.Text type="secondary">—</Typography.Text>
          ),
      },
      {
        title: '省份',
        dataIndex: 'province',
        width: 100,
        ellipsis: true,
      },
      {
        title: '传承 / 保存（摘要）',
        key: 'preservation',
        width: 160,
        ellipsis: true,
        render: (_, row) =>
          row.preservation_level ?
            <Typography.Text style={{ fontSize: 12 }}>{row.preservation_level}</Typography.Text>
          : <Typography.Text type="secondary">—</Typography.Text>,
      },
      {
        title: '中心—周边差异',
        key: 'diff',
        width: 140,
        ellipsis: true,
        render: (_, row) =>
          row.diff_preview ?
            <Typography.Text type="secondary" ellipsis style={{ fontSize: 12 }}>
              {row.diff_preview}
            </Typography.Text>
          : <Typography.Text type="secondary">—</Typography.Text>,
      },
      {
        title: '仪式环节',
        key: 'flow',
        width: 220,
        render: (_, row) => (
          <RitualCeremonyFlowchart stages={row.ceremony_stages} compact flowOnly />
        ),
      },
    ],
    [focusCase, openAttachmentModal],
  )

  useEffect(() => {
    const t = window.setTimeout(() => window.dispatchEvent(new Event('resize')), 120)
    return () => window.clearTimeout(t)
  }, [filteredRows.length, provinceFilter, migrationFilter, caseFilter])

  return (
    <div>
      <Typography.Title level={4} style={{ marginTop: 0 }}>
        人生仪礼
      </Typography.Title>
      {error ?
        <Alert type="error" message={error.message} showIcon />
      : null}
      {locError ?
        <Alert type="warning" message={`地理位置加载失败：${locError.message}`} showIcon />
      : null}

      <Card size="small" style={{ marginBottom: 12 }}>
        <Space wrap align="start">
          <div>
            <Typography.Text type="secondary" style={{ display: 'block', marginBottom: 4 }}>
              省份
            </Typography.Text>
            <Select
              mode="multiple"
              allowClear
              placeholder="全部"
              style={{ minWidth: 200 }}
              options={provinceOptions.map((p) => ({ label: p, value: p }))}
              value={provinceFilter}
              onChange={setProvinceFilter}
            />
          </div>
          <div>
            <Typography.Text type="secondary" style={{ display: 'block', marginBottom: 4 }}>
              移民类型
            </Typography.Text>
            <Select
              mode="multiple"
              allowClear
              placeholder="全部"
              style={{ minWidth: 200 }}
              options={migrationOptions.map((p) => ({ label: p, value: p }))}
              value={migrationFilter}
              onChange={setMigrationFilter}
            />
          </div>
          <div>
            <Typography.Text type="secondary" style={{ display: 'block', marginBottom: 4 }}>
              个案
            </Typography.Text>
            <Select
              mode="multiple"
              allowClear
              placeholder="全部"
              style={{ minWidth: 220 }}
              options={caseOptions.map((p) => ({ label: p, value: p }))}
              value={caseFilter}
              onChange={setCaseFilter}
            />
          </div>
        </Space>
      </Card>

      <Row gutter={[12, 12]} style={{ marginBottom: 12 }}>
        {structuredPieOption ?
          <Col xs={24} lg={10}>
            <Card size="small">
              <ReactECharts option={structuredPieOption} style={{ height: 300 }} />
            </Card>
          </Col>
        : null}
        {categoryBarOption ?
          <Col xs={24} lg={structuredPieOption ? 14 : 24}>
            <Card size="small">
              <ReactECharts option={categoryBarOption} style={{ height: 300 }} />
            </Card>
          </Col>
        : null}
      </Row>

      <Card size="small">
        <Table<MergedRitualRow>
          className="ritual-feature-table"
          rowKey="key"
          loading={loading || ritualLoading}
          dataSource={filteredRows}
          columns={columns}
          pagination={{ pageSize: 12, showSizeChanger: true }}
          scroll={{ x: 980 }}
          rowClassName={(record) =>
            focusCase === record.island_case ? 'ritual-row-active' : ''
          }
          expandable={{
            expandedRowRender: (record) => {
              const rr = ritualByCase.get(record.island_case) ?? null
              return (
                <RitualExpandableRowContent
                  islandCase={record.island_case}
                  initialNarrative={record.narrative}
                  initialStructured={
                    rr ?
                      {
                        preservation_level: rr.preservation_level,
                        central_surrounding_diff: rr.central_surrounding_diff,
                        ceremony_stages: rr.ceremony_stages,
                      }
                    : null
                  }
                  onAfterSave={refreshAll}
                />
              )
            },
          }}
        />
      </Card>

      <Modal
        title={
          attachmentModalCase ?
            <Space direction="vertical" size={0}>
              <span>人生仪礼 · 外链与附件</span>
              <Typography.Text type="secondary" style={{ fontSize: 13, fontWeight: 'normal' }}>
                {attachmentModalCase}
              </Typography.Text>
            </Space>
          : (
            '人生仪礼 · 外链与附件'
          )
        }
        open={attachmentModalCase != null}
        onCancel={() => setAttachmentModalCase(null)}
        footer={null}
        width={640}
        destroyOnHidden
        styles={{ body: { maxHeight: 'min(78vh, 640px)', overflowY: 'auto' } }}
      >
        {attachmentModalCase ?
          <BuildingAttachmentsPanel
            islandCase={attachmentModalCase}
            rows={[]}
            onRefresh={refreshAll}
            resourcesOnly
            cultureSubcategory={RITUAL_RESOURCE_SUB}
          />
        : null}
      </Modal>

      <style>{`
        .ritual-feature-table .ant-table-thead > tr > th,
        .ritual-feature-table .ant-table-tbody > tr > td {
          padding: 6px 8px;
          vertical-align: top;
        }
        .ritual-row-active td {
          background: #f9f0ff !important;
        }
      `}</style>
    </div>
  )
}
