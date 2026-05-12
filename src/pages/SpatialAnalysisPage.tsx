import { FilePdfOutlined } from '@ant-design/icons'
import {
  Alert,
  Button,
  Card,
  Descriptions,
  Modal,
  Select,
  Space,
  Tag,
  Typography,
  message,
} from 'antd'
import L from 'leaflet'
import type { ReactNode } from 'react'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import {
  GoHereNavigationPanel,
  GoHereNavigationPopoverTrigger,
} from '../components/GoHereNavigation'
import { IslandLocationMap } from '../components/IslandLocationMap'
import {
  MIGRATION_TYPE_SHADOW_COLORS,
  MIGRATION_TYPE_SHADOW_FALLBACK,
} from '../utils/migrationTypeShadowColors'
import { triggerDownload } from '../api/exportReport'
import { fetchLocations } from '../api/locations'
import { useIslandCases } from '../hooks/useIslandCases'
import { inferRegionHints } from '../utils/islandCaseStats'
import { MIGRATION_TYPE_KEY } from '../types/islandCase'
import type { LocationRow } from '../types/location'
import {
  buildPrintExportPdfFromPng,
  captureLeafletWrapToPngDataUrl,
} from '../utils/printExportPdf'
import { buildAmapNavigationToUrl } from '../utils/amapNavigationUri'

/** 个案有有效中心点时，生成高德「到这儿去」URI（WGS84→GCJ-02） */
function locationRowAmapNavigationHref(row: LocationRow): string | null {
  const lng =
    row.center_lng != null && row.center_lng !== '' ?
      Number(row.center_lng)
    : Number.NaN
  const lat =
    row.center_lat != null && row.center_lat !== '' ?
      Number(row.center_lat)
    : Number.NaN
  if (!Number.isFinite(lng) || !Number.isFinite(lat)) return null
  const label = [row.island_case, row.province, row.prefecture_city]
    .map((s) => (s ?? '').trim())
    .filter(Boolean)
    .join(' · ')
  return buildAmapNavigationToUrl(lng, lat, label || row.island_case)
}

/** 方位摘要：location 表的 province、prefecture_city 组合展示 */
function bearingSummaryFromLocation(row: LocationRow): string {
  const parts = [row.province, row.prefecture_city]
    .map((s) => (s ?? '').trim())
    .filter(Boolean)
  return parts.length ? parts.join(' ') : '—'
}

function coordsWgs84Line(row: LocationRow): string | null {
  if (row.center_lng == null || row.center_lat == null) return null
  return `${row.center_lng}, ${row.center_lat}`
}

/** ①–⑳，超出用「（21）」— 与地图针标序号一致 */
function circledNumber1Based(n: number): string {
  if (n >= 1 && n <= 20) return String.fromCharCode(0x2460 + (n - 1))
  return `（${n}）`
}

/** 单个个案：标题 + 描述表 + 详细地址（右侧栏与导出卡片复用） */
function SpatialCaseDetailBody({
  row,
  titlePrefix,
}: {
  row: LocationRow
  titlePrefix?: ReactNode
}) {
  const amapNavHref = locationRowAmapNavigationHref(row)
  return (
    <>
      <Typography.Title level={5} style={{ marginTop: 0 }}>
        {titlePrefix}
        {row.island_case}
      </Typography.Title>
      <Descriptions column={1} size="small" bordered>
        <Descriptions.Item label="省（省级）">{row.province ?? '—'}</Descriptions.Item>
        <Descriptions.Item label="移民类型">{row.migration_type ?? '—'}</Descriptions.Item>
        <Descriptions.Item label="中心坐标（WGS84）">
          {row.center_lng != null && row.center_lat != null ?
            `${row.center_lng}, ${row.center_lat}`
          : '—'}
        </Descriptions.Item>
        <Descriptions.Item label="不确定半径">
          {row.uncertainty_km != null ? `${row.uncertainty_km} km` : '—'}
        </Descriptions.Item>
        <Descriptions.Item label="方位摘要">
          {bearingSummaryFromLocation(row)}
        </Descriptions.Item>
        <Descriptions.Item label="到这里去">
          <GoHereNavigationPanel
            amapHref={amapNavHref}
            caseName={row.island_case}
            regionSummary={bearingSummaryFromLocation(row)}
            coordsWgs84={coordsWgs84Line(row)}
            style={{ maxWidth: '100%' }}
          />
        </Descriptions.Item>
      </Descriptions>
      <Typography.Paragraph strong style={{ marginTop: 16, marginBottom: 8 }}>
        详细地址描述
      </Typography.Paragraph>
      <Typography.Paragraph
        style={{ marginBottom: 0, whiteSpace: 'pre-wrap' }}
        type="secondary"
      >
        {row.location_text}
      </Typography.Paragraph>
    </>
  )
}

/** 与列表「按省份 / 按移民类型 / 按个案」一致的筛选 */
function filterLocationRows(
  rows: LocationRow[],
  provinces: string[],
  types: string[],
  prefectures: string[],
  caseNames: string[] = [],
): LocationRow[] {
  return rows.filter((r) => {
    if (provinces.length) {
      const p = r.province ?? ''
      if (!provinces.includes(p)) return false
    }
    if (types.length) {
      const t = (r.migration_type ?? '未标注').trim() || '未标注'
      if (!types.includes(t)) return false
    }
    if (prefectures.length) {
      const pc = (r.prefecture_city ?? '').trim()
      if (!prefectures.includes(pc)) return false
    }
    if (caseNames.length) {
      const n = (r.island_case ?? '').trim()
      if (!caseNames.includes(n)) return false
    }
    return true
  })
}

function migrationTypeSelectLabel(t: string) {
  const c = MIGRATION_TYPE_SHADOW_COLORS[t] ?? MIGRATION_TYPE_SHADOW_FALLBACK
  return (
    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
      <span
        aria-hidden
        style={{
          width: 10,
          height: 10,
          borderRadius: 2,
          background: c,
          border: '1px solid rgba(0, 0, 0, 0.12)',
          flexShrink: 0,
        }}
      />
      {t}
    </span>
  )
}

export function SpatialAnalysisPage() {
  const [searchParams, setSearchParams] = useSearchParams()
  const caseQuery = searchParams.get('case')

  const { data, loading, error } = useIslandCases()
  const cases = data?.cases ?? []

  const [locRows, setLocRows] = useState<LocationRow[]>([])
  const [locLoading, setLocLoading] = useState(true)
  const [locError, setLocError] = useState<Error | null>(null)
  const [detail, setDetail] = useState<LocationRow | null>(null)
  /** 个案库深链进入时短时传给地图以聚焦该针标 */
  const [mapFocusCase, setMapFocusCase] = useState<string | null>(null)
  /** 地图 + 右侧说明栏，一并截进 PDF */
  const exportCaptureRef = useRef<HTMLDivElement | null>(null)
  const leafletMapRef = useRef<L.Map | null>(null)
  const [pdfExporting, setPdfExporting] = useState(false)
  const [exportModalOpen, setExportModalOpen] = useState(false)
  /** 弹窗内：导出用省份范围（多选） */
  const [exportModalProvinces, setExportModalProvinces] = useState<string[]>([])
  /** 弹窗内：在所选省 + 页头类型范围内的个案（多选） */
  const [exportModalCaseNames, setExportModalCaseNames] = useState<string[]>([])
  /** 导出截图瞬间：地图用该行集（含省+地级市筛选），避免与页头筛选不一致 */
  const [pdfSnapshotRows, setPdfSnapshotRows] = useState<LocationRow[] | null>(null)
  /** 导出截图瞬间：右侧纵向展示多个个案全文 */
  const [pdfExportSidebarRows, setPdfExportSidebarRows] = useState<LocationRow[] | null>(null)

  const [provinceFilter, setProvinceFilter] = useState<string[]>([])
  const [typeFilter, setTypeFilter] = useState<string[]>([])
  /** 非空时仅显示所选个案（与省、类型条件交集） */
  const [caseFilter, setCaseFilter] = useState<string[]>([])

  useEffect(() => {
    let cancelled = false
    setLocLoading(true)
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
      .finally(() => {
        if (!cancelled) setLocLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [])

  useEffect(() => {
    if (!caseQuery || locLoading) return
    let name = caseQuery
    try {
      name = decodeURIComponent(caseQuery)
    } catch {
      /* 保留原串 */
    }
    const row = locRows.find((r) => r.island_case === name)
    if (!row) return
    setProvinceFilter(row.province ? [row.province] : [])
    setTypeFilter([])
    setCaseFilter([row.island_case])
    setDetail(row)
    setMapFocusCase(row.island_case)
    setSearchParams({}, { replace: true })
  }, [caseQuery, locRows, locLoading, setSearchParams])

  const regions = useMemo(
    () => (data ? inferRegionHints(data.cases) : []),
    [data],
  )

  const migrationTypes = useMemo(() => {
    const s = new Set<string>()
    for (const c of cases) {
      const t = (c[MIGRATION_TYPE_KEY] ?? '未标注').trim() || '未标注'
      s.add(t)
    }
    return [...s].sort()
  }, [cases])

  /** 当前省 + 类型下的个案名（供「按个案」下拉选项） */
  const caseOptionsRows = useMemo(
    () => filterLocationRows(locRows, provinceFilter, typeFilter, [], []),
    [locRows, provinceFilter, typeFilter],
  )

  const caseNameOptions = useMemo(() => {
    const s = new Set<string>()
    for (const r of caseOptionsRows) {
      const n = (r.island_case ?? '').trim()
      if (n) s.add(n)
    }
    return [...s].sort((a, b) => a.localeCompare(b, 'zh-Hans-CN'))
  }, [caseOptionsRows])

  const listFilteredLocs = useMemo(
    () =>
      filterLocationRows(locRows, provinceFilter, typeFilter, [], caseFilter),
    [locRows, provinceFilter, typeFilter, caseFilter],
  )

  useEffect(() => {
    const ok = new Set(caseNameOptions)
    setCaseFilter((prev) => prev.filter((n) => ok.has(n)))
  }, [caseNameOptions])

  const filteredLocs = useMemo(() => {
    if (pdfSnapshotRows !== null) return pdfSnapshotRows
    return listFilteredLocs
  }, [pdfSnapshotRows, listFilteredLocs])

  /** 多案导出：个案 → 序号，与地图针标、图例、右侧标题一致 */
  const mapExportCaseIndexByName = useMemo(() => {
    if (!pdfSnapshotRows || pdfSnapshotRows.length <= 1) return null
    const m: Record<string, number> = {}
    pdfSnapshotRows.forEach((r, i) => {
      m[r.island_case] = i + 1
    })
    return m
  }, [pdfSnapshotRows])

  /** 按省分组，同省个案 flex 并排；省内按个案名排序 */
  const filteredLocsByProvince = useMemo(() => {
    const groups = new Map<string, LocationRow[]>()
    for (const r of listFilteredLocs) {
      const p = (r.province ?? '').trim() || '未标注省'
      if (!groups.has(p)) groups.set(p, [])
      groups.get(p)!.push(r)
    }
    const entries = [...groups.entries()].sort((a, b) =>
      a[0].localeCompare(b[0], 'zh-Hans-CN'),
    )
    for (const [, arr] of entries) {
      arr.sort((x, y) =>
        (x.island_case ?? '').localeCompare(y.island_case ?? '', 'zh-Hans-CN'),
      )
    }
    return entries
  }, [listFilteredLocs])

  const provinceOptions = useMemo(() => {
    const s = new Set<string>()
    for (const r of locRows) {
      if (r.province) s.add(r.province)
    }
    const fromDb = [...s].sort()
    if (fromDb.length) return fromDb
    return regions
  }, [locRows, regions])

  const openDetail = useCallback((row: LocationRow) => {
    setMapFocusCase(null)
    setDetail(row)
  }, [])

  const onProvinceFilterChange = useCallback((v: string[]) => {
    setMapFocusCase(null)
    setProvinceFilter(v)
  }, [])

  const onTypeFilterChange = useCallback((v: string[]) => {
    setMapFocusCase(null)
    setTypeFilter(v)
  }, [])

  const onCaseFilterChange = useCallback((v: string[]) => {
    setMapFocusCase(null)
    setCaseFilter(v)
  }, [])

  useEffect(() => {
    const t = window.setTimeout(() => {
      window.dispatchEvent(new Event('resize'))
    }, 80)
    return () => window.clearTimeout(t)
  }, [detail])

  const pageLoading = loading || locLoading

  const mapEmptyHint = useMemo(() => {
    if (locLoading || locError) return null
    if (locRows.length === 0 && cases.length > 0) {
      return 'location 表尚无数据：请先在库中执行 sql/location.sql，保存后刷新本页（后端会在拉取 /api/locations 时按个案源表自动写入并解析）。'
    }
    return null
  }, [locLoading, locError, locRows.length, cases.length])

  /** 弹窗第一步所选省 + 页头类型下的全部个案（供第二步勾选） */
  const modalCasesByProvince = useMemo(
    () =>
      filterLocationRows(
        locRows,
        exportModalProvinces,
        typeFilter,
        [],
        caseFilter,
      ),
    [locRows, exportModalProvinces, typeFilter, caseFilter],
  )

  const modalPdfFilteredLocs = useMemo(() => {
    if (!exportModalCaseNames.length) return []
    return exportModalCaseNames
      .map((n) => modalCasesByProvince.find((r) => r.island_case === n))
      .filter((r): r is LocationRow => r != null)
  }, [exportModalCaseNames, modalCasesByProvince])

  useEffect(() => {
    if (!exportModalOpen) return
    const ok = new Set(modalCasesByProvince.map((r) => r.island_case))
    setExportModalCaseNames((prev) => prev.filter((n) => ok.has(n)))
  }, [exportModalOpen, modalCasesByProvince])

  const openSpatialExportModal = useCallback(() => {
    if (detail) {
      const pv = (detail.province ?? '').trim()
      setExportModalProvinces(pv ? [pv] : [...provinceFilter])
      const base = filterLocationRows(
        locRows,
        pv ? [pv] : [...provinceFilter],
        typeFilter,
        [],
        caseFilter,
      )
      const has = base.some((r) => r.island_case === detail.island_case)
      setExportModalCaseNames(
        has ? [detail.island_case] : base[0] ? [base[0].island_case] : [],
      )
    } else {
      setExportModalProvinces([...provinceFilter])
      const base = filterLocationRows(
        locRows,
        provinceFilter,
        typeFilter,
        [],
        caseFilter,
      )
      setExportModalCaseNames(base[0] ? [base[0].island_case] : [])
    }
    setExportModalOpen(true)
  }, [provinceFilter, detail, locRows, typeFilter, caseFilter])

  const confirmSpatialExportPdf = useCallback(async () => {
    if (!exportModalCaseNames.length) {
      message.error('请先在弹窗第二步选择要导出的个案')
      return
    }
    if (!modalPdfFilteredLocs.length) {
      message.error('所选个案不在当前省与页头类型范围内，请重新选择')
      return
    }
    const selectedRows = [...modalPdfFilteredLocs].sort((a, b) => {
      const pa = (a.province ?? '').localeCompare(b.province ?? '', 'zh-Hans-CN')
      if (pa !== 0) return pa
      return (a.island_case ?? '').localeCompare(b.island_case ?? '', 'zh-Hans-CN')
    })
    const block = exportCaptureRef.current
    if (!block) {
      message.warning('导出区域未就绪')
      return
    }
    const map = leafletMapRef.current
    const prev = {
      provinceFilter: [...provinceFilter],
      detail,
      mapFocusCase,
    }
    setPdfExporting(true)
    try {
      setPdfSnapshotRows(selectedRows)
      setPdfExportSidebarRows(selectedRows)
      setProvinceFilter([...exportModalProvinces])
      setDetail(selectedRows[0] ?? null)
      setMapFocusCase(null)
      await new Promise<void>((r) => setTimeout(r, 480))

      const sidebar = block.querySelector(
        '[data-spatial-pdf-sidebar]',
      ) as HTMLElement | null
      const snap =
        sidebar ?
          {
            overflow: sidebar.style.overflow,
            maxHeight: sidebar.style.maxHeight,
            height: sidebar.style.height,
          }
        : null

      const dataUrl = await captureLeafletWrapToPngDataUrl(block, map, {
        beforeRasterize: async () => {
          if (!sidebar) return
          sidebar.style.overflow = 'visible'
          sidebar.style.maxHeight = 'none'
          sidebar.style.height = 'auto'
          await new Promise<void>((r) => requestAnimationFrame(() => r()))
        },
        afterRasterize: async () => {
          if (!sidebar || !snap) return
          sidebar.style.overflow = snap.overflow
          sidebar.style.maxHeight = snap.maxHeight
          sidebar.style.height = snap.height
        },
      })

      const namesJoined = selectedRows.map((r) => r.island_case).join('、')
      const docTitle =
        namesJoined.length <= 180 ?
          `空间与地理 · ${namesJoined}`
        : `空间与地理 · ${selectedRows.length} 个个案`
      const slug =
        selectedRows.length === 1
          ? selectedRows[0]!.island_case.replace(/[/\\?%*:|"<>]/g, '_').slice(0, 72)
          : `多个案${selectedRows.length}例`
      const blob = await buildPrintExportPdfFromPng(dataUrl, docTitle)
      triggerDownload(
        blob,
        `空间与地理-${slug}-${new Date().toISOString().slice(0, 10)}.pdf`,
      )
      message.success('已导出 PDF')
      setExportModalOpen(false)
    } catch (e) {
      message.error(e instanceof Error ? e.message : '导出失败')
    } finally {
      setPdfSnapshotRows(null)
      setPdfExportSidebarRows(null)
      setProvinceFilter(prev.provinceFilter)
      setDetail(prev.detail)
      setMapFocusCase(prev.mapFocusCase)
      map?.invalidateSize({ animate: false })
      setPdfExporting(false)
    }
  }, [
    modalPdfFilteredLocs,
    exportModalProvinces,
    exportModalCaseNames,
    provinceFilter,
    detail,
    mapFocusCase,
  ])

  return (
    <div>
      <Typography.Title level={4} style={{ marginTop: 0 }}>
        空间与地理
      </Typography.Title>

      {error ?
        <Alert type="error" message={error.message} showIcon />
      : null}
      {locError ?
        <Alert
          type="warning"
          showIcon
          style={{ marginBottom: 12 }}
          message="地理位置接口不可用，地图将无库内数据。"
          description={locError.message}
        />
      : null}

      <Card size="small" loading={pageLoading} style={{ marginBottom: 12 }}>
        <div
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'flex-end',
            gap: '12px 16px',
            width: '100%',
          }}
        >
          <div style={{ flex: '1 1 200px', minWidth: 180, maxWidth: 320 }}>
            <Typography.Text type="secondary" style={{ fontSize: 12 }}>
              按省份
            </Typography.Text>
            <div style={{ marginTop: 4 }}>
              <Select
                mode="multiple"
                allowClear
                placeholder="全部省份"
                style={{ width: '100%' }}
                options={provinceOptions.map((p) => ({ label: p, value: p }))}
                value={provinceFilter}
                onChange={onProvinceFilterChange}
              />
            </div>
          </div>
          <div style={{ flex: '1 1 200px', minWidth: 180, maxWidth: 320 }}>
            <Typography.Text type="secondary" style={{ fontSize: 12 }}>
              按移民类型
            </Typography.Text>
            <div style={{ marginTop: 4 }}>
              <Select
                mode="multiple"
                allowClear
                placeholder="全部类型"
                style={{ width: '100%' }}
                optionFilterProp="value"
                options={migrationTypes.map((t) => ({
                  label: migrationTypeSelectLabel(t),
                  value: t,
                }))}
                value={typeFilter}
                onChange={onTypeFilterChange}
              />
            </div>
          </div>
          <div style={{ flex: '2 1 240px', minWidth: 200, maxWidth: 400 }}>
            <Typography.Text type="secondary" style={{ fontSize: 12 }}>
              按个案
            </Typography.Text>
            <div style={{ marginTop: 4 }}>
              <Select
                mode="multiple"
                allowClear
                showSearch
                placeholder={
                  caseNameOptions.length ?
                    '全部个案（与上两项交集）'
                  : '当前省与类型下无个案'
                }
                style={{ width: '100%' }}
                optionFilterProp="label"
                maxTagCount="responsive"
                disabled={!caseNameOptions.length}
                value={caseFilter}
                onChange={onCaseFilterChange}
                options={caseNameOptions.map((n) => ({ label: n, value: n }))}
              />
            </div>
          </div>
          <Button
            type="primary"
            icon={<FilePdfOutlined />}
            loading={pdfExporting}
            onClick={openSpatialExportModal}
            style={{ flex: '0 0 auto' }}
          >
            打印 / 导出 PDF
          </Button>
        </div>
      </Card>

      <Card
        size="small"
        title="移民岛分布（高德地图 · 中国范围）"
        extra={
          <Space size={12} wrap style={{ fontSize: 12, maxWidth: 280, justifyContent: 'flex-end' }}>
            {Object.entries(MIGRATION_TYPE_SHADOW_COLORS).map(([label, c]) => (
              <span
                key={label}
                style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}
              >
                <span
                  style={{
                    width: 10,
                    height: 10,
                    borderRadius: 2,
                    background: c,
                    border: '1px solid rgba(0,0,0,0.12)',
                    flexShrink: 0,
                  }}
                />
                {label}
              </span>
            ))}
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
              <span
                style={{
                  width: 10,
                  height: 10,
                  borderRadius: 2,
                  background: MIGRATION_TYPE_SHADOW_FALLBACK,
                  border: '1px solid rgba(0,0,0,0.12)',
                  flexShrink: 0,
                }}
              />
              <Typography.Text type="secondary">其他</Typography.Text>
            </span>
          </Space>
        }
        loading={pageLoading}
        styles={{ body: { padding: 0 } }}
      >
        <div
          ref={exportCaptureRef}
          style={{
            display: 'flex',
            flexDirection: pdfExportSidebarRows ? 'column' : 'row',
            alignItems: 'stretch',
            gap: 0,
            minHeight: 480,
            borderTop: '1px solid rgba(0,0,0,0.06)',
          }}
        >
          <div
            style={{
              flex: pdfExportSidebarRows ? '0 0 auto' : '1 1 0',
              width: pdfExportSidebarRows ? '100%' : undefined,
              minWidth: pdfExportSidebarRows ? undefined : 0,
              minHeight: 480,
            }}
          >
            <IslandLocationMap
              rows={filteredLocs}
              onShadowClick={openDetail}
              emptyDatasetHint={mapEmptyHint}
              focusIslandCase={mapFocusCase}
              leafletMapRef={leafletMapRef}
              caseExportIndexByName={mapExportCaseIndexByName}
              markerShowCaseNames={pdfSnapshotRows !== null}
            />
          </div>
          {pdfExportSidebarRows?.length ?
            <div
              data-spatial-pdf-sidebar
              style={{
                display: 'flex',
                flexDirection: 'row',
                flexWrap: 'nowrap',
                alignItems: 'stretch',
                gap: 12,
                padding: 12,
                overflowX: 'auto',
                overflowY: 'visible',
                background: '#fafafa',
                borderTop: '1px solid rgba(0,0,0,0.06)',
                flexShrink: 0,
              }}
            >
              {pdfExportSidebarRows.map((d) => {
                const num = mapExportCaseIndexByName?.[d.island_case]
                const multi = pdfExportSidebarRows.length > 1
                const prefix =
                  multi && num != null ?
                    `${circledNumber1Based(num)} `
                  : null
                return (
                  <div
                    key={d.island_case}
                    style={{
                      flex: '0 0 280px',
                      width: 280,
                      minWidth: 260,
                      maxWidth: 300,
                      padding: 12,
                      background: '#fff',
                      borderRadius: 8,
                      border: '1px solid rgba(0,0,0,0.08)',
                    }}
                  >
                    <SpatialCaseDetailBody row={d} titlePrefix={prefix} />
                  </div>
                )
              })}
            </div>
          : (
            <div
              data-spatial-pdf-sidebar
              style={{
                width: 320,
                flexShrink: 0,
                borderLeft: '1px solid rgba(0,0,0,0.06)',
                padding: 16,
                overflow: 'auto',
                background: '#fafafa',
              }}
            >
              {detail ?
                <SpatialCaseDetailBody row={detail} />
              : (
                <Typography.Paragraph
                  type="secondary"
                  style={{ margin: 0, paddingTop: 8 }}
                >
                  点击地图上的行政区阴影或圆点，在右侧查看个案地理位置信息。
                </Typography.Paragraph>
              )}
            </div>
          )}
        </div>
      </Card>

      <Card
        size="small"
        title="原始地理位置全文"
        style={{ marginTop: 16 }}
        loading={pageLoading}
      >
        {filteredLocsByProvince.length === 0 ?
          <Typography.Text type="secondary">
            {locRows.length === 0 ?
              '暂无 location 数据。'
            : '当前筛选下无个案，请调整省份、移民类型或个案条件。'}
          </Typography.Text>
        : filteredLocsByProvince.map(([province, rows]) => (
            <div key={province} style={{ marginBottom: 20 }}>
              <Typography.Title level={5} style={{ marginTop: 0, marginBottom: 10 }}>
                {province}
              </Typography.Title>
              <div
                style={{
                  display: 'flex',
                  flexWrap: 'wrap',
                  gap: 12,
                  alignItems: 'stretch',
                }}
              >
                {rows.map((r) => {
                  const tc =
                    MIGRATION_TYPE_SHADOW_COLORS[
                      (r.migration_type ?? '').trim()
                    ] ?? MIGRATION_TYPE_SHADOW_FALLBACK
                  const cardNavHref = locationRowAmapNavigationHref(r)
                  return (
                    <Card
                      key={r.island_case}
                      size="small"
                      styles={{
                        header: { minWidth: 0 },
                        body: { minWidth: 0 },
                      }}
                      style={{
                        flex: '1 1 260px',
                        minWidth: 220,
                        maxWidth: 520,
                      }}
                      title={
                        <span
                          style={{
                            wordBreak: 'break-word',
                            overflowWrap: 'anywhere',
                            whiteSpace: 'normal',
                          }}
                        >
                          {r.island_case}
                        </span>
                      }
                      extra={
                        <Space size={4} wrap align="center">
                          <GoHereNavigationPopoverTrigger
                            amapHref={cardNavHref}
                            caseName={r.island_case}
                            regionSummary={bearingSummaryFromLocation(r)}
                            coordsWgs84={coordsWgs84Line(r)}
                          />
                          <Tag
                            style={{
                              margin: 0,
                              color: tc,
                              borderColor: tc,
                              background: `${tc}14`,
                            }}
                          >
                            {(r.migration_type ?? '未标注').trim() || '未标注'}
                          </Tag>
                        </Space>
                      }
                    >
                      <Typography.Paragraph
                        style={{
                          marginBottom: 0,
                          whiteSpace: 'pre-wrap',
                          wordBreak: 'break-word',
                          overflowWrap: 'anywhere',
                        }}
                        type="secondary"
                      >
                        {r.location_text?.trim() ? r.location_text : '—'}
                      </Typography.Paragraph>
                    </Card>
                  )
                })}
              </div>
            </div>
          ))
        }
      </Card>

      <Modal
        title="打印 / 导出 PDF"
        open={exportModalOpen}
        onCancel={() => {
          if (!pdfExporting) setExportModalOpen(false)
        }}
        okText="导出 PDF"
        cancelText="取消"
        confirmLoading={pdfExporting}
        okButtonProps={{
          disabled:
            exportModalCaseNames.length === 0 || modalPdfFilteredLocs.length === 0,
        }}
        onOk={() => void confirmSpatialExportPdf()}
        destroyOnHidden
        width={520}
      >
        <Typography.Paragraph type="secondary" style={{ marginBottom: 16 }}>
          第一步选择地图范围（省）；第二步在<strong>该省范围与页头「移民类型」「按个案」</strong>（若有）下勾选要导出说明与地图的个案。若打开前已在地图上点选个案，将自动带上该省并预选该个案。
        </Typography.Paragraph>
        <Space direction="vertical" size="middle" style={{ width: '100%' }}>
          <div style={{ width: '100%' }}>
            <Typography.Text type="secondary">
              1. 地图范围 · 省（多选，空为全部省）
            </Typography.Text>
            <div style={{ marginTop: 6 }}>
              <Select
                mode="multiple"
                allowClear
                placeholder="全部省份"
                style={{ width: '100%' }}
                options={provinceOptions.map((p) => ({ label: p, value: p }))}
                value={exportModalProvinces}
                onChange={(v) => setExportModalProvinces(v)}
              />
            </div>
          </div>
          <div style={{ width: '100%' }}>
            <Typography.Text type="secondary">
              2. 个案（仅在上述省范围内，可多选）
            </Typography.Text>
            <div style={{ marginTop: 6 }}>
              <Select
                mode="multiple"
                showSearch
                allowClear
                placeholder={
                  modalCasesByProvince.length ?
                    '选择要导出到 PDF 的个案'
                  : '当前省下无个案，请调整省、页头移民类型或个案筛选'
                }
                style={{ width: '100%' }}
                optionFilterProp="label"
                maxTagCount="responsive"
                disabled={!modalCasesByProvince.length}
                value={exportModalCaseNames}
                onChange={(v) => setExportModalCaseNames(v)}
                options={modalCasesByProvince.map((r) => ({
                  label: r.island_case,
                  value: r.island_case,
                }))}
              />
            </div>
          </div>
          <Typography.Paragraph type="secondary" style={{ marginBottom: 0 }}>
            将导出{' '}
            <Typography.Text strong>{modalPdfFilteredLocs.length}</Typography.Text>{' '}
            个个案（以第二步勾选为准）。
          </Typography.Paragraph>
        </Space>
      </Modal>

    </div>
  )
}
