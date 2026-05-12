import { DownloadOutlined, MinusOutlined, PlusOutlined } from '@ant-design/icons'
import {
  Alert,
  Button,
  Card,
  Col,
  Collapse,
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
import { useArtRows } from '../../hooks/useArtRows'
import { useIslandCases } from '../../hooks/useIslandCases'
import type { IslandCaseRow } from '../../types/islandCase'
import type { ArtRow } from '../../types/art'
import type { LocationRow } from '../../types/location'
import {
  ART_TYPE_LABELS,
  ART_UNCLASSIFIED,
  artTypeColors,
  buildArtCaseAnalyses,
  buildArtCooccurrenceLinks,
  exportArtCsv,
  exportArtExcel,
  filterArtAnalyses,
  type ArtCaseAnalysis,
} from '../../utils/artCultureAnalysis'
import { artTableRows } from '../../utils/artTableRows'
import { colorForMigrationType } from '../../utils/migrationTypeShadowColors'
import { fiveNumberSummary } from '../../utils/religionFaithAnalysis'
import { BuildingAttachmentsPanel } from '../architecture/BuildingAttachmentsPanel'
import { ArtExpandableRowContent } from './ArtExpandableRowContent'

const ART_CULTURE_RESOURCE_SUB = '艺术文化'

type ArtTableRow = ReturnType<typeof artTableRows>[number]

type MergedArtTableRow = ArtTableRow & { analysis: ArtCaseAnalysis }

function aggregateIchCounts(rows: ArtRow[]) {
  const m = new Map<string, number>()
  for (const r of rows) {
    for (const it of r.ich_items ?? []) {
      const n = it.name?.trim()
      if (!n) continue
      m.set(n, (m.get(n) ?? 0) + 1)
    }
  }
  return [...m.entries()].sort((a, b) => b[1] - a[1])
}

function buildFormOriginMatrix(
  artRows: ArtRow[],
  locByCase: Map<string, LocationRow>,
  topForms: number,
  topOrigins: number,
) {
  const pairCount = new Map<string, number>()
  for (const r of artRows) {
    const tags = (r.migration_origin_tags ?? []).map((x) => x.trim()).filter(Boolean)
    const prov = locByCase.get(r.island_case)?.province?.trim()
    const origins = tags.length ? tags : prov ? [prov] : ['未标注来源地']
    const forms = (r.art_forms ?? []).map((x) => x.name?.trim()).filter(Boolean) as string[]
    if (!forms.length) continue
    for (const f of forms) {
      for (const o of origins) {
        const k = `${f}\t${o}`
        pairCount.set(k, (pairCount.get(k) ?? 0) + 1)
      }
    }
  }
  const formTotals = new Map<string, number>()
  const originTotals = new Map<string, number>()
  for (const [k, c] of pairCount) {
    const [f, o] = k.split('\t')
    formTotals.set(f, (formTotals.get(f) ?? 0) + c)
    originTotals.set(o, (originTotals.get(o) ?? 0) + c)
  }
  const forms = [...formTotals.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, topForms)
    .map(([name]) => name)
  const origins = [...originTotals.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, topOrigins)
    .map(([name]) => name)
  const data: [number, number, number][] = []
  let maxV = 1
  for (let i = 0; i < forms.length; i++) {
    for (let j = 0; j < origins.length; j++) {
      const v = pairCount.get(`${forms[i]}\t${origins[j]}`) ?? 0
      if (v > maxV) maxV = v
      data.push([j, i, v])
    }
  }
  return { forms, origins, data, maxV }
}

export function ArtAnalysisPanel() {
  const { data, loading, error, refetch: refetchCases } = useIslandCases()
  const { rows: artRows, loading: artLoading, refresh: refreshArt } = useArtRows()
  const cases = useMemo(() => data?.cases ?? [], [data])
  const [searchParams] = useSearchParams()
  const caseFromUrl = searchParams.get('case')?.trim() ?? ''

  const [locRows, setLocRows] = useState<LocationRow[]>([])
  const [locError, setLocError] = useState<Error | null>(null)
  const [provinceFilter, setProvinceFilter] = useState<string[]>([])
  const [migrationFilter, setMigrationFilter] = useState<string[]>([])
  const [artTypeFilter, setArtTypeFilter] = useState<string[]>([])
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

  const artByCase = useMemo(() => {
    const m = new Map<string, ArtRow>()
    for (const r of artRows) m.set(r.island_case, r)
    return m
  }, [artRows])

  const tableRows = useMemo(
    () => artTableRows(cases as IslandCaseRow[], artByCase),
    [cases, artByCase],
  )

  const locByCase = useMemo(() => {
    const m = new Map<string, LocationRow>()
    for (const r of locRows) m.set(r.island_case, r)
    return m
  }, [locRows])

  const baseAnalyses = useMemo(
    () => buildArtCaseAnalyses(cases as IslandCaseRow[], artByCase, locByCase),
    [cases, artByCase, locByCase],
  )

  const filteredAnalyses = useMemo(
    () =>
      filterArtAnalyses(baseAnalyses, {
        artFilter: artTypeFilter,
        migrationFilter,
        provinceFilter,
      }),
    [baseAnalyses, artTypeFilter, migrationFilter, provinceFilter],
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

  const artFilterOptions = useMemo(() => [...ART_TYPE_LABELS, ART_UNCLASSIFIED], [])

  const filteredRows = useMemo(() => {
    if (!artTypeFilter.length && !migrationFilter.length && !provinceFilter.length) {
      return tableRows
    }
    const allow = new Set(filteredAnalyses.map((a) => a.island_case))
    return tableRows.filter((r) => allow.has(r.island_case))
  }, [tableRows, filteredAnalyses, artTypeFilter, migrationFilter, provinceFilter])

  const mergedTableRows = useMemo((): MergedArtTableRow[] => {
    const byCase = new Map(filteredAnalyses.map((a) => [a.island_case, a]))
    const out: MergedArtTableRow[] = []
    for (const row of filteredRows) {
      const analysis = byCase.get(row.island_case)
      if (analysis) out.push({ ...row, analysis })
    }
    return out
  }, [filteredRows, filteredAnalyses])

  const colors = useMemo(() => artTypeColors(), [])

  const freqBarPie = useMemo(() => {
    const cols = [...ART_TYPE_LABELS]
    const counts = cols.map((t) => {
      let n = 0
      for (const row of filteredAnalyses) {
        if (row.artTypes.includes(t)) n += 1
      }
      return n
    })
    const totalHits = counts.reduce((a, b) => a + b, 0)
    const unclassifiedCount = filteredAnalyses.filter((a) => a.artTypes.length === 0).length
    const barOption =
      totalHits > 0
        ? {
            title: { text: '六类艺术 · 出现个案数', left: 'center', textStyle: { fontSize: 13 } },
            tooltip: { trigger: 'axis' as const, axisPointer: { type: 'shadow' as const } },
            grid: { left: 48, right: 24, top: 40, bottom: 72, containLabel: true },
            xAxis: {
              type: 'category' as const,
              data: cols,
              axisLabel: { rotate: 22, fontSize: 10 },
            },
            yAxis: { type: 'value' as const, name: '个案数', minInterval: 1 },
            series: [
              {
                type: 'bar' as const,
                data: counts.map((c, i) => ({
                  value: c,
                  itemStyle: { color: colors[cols[i]] ?? '#1677ff' },
                })),
                barMaxWidth: 36,
              },
            ],
          }
        : null

    const pieOption =
      totalHits > 0
        ? {
            title: { text: '六类占比（按分类命中计）', left: 'center', textStyle: { fontSize: 13 } },
            tooltip: { trigger: 'item' as const, formatter: '{b}: {c} ({d}%)' },
            legend: { bottom: 0, type: 'scroll' as const },
            series: [
              {
                type: 'pie' as const,
                radius: ['32%', '62%'],
                data: cols.map((name, i) => ({
                  name,
                  value: counts[i],
                  itemStyle: { color: colors[name] ?? '#999' },
                })),
                label: { fontSize: 10 },
              },
            ],
          }
        : null

    return { barOption, pieOption, totalHits, unclassifiedCount }
  }, [filteredAnalyses, colors])

  const stackedByMigrationOption = useMemo(() => {
    const migSet = new Set<string>()
    for (const a of filteredAnalyses) migSet.add(a.migration_type)
    const migrations = [...migSet].sort((x, y) => x.localeCompare(y, 'zh-Hans-CN'))
    const typeCols = [...ART_TYPE_LABELS, ART_UNCLASSIFIED]
    const series = typeCols.map((ft) => ({
      name: ft,
      type: 'bar' as const,
      stack: 'total',
      emphasis: { focus: 'series' as const },
      itemStyle: { color: colors[ft] ?? '#999' },
      data: migrations.map((m) => {
        let n = 0
        for (const row of filteredAnalyses) {
          if (row.migration_type !== m) continue
          if (ft === ART_UNCLASSIFIED) {
            if (row.artTypes.length === 0) n += 1
          } else if (row.artTypes.includes(ft as (typeof ART_TYPE_LABELS)[number])) {
            n += 1
          }
        }
        return n
      }),
    }))
    return {
      title: {
        text: '移民类型 × 艺术类型（堆叠计数）',
        left: 'center',
        textStyle: { fontSize: 13 },
      },
      tooltip: { trigger: 'axis' as const, axisPointer: { type: 'shadow' as const } },
      legend: { type: 'scroll' as const, bottom: 0, data: typeCols },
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
    const typeCols = [...ART_TYPE_LABELS, ART_UNCLASSIFIED]
    const heatData: [number, number, number][] = []
    for (let yi = 0; yi < migrations.length; yi++) {
      for (let xi = 0; xi < typeCols.length; xi++) {
        const m = migrations[yi]
        const ft = typeCols[xi]
        let n = 0
        for (const row of filteredAnalyses) {
          if (row.migration_type !== m) continue
          if (ft === ART_UNCLASSIFIED) {
            if (row.artTypes.length === 0) n += 1
          } else if (row.artTypes.includes(ft as (typeof ART_TYPE_LABELS)[number])) {
            n += 1
          }
        }
        heatData.push([xi, yi, n])
      }
    }
    const maxV = Math.max(1, ...heatData.map((d) => d[2]))
    return {
      title: {
        text: '移民类型 × 艺术类型（热力图）',
        left: 'center',
        textStyle: { fontSize: 13 },
      },
      tooltip: {
        position: 'top' as const,
        formatter: (p: { data: [number, number, number] }) => {
          const [xi, yi, v] = p.data
          return `${migrations[yi]} · ${typeCols[xi]}<br/>个案数：${v}`
        },
      },
      grid: { left: 100, right: 48, top: 48, bottom: 80 },
      xAxis: {
        type: 'category' as const,
        data: typeCols,
        splitArea: { show: true },
        axisLabel: { rotate: 28, fontSize: 9 },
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
          label: { show: typeCols.length <= 8 && migrations.length <= 10, fontSize: 9 },
          emphasis: { itemStyle: { shadowBlur: 6, shadowColor: 'rgba(0,0,0,0.2)' } },
        },
      ],
    }
  }, [filteredAnalyses])

  const stackedByProvinceOption = useMemo(() => {
    const provSet = new Set<string>()
    for (const a of filteredAnalyses) provSet.add(a.province)
    const provinces = [...provSet].sort((x, y) => x.localeCompare(y, 'zh-Hans-CN'))
    const typeCols = [...ART_TYPE_LABELS, ART_UNCLASSIFIED]
    const series = typeCols.map((ft) => ({
      name: ft,
      type: 'bar' as const,
      stack: 'total',
      emphasis: { focus: 'series' as const },
      itemStyle: { color: colors[ft] ?? '#999' },
      data: provinces.map((pv) => {
        let n = 0
        for (const row of filteredAnalyses) {
          if (row.province !== pv) continue
          if (ft === ART_UNCLASSIFIED) {
            if (row.artTypes.length === 0) n += 1
          } else if (row.artTypes.includes(ft as (typeof ART_TYPE_LABELS)[number])) {
            n += 1
          }
        }
        return n
      }),
    }))
    return {
      title: {
        text: '地域（省）× 艺术类型（堆叠计数）',
        left: 'center',
        textStyle: { fontSize: 13 },
      },
      tooltip: { trigger: 'axis' as const, axisPointer: { type: 'shadow' as const } },
      legend: { type: 'scroll' as const, bottom: 0, data: typeCols },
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
    const typeCols = [...ART_TYPE_LABELS, ART_UNCLASSIFIED]
    const heatData: [number, number, number][] = []
    for (let yi = 0; yi < provinces.length; yi++) {
      for (let xi = 0; xi < typeCols.length; xi++) {
        const pv = provinces[yi]
        const ft = typeCols[xi]
        let n = 0
        for (const row of filteredAnalyses) {
          if (row.province !== pv) continue
          if (ft === ART_UNCLASSIFIED) {
            if (row.artTypes.length === 0) n += 1
          } else if (row.artTypes.includes(ft as (typeof ART_TYPE_LABELS)[number])) {
            n += 1
          }
        }
        heatData.push([xi, yi, n])
      }
    }
    const maxV = Math.max(1, ...heatData.map((d) => d[2]))
    return {
      title: {
        text: '地域（省）× 艺术类型（热力图）',
        left: 'center',
        textStyle: { fontSize: 13 },
      },
      tooltip: {
        position: 'top' as const,
        formatter: (p: { data: [number, number, number] }) => {
          const [xi, yi, v] = p.data
          return `${provinces[yi]} · ${typeCols[xi]}<br/>个案数：${v}`
        },
      },
      grid: { left: 100, right: 48, top: 48, bottom: 80 },
      xAxis: {
        type: 'category' as const,
        data: typeCols,
        splitArea: { show: true },
        axisLabel: { rotate: 28, fontSize: 9 },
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
          label: { show: provinces.length <= 12 && typeCols.length <= 8, fontSize: 9 },
          emphasis: { itemStyle: { shadowBlur: 6, shadowColor: 'rgba(0,0,0,0.2)' } },
        },
      ],
    }
  }, [filteredAnalyses])

  const cooccurrenceGraphOption = useMemo(() => {
    const linksRaw = buildArtCooccurrenceLinks(filteredAnalyses)
    const typeCount = new Map<string, number>()
    for (const a of filteredAnalyses) {
      for (const t of a.artTypes) {
        typeCount.set(t, (typeCount.get(t) ?? 0) + 1)
      }
    }
    const activeTypes = ART_TYPE_LABELS.filter((t) => (typeCount.get(t) ?? 0) > 0)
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
      .filter((l) => activeTypes.includes(l.source as (typeof ART_TYPE_LABELS)[number]))
      .filter((l) => activeTypes.includes(l.target as (typeof ART_TYPE_LABELS)[number]))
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
        text: '艺术类型共现网络（同一移民岛多类并存；线粗 ≈ 共现次数）',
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

  const richnessBarOption = useMemo(() => {
    const sorted = [...filteredAnalyses].sort((a, b) => b.richnessScore - a.richnessScore)
    const names = sorted.map((a) => a.island_case)
    const data = sorted.map((a) => a.richnessScore)
    const h = Math.min(560, 120 + names.length * 22)
    return {
      option: {
        title: {
          text: '艺术丰富度排名（每类计 1 分，0–6 分）',
          left: 'center',
          textStyle: { fontSize: 13 },
        },
        tooltip: { trigger: 'axis' as const, axisPointer: { type: 'shadow' as const } },
        grid: { left: 12, right: 48, top: 40, bottom: 12, containLabel: true },
        xAxis: { type: 'value' as const, min: 0, max: 6, name: '分' },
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

  const richnessBoxOption = useMemo(() => {
    const byMig = new Map<string, number[]>()
    for (const a of filteredAnalyses) {
      const arr = byMig.get(a.migration_type) ?? []
      arr.push(a.richnessScore)
      byMig.set(a.migration_type, arr)
    }
    const categories = [...byMig.keys()].sort((x, y) => x.localeCompare(y, 'zh-Hans-CN'))
    if (categories.length === 0) return null
    const boxData = categories.map((c) => fiveNumberSummary(byMig.get(c) ?? []))
    return {
      title: {
        text: '艺术丰富度 · 按移民类型（箱线图）',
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
      yAxis: { type: 'value' as const, name: '丰富度', min: 0, max: 6 },
      series: [
        {
          name: '丰富度',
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

  const ichBarOption = useMemo(() => {
    const counts = aggregateIchCounts(artRows)
    if (!counts.length) return null
    const top = counts.slice(0, 18)
    return {
      title: { text: '非遗条目出现频次（按个案归纳累计）', left: 'center' },
      tooltip: { trigger: 'axis' },
      grid: { left: 80, right: 24, bottom: 48, top: 48 },
      xAxis: {
        type: 'category',
        data: top.map(([n]) => n),
        axisLabel: { rotate: 35, interval: 0, fontSize: 11 },
      },
      yAxis: { type: 'value', minInterval: 1 },
      series: [{ type: 'bar', data: top.map(([, c]) => c), name: '提及个案数' }],
    }
  }, [artRows])

  const legacyHeatmapOption = useMemo(() => {
    const { forms, origins, data, maxV } = buildFormOriginMatrix(artRows, locByCase, 12, 10)
    if (!forms.length || !origins.length) return null
    return {
      title: {
        text: '艺术形式 × 来源地（标签优先，缺省用所在省份）',
        left: 'center',
      },
      tooltip: {
        position: 'top',
        formatter: (p: { data?: [number, number, number] }) => {
          const d = p.data
          if (!d) return ''
          const [xj, yi, val] = d
          return `${forms[yi]} / ${origins[xj]}：${val}`
        },
      },
      grid: { left: 120, right: 48, bottom: 80, top: 56 },
      xAxis: {
        type: 'category',
        data: origins,
        splitArea: { show: true },
        axisLabel: { rotate: 28, interval: 0, fontSize: 11 },
      },
      yAxis: {
        type: 'category',
        data: forms,
        splitArea: { show: true },
      },
      visualMap: {
        min: 0,
        max: maxV,
        calculable: true,
        orient: 'horizontal',
        left: 'center',
        bottom: 4,
        inRange: { color: ['#f0f9ff', '#1677ff', '#052e16'] },
      },
      series: [
        {
          type: 'heatmap',
          data,
          label: { show: false },
          emphasis: { itemStyle: { shadowBlur: 6, shadowColor: 'rgba(0,0,0,0.25)' } },
        },
      ],
    }
  }, [artRows, locByCase])

  const refreshAll = () => {
    refetchCases()
    void refreshArt()
  }

  const mergedColumns: ColumnsType<MergedArtTableRow> = useMemo(
    () => [
      {
        title: '个案',
        dataIndex: 'island_case',
        width: 140,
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
        width: 88,
        render: (_, row) => (
          <Tag color={colorForMigrationType(row.analysis.migration_type)} style={{ margin: 0 }}>
            {row.analysis.migration_type}
          </Tag>
        ),
      },
      { title: '省份', width: 76, ellipsis: true, render: (_, row) => row.analysis.province },
      {
        title: '非遗',
        dataIndex: 'ich_preview',
        width: 132,
        render: (v: string | null) => {
          const parts = v
            ? v
                .split('、')
                .map((s) => s.trim())
                .filter(Boolean)
            : []
          if (!parts.length) {
            return <Typography.Text type="secondary">—</Typography.Text>
          }
          return (
            <Space size={[2, 4]} wrap>
              {parts.map((t, i) => (
                <Tag key={`${t}-${i}`} color="gold" style={{ margin: 0 }}>
                  {t}
                </Tag>
              ))}
            </Space>
          )
        },
      },
      {
        title: '艺术类型',
        key: 'art',
        width: 196,
        render: (_, row) => (
          <Space size={[2, 4]} wrap>
            {row.analysis.artTypes.length ? (
              row.analysis.artTypes.map((f) => (
                <Tag key={f} color="blue" style={{ margin: 0 }}>
                  {f}
                </Tag>
              ))
            ) : (
              <Tag style={{ margin: 0 }}>{ART_UNCLASSIFIED}</Tag>
            )}
          </Space>
        ),
      },
      {
        title: '艺术形式',
        dataIndex: 'form_preview',
        width: 144,
        render: (v: string | null) => {
          const parts = v
            ? v
                .split('、')
                .map((s) => s.trim())
                .filter(Boolean)
            : []
          if (!parts.length) {
            return <Typography.Text type="secondary">—</Typography.Text>
          }
          return (
            <Space size={[2, 4]} wrap>
              {parts.map((t, i) => (
                <Tag key={`${t}-${i}`} color="cyan" style={{ margin: 0 }}>
                  {t}
                </Tag>
              ))}
            </Space>
          )
        },
      },
      {
        title: '丰富度',
        width: 56,
        sorter: (a, b) => a.analysis.richnessScore - b.analysis.richnessScore,
        render: (_, row) => row.analysis.richnessScore,
      },
    ],
    [focusCase, openAttachmentModal],
  )

  const filterBar = (
    <Space wrap align="start" size={[12, 8]} style={{ marginBottom: 12 }}>
      <Select
        mode="multiple"
        allowClear
        placeholder="艺术类型"
        style={{ minWidth: 200, maxWidth: 360 }}
        value={artTypeFilter}
        onChange={(v) => setArtTypeFilter(v)}
        options={artFilterOptions.map((f) => ({ label: f, value: f }))}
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
      <Button type="primary" icon={<DownloadOutlined />} onClick={() => exportArtCsv(filteredAnalyses)}>
        导出 CSV
      </Button>
      <Button
        icon={<DownloadOutlined />}
        onClick={() => {
          void exportArtExcel(filteredAnalyses)
        }}
      >
        导出 Excel
      </Button>
      <Typography.Text type="secondary" style={{ fontSize: 12 }}>
        导出字段含自动分类、丰富度与六类命中标记
      </Typography.Text>
    </Space>
  )

  return (
    <div>
      {error ? <Alert type="error" message={error.message} showIcon style={{ marginBottom: 12 }} /> : null}
      {locError ? (
        <Alert
          type="warning"
          message={`地理筛选不可用：${locError.message}`}
          showIcon
          style={{ marginBottom: 12 }}
        />
      ) : null}

      <Card loading={loading || artLoading} size="small" title="艺术文化 · 分析与归纳">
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
              label: '数据归纳',
              children: (
                <Space direction="vertical" size={16} style={{ width: '100%' }}>
                  <Typography.Paragraph type="secondary" style={{ marginBottom: 0 }}>
                    以表格为主：按上方筛选浏览个案；点击行高亮，左侧 <PlusOutlined /> 展开可编辑 art 表结构化字段。页尾可展开查看基于<strong>全库</strong>
                    art 表汇总的辅助图表（非遗频次、艺术形式×来源地）。
                  </Typography.Paragraph>
                  <Card size="small" title="个案归纳表">
                    <Table<MergedArtTableRow>
                      className="art-feature-table"
                      size="small"
                      rowKey="key"
                      scroll={{ x: 900 }}
                      columns={mergedColumns}
                      dataSource={mergedTableRows}
                      pagination={{ pageSize: 8, showSizeChanger: false }}
                      onRow={(record) => ({
                        onClick: () => setFocusCase(record.island_case),
                      })}
                      rowClassName={(record) => (focusCase === record.island_case ? 'art-row-active' : '')}
                      expandable={{
                        columnWidth: 36,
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
                          const ar = artByCase.get(record.island_case)
                          return (
                            <ArtExpandableRowContent
                              key={record.island_case}
                              islandCase={record.island_case}
                              initialNarrative={record.narrative}
                              initialStructured={
                                ar
                                  ? {
                                      ich_items: ar.ich_items ?? [],
                                      art_forms: ar.art_forms ?? [],
                                      migration_origin_tags: ar.migration_origin_tags ?? [],
                                      case_highlights: ar.case_highlights ?? null,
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
                  <Collapse
                    size="small"
                    defaultActiveKey={[]}
                    items={[
                      {
                        key: 'pool-viz',
                        label: '全库归纳可视化（辅助）',
                        children: (
                          <Row gutter={[16, 16]}>
                            <Col xs={24} lg={12}>
                              <Card size="small" loading={artLoading}>
                                {ichBarOption ? (
                                  <ReactECharts option={ichBarOption} style={{ height: 300 }} notMerge lazyUpdate />
                                ) : (
                                  <Typography.Paragraph type="secondary" style={{ margin: 0 }}>
                                    暂无非遗归纳数据。
                                  </Typography.Paragraph>
                                )}
                              </Card>
                            </Col>
                            <Col xs={24} lg={12}>
                              <Card size="small" loading={artLoading}>
                                {legacyHeatmapOption ? (
                                  <ReactECharts
                                    option={legacyHeatmapOption}
                                    style={{ height: 300 }}
                                    notMerge
                                    lazyUpdate
                                  />
                                ) : (
                                  <Typography.Paragraph type="secondary" style={{ margin: 0 }}>
                                    暂无足够数据绘制「艺术形式 × 来源地」矩阵（需归纳艺术形式；来源地取自标签或地理模块省份）。
                                  </Typography.Paragraph>
                                )}
                              </Card>
                            </Col>
                          </Row>
                        ),
                      },
                    ]}
                  />
                </Space>
              ),
            },
            {
              key: 'freq',
              label: '频次统计',
              children:
                filteredAnalyses.length === 0 ? (
                  <Alert type="info" showIcon message="当前筛选下无个案。" />
                ) : freqBarPie.totalHits === 0 ? (
                  <Space direction="vertical" size={12} style={{ width: '100%' }}>
                    <Alert
                      type="info"
                      showIcon
                      message={`六类均未命中。未归类个案：${freqBarPie.unclassifiedCount}。可补充 art 表或正文关键词。`}
                    />
                  </Space>
                ) : (
                  <Space direction="vertical" size={16} style={{ width: '100%' }}>
                    <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                      饼图占比按六类命中次数合计为 100%（同一案可属多类）；未归类个案 {freqBarPie.unclassifiedCount}{' '}
                      例。
                    </Typography.Text>
                    <Row gutter={[16, 16]}>
                      <Col xs={24} lg={12}>
                        {freqBarPie.barOption ? (
                          <ReactECharts option={freqBarPie.barOption} style={{ height: 340 }} notMerge lazyUpdate />
                        ) : null}
                      </Col>
                      <Col xs={24} lg={12}>
                        {freqBarPie.pieOption ? (
                          <ReactECharts option={freqBarPie.pieOption} style={{ height: 340 }} notMerge lazyUpdate />
                        ) : null}
                      </Col>
                    </Row>
                  </Space>
                ),
            },
            {
              key: 'cross',
              label: '交叉分析',
              children: (
                <ArtCrossCharts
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
              label: '共现分析',
              children:
                filteredAnalyses.length === 0 ? (
                  <Alert type="info" showIcon message="当前筛选下无个案。" />
                ) : cooccurrenceGraphOption ? (
                  <ReactECharts option={cooccurrenceGraphOption} style={{ height: 420 }} notMerge lazyUpdate />
                ) : (
                  <Alert type="info" showIcon message="当前数据中未检出多类艺术在同一移民岛并存。" />
                ),
            },
            {
              key: 'richness',
              label: '丰富度指数',
              children:
                filteredAnalyses.length === 0 ? (
                  <Alert type="info" showIcon message="当前筛选下无个案。" />
                ) : (
                  <Space direction="vertical" size={16} style={{ width: '100%' }}>
                    {richnessBarOption ? (
                      <ReactECharts
                        option={richnessBarOption.option}
                        style={{ height: richnessBarOption.height }}
                        notMerge
                        lazyUpdate
                      />
                    ) : null}
                    {richnessBoxOption ? (
                      <ReactECharts option={richnessBoxOption} style={{ height: 320 }} notMerge lazyUpdate />
                    ) : null}
                  </Space>
                ),
            },
          ]}
        />

        <style>{`
          .art-feature-table.ant-table-small .ant-table-cell {
            padding: 6px 8px !important;
          }
          .art-feature-table .art-row-active td {
            background: #f0fdf4 !important;
          }
        `}</style>
      </Card>

      <Modal
        title={
          attachmentModalCase ? (
            <Space direction="vertical" size={0}>
              <span>艺术文化 · 外链与附件</span>
              <Typography.Text type="secondary" style={{ fontSize: 13, fontWeight: 'normal' }}>
                {attachmentModalCase}
              </Typography.Text>
            </Space>
          ) : (
            '艺术文化 · 外链与附件'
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
            cultureSubcategory={ART_CULTURE_RESOURCE_SUB}
          />
        ) : null}
      </Modal>
    </div>
  )
}

function ArtCrossCharts({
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
          { label: '移民类型 × 艺术', value: 'migration' },
          { label: '地域（省）× 艺术', value: 'province' },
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
