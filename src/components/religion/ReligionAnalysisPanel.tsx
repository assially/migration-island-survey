import { DownloadOutlined, MinusOutlined, PlusOutlined } from '@ant-design/icons'

import {
  Alert,
  Button,
  Card,
  Col,
  Modal,
  Row,
  Segmented,
  Select,
  Space,
  Table,
  Tabs,
  Tag,
  Typography,
} from 'antd'

import type { ColumnsType } from 'antd/es/table'

import ReactECharts from 'echarts-for-react'

import { useCallback, useEffect, useMemo, useState } from 'react'

import { useSearchParams } from 'react-router-dom'

import { fetchLocations } from '../../api/locations'

import { useIslandCases } from '../../hooks/useIslandCases'

import { useReligionRows } from '../../hooks/useReligionRows'

import type { IslandCaseRow } from '../../types/islandCase'

import type { LocationRow } from '../../types/location'

import type { ReligionRow } from '../../types/religion'

import {
  FAITH_TYPE_LABELS,
  UNCLASSIFIED,
  buildFaithCooccurrenceLinks,
  buildReligionCaseAnalyses,
  downloadCsv,
  faithTypeColors,
  filterReligionAnalyses,
  fiveNumberSummary,
  religionAnalysesToCsvRows,
  type ReligionCaseAnalysis,
} from '../../utils/religionFaithAnalysis'

import { religionTableRows } from '../../utils/religionLocalHints'

import { colorForMigrationType } from '../../utils/migrationTypeShadowColors'

import { BuildingAttachmentsPanel } from '../architecture/BuildingAttachmentsPanel'
import { ReligionExpandableRowContent } from './ReligionExpandableRowContent'

const RELIGION_CULTURE_RESOURCE_SUB = '宗教信仰'

type ReligionTableRow = ReturnType<typeof religionTableRows>[number]

type MergedReligionTableRow = ReligionTableRow & { analysis: ReligionCaseAnalysis }

export function ReligionAnalysisPanel() {
  const { data, loading, error, refetch: refetchCases } = useIslandCases()

  const { rows: religionRows, loading: religionLoading, refresh: refreshReligion } = useReligionRows()

  const cases = useMemo(() => data?.cases ?? [], [data])

  const [searchParams] = useSearchParams()

  const caseFromUrl = searchParams.get('case')?.trim() ?? ''

  const [locRows, setLocRows] = useState<LocationRow[]>([])

  const [locError, setLocError] = useState<Error | null>(null)

  const [provinceFilter, setProvinceFilter] = useState<string[]>([])

  const [migrationFilter, setMigrationFilter] = useState<string[]>([])

  const [faithFilter, setFaithFilter] = useState<string[]>([])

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

  const religionByCase = useMemo(() => {
    const m = new Map<string, ReligionRow>()
    for (const r of religionRows) m.set(r.island_case, r)
    return m
  }, [religionRows])

  const tableRows = useMemo(
    () => religionTableRows(cases as IslandCaseRow[], religionByCase),
    [cases, religionByCase],
  )

  const locByCase = useMemo(() => {
    const m = new Map<string, LocationRow>()
    for (const r of locRows) m.set(r.island_case, r)
    return m
  }, [locRows])

  const baseAnalyses = useMemo(
    () => buildReligionCaseAnalyses(cases as IslandCaseRow[], religionByCase, locByCase),
    [cases, religionByCase, locByCase],
  )

  const filteredAnalyses = useMemo(
    () =>
      filterReligionAnalyses(baseAnalyses, {
        faithFilter,
        migrationFilter,
        provinceFilter,
      }),
    [baseAnalyses, faithFilter, migrationFilter, provinceFilter],
  )

  const provinceOptions = useMemo(() => {
    const s = new Set<string>()
    for (const r of locRows) {
      if (r.province?.trim()) s.add(r.province.trim())
    }
    return [...s].sort((a, b) => a.localeCompare(b, 'zh-Hans-CN'))
  }, [locRows])

  const migrationOptions = useMemo(() => {
    const s = new Set<string>()
    for (const a of baseAnalyses) s.add(a.migration_type)
    return [...s].sort((a, b) => a.localeCompare(b, 'zh-Hans-CN'))
  }, [baseAnalyses])

  const faithFilterOptions = useMemo(
    () => [...FAITH_TYPE_LABELS, UNCLASSIFIED],
    [],
  )

  const filteredRows = useMemo(() => {
    if (!faithFilter.length && !migrationFilter.length && !provinceFilter.length) {
      return tableRows
    }
    const allow = new Set(filteredAnalyses.map((a) => a.island_case))
    return tableRows.filter((r) => allow.has(r.island_case))
  }, [tableRows, filteredAnalyses, faithFilter, migrationFilter, provinceFilter])

  const mergedTableRows = useMemo((): MergedReligionTableRow[] => {
    const byCase = new Map(filteredAnalyses.map((a) => [a.island_case, a]))
    const out: MergedReligionTableRow[] = []
    for (const row of filteredRows) {
      const analysis = byCase.get(row.island_case)
      if (analysis) out.push({ ...row, analysis })
    }
    return out
  }, [filteredRows, filteredAnalyses])

  const colors = useMemo(() => faithTypeColors(), [])

  const stackedByMigrationOption = useMemo(() => {
    const migSet = new Set<string>()
    for (const a of filteredAnalyses) migSet.add(a.migration_type)
    const migrations = [...migSet].sort((x, y) => x.localeCompare(y, 'zh-Hans-CN'))
    const faithCols = [...FAITH_TYPE_LABELS, UNCLASSIFIED]
    const series = faithCols.map((ft) => ({
      name: ft,
      type: 'bar' as const,
      stack: 'total',
      emphasis: { focus: 'series' as const },
      itemStyle: { color: colors[ft] ?? '#999' },
      data: migrations.map((m) => {
        let n = 0
        for (const row of filteredAnalyses) {
          if (row.migration_type !== m) continue
          if (ft === UNCLASSIFIED) {
            if (row.faithTypes.length === 0) n += 1
          } else if (row.faithTypes.includes(ft as (typeof FAITH_TYPE_LABELS)[number])) {
            n += 1
          }
        }
        return n
      }),
    }))
    return {
      title: {
        text: '移民类型 × 信仰类型（堆叠计数）',
        left: 'center',
        textStyle: { fontSize: 13 },
      },
      tooltip: { trigger: 'axis' as const, axisPointer: { type: 'shadow' as const } },
      legend: {
        type: 'scroll' as const,
        bottom: 0,
        data: faithCols,
      },
      grid: { left: 12, right: 12, top: 48, bottom: 72, containLabel: true },
      xAxis: {
        type: 'category' as const,
        data: migrations,
        axisLabel: { rotate: migrations.length > 6 ? 28 : 0, fontSize: 10 },
      },
      yAxis: { type: 'value' as const, name: '个案数', minInterval: 1 },
      series,
    }
  }, [filteredAnalyses, colors])

  const heatmapMigrationOption = useMemo(() => {
    const migSet = new Set<string>()
    for (const a of filteredAnalyses) migSet.add(a.migration_type)
    const migrations = [...migSet].sort((x, y) => x.localeCompare(y, 'zh-Hans-CN'))
    const faithCols = [...FAITH_TYPE_LABELS, UNCLASSIFIED]
    const heatData: [number, number, number][] = []
    for (let yi = 0; yi < migrations.length; yi++) {
      for (let xi = 0; xi < faithCols.length; xi++) {
        const m = migrations[yi]
        const ft = faithCols[xi]
        let n = 0
        for (const row of filteredAnalyses) {
          if (row.migration_type !== m) continue
          if (ft === UNCLASSIFIED) {
            if (row.faithTypes.length === 0) n += 1
          } else if (row.faithTypes.includes(ft as (typeof FAITH_TYPE_LABELS)[number])) {
            n += 1
          }
        }
        heatData.push([xi, yi, n])
      }
    }
    const maxV = Math.max(1, ...heatData.map((d) => d[2]))
    return {
      title: {
        text: '移民类型 × 信仰类型（热力图）',
        left: 'center',
        textStyle: { fontSize: 13 },
      },
      tooltip: {
        position: 'top' as const,
        formatter: (p: { data: [number, number, number] }) => {
          const [xi, yi, v] = p.data
          return `${migrations[yi]} · ${faithCols[xi]}<br/>个案数：${v}`
        },
      },
      grid: { left: 100, right: 48, top: 48, bottom: 80 },
      xAxis: {
        type: 'category' as const,
        data: faithCols,
        splitArea: { show: true },
        axisLabel: { rotate: 32, fontSize: 10 },
      },
      yAxis: {
        type: 'category' as const,
        data: migrations,
        splitArea: { show: true },
        axisLabel: { fontSize: 10, width: 96, overflow: 'truncate' },
      },
      visualMap: {
        min: 0,
        max: maxV,
        calculable: true,
        orient: 'horizontal' as const,
        left: 'center',
        bottom: 8,
        inRange: { color: ['#f0f5ff', '#1677ff', '#10239e'] },
      },
      series: [
        {
          name: '计数',
          type: 'heatmap' as const,
          data: heatData,
          label: {
            show: faithCols.length <= 8 && migrations.length <= 10,
            fontSize: 9,
          },
          emphasis: { itemStyle: { shadowBlur: 6, shadowColor: 'rgba(0,0,0,0.2)' } },
        },
      ],
    }
  }, [filteredAnalyses])

  const stackedByProvinceOption = useMemo(() => {
    const provSet = new Set<string>()
    for (const a of filteredAnalyses) provSet.add(a.province)
    const provinces = [...provSet].sort((x, y) => x.localeCompare(y, 'zh-Hans-CN'))
    const faithCols = [...FAITH_TYPE_LABELS, UNCLASSIFIED]
    const series = faithCols.map((ft) => ({
      name: ft,
      type: 'bar' as const,
      stack: 'total',
      emphasis: { focus: 'series' as const },
      itemStyle: { color: colors[ft] ?? '#999' },
      data: provinces.map((pv) => {
        let n = 0
        for (const row of filteredAnalyses) {
          if (row.province !== pv) continue
          if (ft === UNCLASSIFIED) {
            if (row.faithTypes.length === 0) n += 1
          } else if (row.faithTypes.includes(ft as (typeof FAITH_TYPE_LABELS)[number])) {
            n += 1
          }
        }
        return n
      }),
    }))
    return {
      title: {
        text: '地域（省）× 信仰类型（堆叠计数）',
        left: 'center',
        textStyle: { fontSize: 13 },
      },
      tooltip: { trigger: 'axis' as const, axisPointer: { type: 'shadow' as const } },
      legend: { type: 'scroll' as const, bottom: 0, data: faithCols },
      grid: { left: 12, right: 12, top: 48, bottom: 72, containLabel: true },
      xAxis: {
        type: 'category' as const,
        data: provinces,
        axisLabel: { rotate: provinces.length > 5 ? 28 : 0, fontSize: 10 },
      },
      yAxis: { type: 'value' as const, name: '个案数', minInterval: 1 },
      series,
    }
  }, [filteredAnalyses, colors])

  const heatmapProvinceOption = useMemo(() => {
    const provSet = new Set<string>()
    for (const a of filteredAnalyses) provSet.add(a.province)
    const provinces = [...provSet].sort((x, y) => x.localeCompare(y, 'zh-Hans-CN'))
    const faithCols = [...FAITH_TYPE_LABELS, UNCLASSIFIED]
    const heatData: [number, number, number][] = []
    for (let yi = 0; yi < provinces.length; yi++) {
      for (let xi = 0; xi < faithCols.length; xi++) {
        const pv = provinces[yi]
        const ft = faithCols[xi]
        let n = 0
        for (const row of filteredAnalyses) {
          if (row.province !== pv) continue
          if (ft === UNCLASSIFIED) {
            if (row.faithTypes.length === 0) n += 1
          } else if (row.faithTypes.includes(ft as (typeof FAITH_TYPE_LABELS)[number])) {
            n += 1
          }
        }
        heatData.push([xi, yi, n])
      }
    }
    const maxV = Math.max(1, ...heatData.map((d) => d[2]))
    return {
      title: {
        text: '地域（省）× 信仰类型（热力图）',
        left: 'center',
        textStyle: { fontSize: 13 },
      },
      tooltip: {
        position: 'top' as const,
        formatter: (p: { data: [number, number, number] }) => {
          const [xi, yi, v] = p.data
          return `${provinces[yi]} · ${faithCols[xi]}<br/>个案数：${v}`
        },
      },
      grid: { left: 100, right: 48, top: 48, bottom: 80 },
      xAxis: {
        type: 'category' as const,
        data: faithCols,
        splitArea: { show: true },
        axisLabel: { rotate: 32, fontSize: 10 },
      },
      yAxis: {
        type: 'category' as const,
        data: provinces,
        splitArea: { show: true },
        axisLabel: { fontSize: 10, width: 96, overflow: 'truncate' },
      },
      visualMap: {
        min: 0,
        max: maxV,
        calculable: true,
        orient: 'horizontal' as const,
        left: 'center',
        bottom: 8,
        inRange: { color: ['#fff7e6', '#fa8c16', '#ad4e00'] },
      },
      series: [
        {
          name: '计数',
          type: 'heatmap' as const,
          data: heatData,
          label: { show: provinces.length <= 12 && faithCols.length <= 8, fontSize: 9 },
          emphasis: { itemStyle: { shadowBlur: 6, shadowColor: 'rgba(0,0,0,0.2)' } },
        },
      ],
    }
  }, [filteredAnalyses])

  const cooccurrenceGraphOption = useMemo(() => {
    const linksRaw = buildFaithCooccurrenceLinks(filteredAnalyses)
    const typeCount = new Map<string, number>()
    for (const a of filteredAnalyses) {
      for (const t of a.faithTypes) {
        typeCount.set(t, (typeCount.get(t) ?? 0) + 1)
      }
    }
    const activeTypes = FAITH_TYPE_LABELS.filter((t) => (typeCount.get(t) ?? 0) > 0)
    if (activeTypes.length === 0) return null
    const maxEdge = Math.max(1, ...linksRaw.map((l) => l.value))
    const nodes = activeTypes.map((name) => ({
      id: name,
      name,
      symbolSize: 28 + Math.min(32, (typeCount.get(name) ?? 0) * 4),
      itemStyle: { color: colors[name] ?? '#1677ff' },
      value: typeCount.get(name) ?? 0,
    }))
    const links = linksRaw
      .filter((l) => activeTypes.includes(l.source as (typeof FAITH_TYPE_LABELS)[number]))
      .filter((l) => activeTypes.includes(l.target as (typeof FAITH_TYPE_LABELS)[number]))
      .map((l) => ({
        source: l.source,
        target: l.target,
        value: l.value,
        lineStyle: {
          width: 1 + (l.value / maxEdge) * 10,
          curveness: 0.15,
        },
      }))
    return {
      title: {
        text: '信仰类型共现网络（线粗 ≈ 共现个案数）',
        left: 'center',
        textStyle: { fontSize: 13 },
      },
      tooltip: {},
      series: [
        {
          type: 'graph' as const,
          layout: 'force' as const,
          roam: true,
          draggable: true,
          force: {
            repulsion: 420,
            edgeLength: [80, 160],
          },
          label: { show: true, fontSize: 11 },
          data: nodes,
          links,
          lineStyle: { opacity: 0.85 },
        },
      ],
    }
  }, [filteredAnalyses, colors])

  const fusionBarOption = useMemo(() => {
    const sorted = [...filteredAnalyses].sort((a, b) => b.fusionScore - a.fusionScore)
    const names = sorted.map((a) => a.island_case)
    const data = sorted.map((a) => a.fusionScore)
    const h = Math.min(560, 120 + names.length * 22)
    return {
      option: {
        title: {
          text: '融合指数排名（各移民岛）',
          left: 'center',
          textStyle: { fontSize: 13 },
        },
        tooltip: { trigger: 'axis' as const, axisPointer: { type: 'shadow' as const } },
        grid: { left: 12, right: 48, top: 40, bottom: 12, containLabel: true },
        xAxis: { type: 'value' as const, min: 0, max: 4, name: '分' },
        yAxis: {
          type: 'category' as const,
          data: names,
          axisLabel: { fontSize: 10, width: 120, overflow: 'truncate' },
        },
        series: [
          {
            type: 'bar' as const,
            data,
            itemStyle: { color: '#13c2c2' },
            barMaxWidth: 22,
          },
        ],
      },
      height: h,
    }
  }, [filteredAnalyses])

  const fusionBoxOption = useMemo(() => {
    const byMig = new Map<string, number[]>()
    for (const a of filteredAnalyses) {
      const arr = byMig.get(a.migration_type) ?? []
      arr.push(a.fusionScore)
      byMig.set(a.migration_type, arr)
    }
    const categories = [...byMig.keys()].sort((x, y) => x.localeCompare(y, 'zh-Hans-CN'))
    if (categories.length === 0) return null
    const boxData = categories.map((c) => fiveNumberSummary(byMig.get(c) ?? []))
    return {
      title: {
        text: '融合指数 · 按移民类型（箱线图）',
        left: 'center',
        textStyle: { fontSize: 13 },
      },
      tooltip: { trigger: 'item' as const, axisPointer: { type: 'shadow' as const } },
      grid: { left: 12, right: 12, top: 48, bottom: 72, containLabel: true },
      xAxis: {
        type: 'category' as const,
        data: categories,
        boundaryGap: true,
        axisLabel: { rotate: categories.length > 5 ? 24 : 0, fontSize: 10 },
      },
      yAxis: { type: 'value' as const, name: '融合指数', min: 0, max: 4 },
      series: [
        {
          name: '融合指数',
          type: 'boxplot' as const,
          data: boxData,
          itemStyle: {
            color: '#b37feb',
            borderColor: '#722ed1',
          },
        },
      ],
    }
  }, [filteredAnalyses])

  const refreshAll = () => {
    refetchCases()
    void refreshReligion()
  }

  const mergedColumns: ColumnsType<MergedReligionTableRow> = useMemo(
    () => [
      {
        title: '个案',
        dataIndex: 'island_case',
        width: 150,
        fixed: 'left',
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
        width: 100,
        render: (_, row) => (
          <Tag color={colorForMigrationType(row.analysis.migration_type)} style={{ margin: 0 }}>
            {row.analysis.migration_type}
          </Tag>
        ),
      },
      { title: '省份', width: 110, ellipsis: true, render: (_, row) => row.analysis.province },
      {
        title: '信仰类型（自动）',
        key: 'faith',
        width: 220,
        render: (_, row) => (
          <Space size={[4, 4]} wrap>
            {row.analysis.faithTypes.length ? (
              row.analysis.faithTypes.map((f) => (
                <Tag key={f} color="blue" style={{ margin: 0 }}>
                  {f}
                </Tag>
              ))
            ) : (
              <Tag style={{ margin: 0 }}>{UNCLASSIFIED}</Tag>
            )}
          </Space>
        ),
      },
      {
        title: '仪式大类',
        dataIndex: 'ceremony_categories',
        width: 200,
        render: (cats: string[]) =>
          cats.length ? (
            <Space size={[4, 4]} wrap>
              {cats.map((c) => (
                <Tag key={c} style={{ margin: 0 }}>
                  {c}
                </Tag>
              ))}
            </Space>
          ) : (
            <Typography.Text type="secondary">—</Typography.Text>
          ),
      },
      {
        title: '融合指数',
        width: 88,
        sorter: (a, b) => a.analysis.fusionScore - b.analysis.fusionScore,
        render: (_, row) => row.analysis.fusionScore,
      },
      {
        title: '分项',
        key: 'parts',
        width: 200,
        render: (_, row) => (
          <Space size={[4, 4]} wrap>
            {row.analysis.fusionParts.multiCoexist ? <Tag color="purple">多教并存</Tag> : null}
            {row.analysis.fusionParts.folk ? <Tag color="magenta">民间神祇</Tag> : null}
            {row.analysis.fusionParts.nature ? <Tag color="green">自然崇拜</Tag> : null}
            {row.analysis.fusionParts.ethnicFusion ? <Tag color="cyan">少数民族融合</Tag> : null}
            {!row.analysis.fusionParts.multiCoexist &&
            !row.analysis.fusionParts.folk &&
            !row.analysis.fusionParts.nature &&
            !row.analysis.fusionParts.ethnicFusion ? (
              <Typography.Text type="secondary">—</Typography.Text>
            ) : null}
          </Space>
        ),
      },
    ],
    [focusCase, openAttachmentModal],
  )

  const exportCsv = () => {
    const rows = religionAnalysesToCsvRows(filteredAnalyses)
    downloadCsv(`宗教信仰分析_${new Date().toISOString().slice(0, 10)}.csv`, rows)
  }

  const filterBar = (
    <Space wrap align="start" size={[12, 8]} style={{ marginBottom: 12 }}>
      <Select
        mode="multiple"
        allowClear
        placeholder="信仰类型"
        style={{ minWidth: 200, maxWidth: 360 }}
        value={faithFilter}
        onChange={(v) => setFaithFilter(v)}
        options={faithFilterOptions.map((f) => ({ label: f, value: f }))}
      />
      <Select
        mode="multiple"
        allowClear
        placeholder="移民类型"
        style={{ minWidth: 200, maxWidth: 360 }}
        value={migrationFilter}
        onChange={(v) => setMigrationFilter(v)}
        options={migrationOptions.map((m) => ({ label: m, value: m }))}
      />
      <Select
        mode="multiple"
        allowClear
        placeholder="地域（省）"
        style={{ minWidth: 200, maxWidth: 360 }}
        value={provinceFilter}
        onChange={(v) => setProvinceFilter(v)}
        options={provinceOptions.map((p) => ({ label: p, value: p }))}
      />
      <Button type="primary" icon={<DownloadOutlined />} onClick={exportCsv}>
        导出 CSV
      </Button>
      <Typography.Text type="secondary" style={{ fontSize: 12 }}>
        CSV 可用 Excel 直接打开（UTF-8）
      </Typography.Text>
    </Space>
  )

  return (
    <div>
      {error ? <Alert type="error" message={error.message} showIcon style={{ marginBottom: 12 }} /> : null}
      {locError ? (
        <Alert type="warning" message={`地理筛选不可用：${locError.message}`} showIcon style={{ marginBottom: 12 }} />
      ) : null}

      <Card loading={loading || religionLoading} size="small" title="宗教信仰 · 分析与归纳">
        <Typography.Paragraph type="secondary" style={{ marginBottom: 8 }}>
          以下为基于正文与结构化字段的<strong>关键词自动归类</strong>
          （仅供探索性分析，非学术认定）。
        </Typography.Paragraph>

        {filterBar}

        <Tabs
          size="small"
          tabBarStyle={{ marginBottom: 12 }}
          items={[
            {
              key: 'data',
              label: '数据与归纳',
              children: (
                <Table<MergedReligionTableRow>
                  className="religion-feature-table"
                  size="small"
                  rowKey="key"
                  scroll={{ x: 1200 }}
                  columns={mergedColumns}
                  dataSource={mergedTableRows}
                  pagination={mergedTableRows.length > 10 ? { pageSize: 10, showSizeChanger: false } : false}
                  onRow={(record) => ({
                    onClick: () => setFocusCase(record.island_case),
                  })}
                  rowClassName={(record) => (focusCase === record.island_case ? 'religion-row-active' : '')}
                  expandable={{
                    columnWidth: 40,
                    expandIcon: ({ expanded, onExpand, record }) => (
                      <button
                        type="button"
                        onClick={(e) => onExpand(record, e)}
                        style={{
                          border: 'none',
                          background: 'transparent',
                          cursor: 'pointer',
                          padding: 4,
                          display: 'inline-flex',
                          alignItems: 'center',
                          color: 'inherit',
                        }}
                        aria-label={expanded ? '收起' : '展开'}
                      >
                        {expanded ? <MinusOutlined /> : <PlusOutlined />}
                      </button>
                    ),
                    expandedRowRender: (record) => {
                      const rr = religionByCase.get(record.island_case)
                      return (
                        <ReligionExpandableRowContent
                          key={record.island_case}
                          islandCase={record.island_case}
                          initialNarrative={record.narrative}
                          initialStructured={
                            rr ? { ceremony_stages: rr.ceremony_stages ?? [] } : null
                          }
                          onAfterSave={refreshAll}
                        />
                      )
                    },
                  }}
                />
              ),
            },
            {
              key: 'cross',
              label: '交叉分析',
              children: (
                <CrossCharts
                  stackedMigration={stackedByMigrationOption}
                  heatmapMigration={heatmapMigrationOption}
                  stackedProvince={stackedByProvinceOption}
                  heatmapProvince={heatmapProvinceOption}
                  empty={filteredAnalyses.length === 0}
                />
              ),
            },
            {
              key: 'network',
              label: '共现网络',
              children:
                filteredAnalyses.length === 0 ? (
                  <Alert type="info" showIcon message="当前筛选下无个案。" />
                ) : cooccurrenceGraphOption ? (
                  <ReactECharts option={cooccurrenceGraphOption} style={{ height: 420 }} notMerge lazyUpdate />
                ) : (
                  <Alert type="info" showIcon message="当前数据中未检出多标签共现，或仅有个案为单一未归类。" />
                ),
            },
            {
              key: 'fusion',
              label: '融合指数',
              children:
                filteredAnalyses.length === 0 ? (
                  <Alert type="info" showIcon message="当前筛选下无个案。" />
                ) : (
                  <Space direction="vertical" size={16} style={{ width: '100%' }}>
                    {fusionBarOption ? (
                      <ReactECharts
                        option={fusionBarOption.option}
                        style={{ height: fusionBarOption.height }}
                        notMerge
                        lazyUpdate
                      />
                    ) : null}
                    {fusionBoxOption ? (
                      <ReactECharts option={fusionBoxOption} style={{ height: 320 }} notMerge lazyUpdate />
                    ) : null}
                  </Space>
                ),
            },
          ]}
        />

        <style>{`
          .religion-feature-table .religion-row-active td {
            background: #e6f4ff !important;
          }
        `}</style>
      </Card>

      <Modal
        title={
          attachmentModalCase ? (
            <Space direction="vertical" size={0}>
              <span>宗教信仰 · 外链与附件</span>
              <Typography.Text type="secondary" style={{ fontSize: 13, fontWeight: 'normal' }}>
                {attachmentModalCase}
              </Typography.Text>
            </Space>
          ) : (
            '宗教信仰 · 外链与附件'
          )
        }
        open={attachmentModalCase != null}
        onCancel={() => setAttachmentModalCase(null)}
        footer={null}
        width={560}
        destroyOnHidden
        styles={{ body: { maxHeight: 'min(72vh, 560px)', overflowY: 'auto' } }}
      >
        {attachmentModalCase ? (
          <BuildingAttachmentsPanel
            islandCase={attachmentModalCase}
            rows={[]}
            onRefresh={() => {}}
            resourcesOnly
            cultureSubcategory={RELIGION_CULTURE_RESOURCE_SUB}
          />
        ) : null}
      </Modal>
    </div>
  )
}

function CrossCharts({
  stackedMigration,
  heatmapMigration,
  stackedProvince,
  heatmapProvince,
  empty,
}: {
  stackedMigration: Record<string, unknown>
  heatmapMigration: Record<string, unknown>
  stackedProvince: Record<string, unknown>
  heatmapProvince: Record<string, unknown>
  empty: boolean
}) {
  const [seg, setSeg] = useState<'migration' | 'province'>('migration')
  if (empty) {
    return <Alert type="info" showIcon message="当前筛选下无个案。" />
  }
  return (
    <Space direction="vertical" size={16} style={{ width: '100%' }}>
      <Segmented
        value={seg}
        onChange={(v) => setSeg(v as 'migration' | 'province')}
        options={[
          { label: '移民类型 × 信仰', value: 'migration' },
          { label: '地域（省）× 信仰', value: 'province' },
        ]}
      />
      {seg === 'migration' ? (
        <Row gutter={[16, 16]}>
          <Col xs={24} lg={12}>
            <ReactECharts option={stackedMigration} style={{ height: 340 }} notMerge lazyUpdate />
          </Col>
          <Col xs={24} lg={12}>
            <ReactECharts option={heatmapMigration} style={{ height: 380 }} notMerge lazyUpdate />
          </Col>
        </Row>
      ) : (
        <Row gutter={[16, 16]}>
          <Col xs={24} lg={12}>
            <ReactECharts option={stackedProvince} style={{ height: 340 }} notMerge lazyUpdate />
          </Col>
          <Col xs={24} lg={12}>
            <ReactECharts option={heatmapProvince} style={{ height: 380 }} notMerge lazyUpdate />
          </Col>
        </Row>
      )}
    </Space>
  )
}
