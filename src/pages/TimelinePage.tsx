import { FilePdfOutlined, HistoryOutlined } from '@ant-design/icons'
import {
  Alert,
  Button,
  Card,
  Empty,
  Grid,
  Row,
  Col,
  Modal,
  Select,
  Space,
  Steps,
  Typography,
  message,
} from 'antd'
import L from 'leaflet'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { fetchLocations } from '../api/locations'
import { fetchTimeline } from '../api/timeline'
import { triggerDownload } from '../api/exportReport'
import { MigrationTimelineMap } from '../components/MigrationTimelineMap'
import { BuildingAttachmentsPanel } from '../components/architecture/BuildingAttachmentsPanel'
import {
  segmentLabel,
  stepPlaceLabel,
  useTimelineAnimation,
  type TimelineMapMarkerClick,
} from '../components/timelineMapExtras'
import type { LocationRow } from '../types/location'
import type { TimelineCase } from '../types/timeline'
import { humanitiesPrimary } from '../theme/humanitiesMinimalTheme'
import {
  MIGRATION_TYPE_SHADOW_COLORS,
  MIGRATION_TYPE_SHADOW_FALLBACK,
} from '../utils/migrationTypeShadowColors'
import {
  buildPrintExportPdfFromPng,
  captureLeafletWrapToPngDataUrl,
} from '../utils/printExportPdf'
import { colorForTimelinePeriod } from '../utils/timelinePeriodColors'
import { useIslandCases } from '../hooks/useIslandCases'
import { inferRegionHints } from '../utils/islandCaseStats'
import { MIGRATION_TYPE_KEY } from '../types/islandCase'

/** resources 表子类：历史脉络个案外链与附件 */
const TIMELINE_HISTORY_ORIGIN_SUB = '历史起源'

/** 与空间与地理页个案下拉一致：类型色块 + 文案 */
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

function timelineCaseProvince(
  c: TimelineCase,
  locByCase: Map<string, LocationRow>,
): string {
  return (locByCase.get(c.island_case)?.province ?? '').trim()
}

/** 与空间与地理列表一致：省、移民类型、个案名（个案省份来自 location 表） */
function filterTimelineCases(
  caseList: TimelineCase[],
  locByCase: Map<string, LocationRow>,
  provinces: string[],
  types: string[],
  caseNames: string[],
): TimelineCase[] {
  return caseList.filter((c) => {
    if (provinces.length) {
      const p = timelineCaseProvince(c, locByCase)
      if (!p || !provinces.includes(p)) return false
    }
    if (types.length) {
      const t = (c.immigration_type ?? '未标注').trim() || '未标注'
      if (!types.includes(t)) return false
    }
    if (caseNames.length) {
      const n = (c.island_case ?? '').trim()
      if (!caseNames.includes(n)) return false
    }
    return true
  })
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

/** 与空间与地理导出相同：html2canvas 整区截图 + 导出前展开侧栏，减轻 Leaflet 与文字截断问题 */
async function captureTimelineBlockToPng(
  block: HTMLElement,
  map: L.Map | null,
): Promise<string> {
  const sidebar = block.querySelector(
    '[data-timeline-pdf-sidebar]',
  ) as HTMLElement | null
  const snap =
    sidebar ?
      {
        overflow: sidebar.style.overflow,
        overflowY: sidebar.style.overflowY,
        maxHeight: sidebar.style.maxHeight,
        height: sidebar.style.height,
      }
    : null
  try {
    return await captureLeafletWrapToPngDataUrl(block, map, {
      beforeRasterize: async () => {
        if (!sidebar) return
        sidebar.style.overflow = 'visible'
        sidebar.style.overflowY = 'visible'
        sidebar.style.maxHeight = 'none'
        sidebar.style.height = 'auto'
        await new Promise<void>((r) => requestAnimationFrame(() => r()))
      },
      afterRasterize: async () => {
        if (!sidebar || !snap) return
        sidebar.style.overflow = snap.overflow
        sidebar.style.overflowY = snap.overflowY
        sidebar.style.maxHeight = snap.maxHeight
        sidebar.style.height = snap.height
      },
    })
  } finally {
    map?.invalidateSize({ animate: false })
  }
}

export function TimelinePage() {
  const screens = Grid.useBreakpoint()
  const sideBySide = Boolean(screens.lg)
  const [searchParams, setSearchParams] = useSearchParams()
  const caseQuery = searchParams.get('case')

  const { data: islandData, loading: islandLoading, error: islandError } =
    useIslandCases()
  const islandCases = islandData?.cases ?? []

  const [cases, setCases] = useState<TimelineCase[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<Error | null>(null)
  const [locRows, setLocRows] = useState<LocationRow[]>([])
  const [locLoading, setLocLoading] = useState(true)
  const [locError, setLocError] = useState<Error | null>(null)

  const [provinceFilter, setProvinceFilter] = useState<string[]>([])
  const [typeFilter, setTypeFilter] = useState<string[]>([])
  const [caseFilter, setCaseFilter] = useState<string[]>([])

  /** 与地图联动：时段下标（orderedSegments）、null 表示未点选 */
  const [interaction, setInteraction] = useState<{
    segmentIndex: number
    pointIndex: number | null
  } | null>(null)
  /** 与空间与地理一致：导出/打印时对整块（地图截图 + 历史阶段）栅格化，避免只截地图或重排导致路线错位 */
  const exportCaptureRef = useRef<HTMLDivElement | null>(null)
  const leafletMapRef = useRef<L.Map | null>(null)
  const [pdfExporting, setPdfExporting] = useState(false)
  const [exportModalOpen, setExportModalOpen] = useState(false)
  const [attachmentModalCase, setAttachmentModalCase] = useState<string | null>(null)

  useEffect(() => {
    let cancelled = false
    setLoading(true)
    fetchTimeline()
      .then((p) => {
        if (!cancelled) {
          setCases(p.cases ?? [])
          setError(null)
        }
      })
      .catch((e: unknown) => {
        if (!cancelled) {
          setCases([])
          setError(e instanceof Error ? e : new Error(String(e)))
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [])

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

  const locByCase = useMemo(() => {
    const m = new Map<string, LocationRow>()
    for (const r of locRows) {
      const n = (r.island_case ?? '').trim()
      if (n && !m.has(n)) m.set(n, r)
    }
    return m
  }, [locRows])

  const regions = useMemo(
    () => (islandData ? inferRegionHints(islandData.cases) : []),
    [islandData],
  )

  const provinceOptions = useMemo(() => {
    const s = new Set<string>()
    for (const r of locRows) {
      if (r.province) s.add(r.province)
    }
    const fromDb = [...s].sort((a, b) => a.localeCompare(b, 'zh-Hans-CN'))
    if (fromDb.length) return fromDb
    return regions
  }, [locRows, regions])

  const migrationTypes = useMemo(() => {
    const s = new Set<string>()
    for (const c of islandCases) {
      const t = (c[MIGRATION_TYPE_KEY] ?? '未标注').trim() || '未标注'
      s.add(t)
    }
    for (const c of cases) {
      const t = (c.immigration_type ?? '未标注').trim() || '未标注'
      s.add(t)
    }
    return [...s].sort((a, b) => a.localeCompare(b, 'zh-Hans-CN'))
  }, [islandCases, cases])

  const caseOptionsRows = useMemo(
    () => filterTimelineCases(cases, locByCase, provinceFilter, typeFilter, []),
    [cases, locByCase, provinceFilter, typeFilter],
  )

  const caseNameOptions = useMemo(() => {
    const s = new Set<string>()
    for (const c of caseOptionsRows) {
      const n = (c.island_case ?? '').trim()
      if (n) s.add(n)
    }
    return [...s].sort((a, b) => a.localeCompare(b, 'zh-Hans-CN'))
  }, [caseOptionsRows])

  useEffect(() => {
    const ok = new Set(caseNameOptions)
    setCaseFilter((prev) => prev.filter((n) => ok.has(n)))
  }, [caseNameOptions])

  const eligibleCases = useMemo(
    () =>
      filterTimelineCases(
        cases,
        locByCase,
        provinceFilter,
        typeFilter,
        caseFilter,
      ),
    [cases, locByCase, provinceFilter, typeFilter, caseFilter],
  )

  const displayCaseName = useMemo(() => {
    const eligNames = eligibleCases
      .map((c) => c.island_case)
      .sort((a, b) => a.localeCompare(b, 'zh-Hans-CN'))
    if (!eligNames.length) return null
    if (caseFilter.length === 1 && eligNames.includes(caseFilter[0]!))
      return caseFilter[0]!
    if (caseFilter.length > 0) {
      const sorted = [...caseFilter].sort((a, b) =>
        a.localeCompare(b, 'zh-Hans-CN'),
      )
      const pick = sorted.find((n) => eligNames.includes(n))
      if (pick) return pick
    }
    return eligNames[0]!
  }, [eligibleCases, caseFilter])

  const activeCase = useMemo(
    () =>
      displayCaseName ?
        (cases.find((c) => c.island_case === displayCaseName) ?? null)
      : null,
    [cases, displayCaseName],
  )

  const pageLoading = loading || locLoading || islandLoading

  const segments = activeCase?.segments ?? []
  const maxSegmentSteps = Math.max(1, segments.length)

  const anim = useTimelineAnimation(maxSegmentSteps)

  useEffect(() => {
    if (!caseQuery || loading || locLoading) return
    let name = caseQuery
    try {
      name = decodeURIComponent(caseQuery)
    } catch {
      /* 保留原串 */
    }
    if (!cases.some((c) => c.island_case === name)) return
    const row = locRows.find((r) => r.island_case === name)
    setProvinceFilter(row?.province ? [row.province] : [])
    setTypeFilter([])
    setCaseFilter([name])
    setInteraction(null)
    anim.reset()
    setSearchParams({}, { replace: true })
  }, [caseQuery, cases, locRows, loading, locLoading, setSearchParams, anim.reset])

  const orderedSegments = useMemo(
    () => [...segments].sort((a, b) => a.sort_order - b.sort_order),
    [segments],
  )

  const segmentIdsKey = useMemo(
    () => orderedSegments.map((s) => s.id).join(','),
    [orderedSegments],
  )

  useEffect(() => {
    setInteraction(null)
  }, [displayCaseName, segmentIdsKey])

  const playbackEmphasizeSortOrder =
    anim.playing && orderedSegments.length > 0 ?
      orderedSegments[
        Math.min(anim.visibleSegmentCount - 1, orderedSegments.length - 1)
      ]?.sort_order ?? null
    : null

  const emphasizeSortOrder =
    interaction != null && !anim.playing ?
      orderedSegments[interaction.segmentIndex]?.sort_order ?? null
    : playbackEmphasizeSortOrder

  const emphasizePointIndex =
    interaction != null && !anim.playing ? interaction.pointIndex : null

  const displayStepIndex =
    interaction != null && !anim.playing ? interaction.segmentIndex
    : anim.playing ?
      Math.min(
        anim.visibleSegmentCount - 1,
        Math.max(0, orderedSegments.length - 1),
      )
    : -1

  const handleMarkerClick = (info: TimelineMapMarkerClick) => {
    anim.stop()
    const si = orderedSegments.findIndex((s) => s.sort_order === info.sortOrder)
    if (si >= 0) {
      setInteraction({
        segmentIndex: si,
        pointIndex: info.pointIndex,
      })
    }
  }

  const handleStepTitleClick = (segmentIndex: number) => {
    anim.stop()
    setInteraction({ segmentIndex, pointIndex: null })
  }

  const buildExportSnapshotPng = async () => {
    const block = exportCaptureRef.current
    if (!block) return undefined
    try {
      return await captureTimelineBlockToPng(block, leafletMapRef.current)
    } catch {
      return undefined
    }
  }

  const confirmTimelineExportPdf = useCallback(async () => {
    if (!activeCase) {
      message.warning('请先选择个案')
      return
    }
    const block = exportCaptureRef.current
    if (!block) {
      message.warning('导出区域未就绪')
      return
    }
    const map = leafletMapRef.current
    setPdfExporting(true)
    try {
      const dataUrl = await captureTimelineBlockToPng(block, map)
      const docTitle = `历史脉络 · ${activeCase.island_case}`
      const blob = await buildPrintExportPdfFromPng(dataUrl, docTitle)
      const caseSlug = activeCase.island_case.replace(/[/\\?%*:|"<>]/g, '_').slice(0, 72)
      const fname = `历史脉络-${caseSlug}-${new Date().toISOString().slice(0, 10)}.pdf`
      triggerDownload(blob, fname)
      message.success('已导出 PDF')
      setExportModalOpen(false)
    } catch (e) {
      message.error(e instanceof Error ? e.message : '导出失败')
    } finally {
      map?.invalidateSize({ animate: false })
      setPdfExporting(false)
    }
  }, [activeCase])

  const printCurrentView = async () => {
    if (!activeCase) return
    let snapshot: string | undefined
    try {
      snapshot = await buildExportSnapshotPng()
    } catch {
      snapshot = undefined
    }
    const selectedSegment = displayStepIndex >= 0 ? orderedSegments[displayStepIndex] : null
    const win = window.open('', '_blank')
    if (!win) return
    const now = new Date().toLocaleString('zh-CN', { hour12: false })
    const segmentsHtml = orderedSegments
      .map((s, index) => {
        const isActive = selectedSegment?.id === s.id
        const label = escapeHtml(segmentLabel(s))
        const place = escapeHtml(stepPlaceLabel(s) || '—')
        const desc = escapeHtml(s.stage_description || '')
        return `
          <li class="segment-item ${isActive ? 'active' : ''}">
            <div class="segment-title">${index + 1}. ${label}</div>
            <div class="segment-place">地点：${place}</div>
            <div class="segment-desc">${desc}</div>
          </li>
        `
      })
      .join('')
    win.document.write(`
      <!doctype html>
      <html lang="zh-CN">
      <head>
        <meta charset="UTF-8" />
        <title>历史脉络打印 - ${escapeHtml(activeCase.island_case)}</title>
        <style>
          body { margin: 24px; color: #111; font-family: "Microsoft YaHei", sans-serif; }
          .title { font-size: 22px; font-weight: 700; margin-bottom: 8px; }
          .meta { margin-bottom: 16px; color: #555; font-size: 13px; }
          .panel { border: 1px solid #e5e7eb; border-radius: 8px; padding: 12px; margin-bottom: 16px; }
          .panel-title { margin: 0 0 10px 0; font-size: 16px; }
          .map-image { width: 100%; max-height: 480px; object-fit: contain; background: #fff; border: 1px solid #eee; }
          .segment-list { margin: 0; padding-left: 20px; }
          .segment-item { margin: 0 0 12px 0; padding: 8px; border: 1px solid #f0f0f0; border-radius: 6px; }
          .segment-item.active { border-color: ${humanitiesPrimary}; background: rgba(157, 92, 60, 0.08); }
          .segment-title { font-weight: 600; margin-bottom: 4px; }
          .segment-place { font-size: 13px; color: ${humanitiesPrimary}; margin-bottom: 4px; }
          .segment-desc { white-space: pre-wrap; line-height: 1.55; font-size: 13px; color: #333; }
          @page { size: A4 portrait; margin: 12mm; }
        </style>
      </head>
      <body>
        <div class="title">历史脉络打印</div>
        <div class="meta">个案：${escapeHtml(activeCase.island_case)} ｜ 导出时间：${escapeHtml(now)}</div>
        <section class="panel">
          <h3 class="panel-title">${snapshot ? '迁徙路线与历史阶段' : '历史阶段'}</h3>
          ${
            snapshot ?
              `<img class="map-image" src="${snapshot}" alt="迁徙路线与历史阶段" />`
            : `<ol class="segment-list">${segmentsHtml}</ol>`
          }
        </section>
      </body>
      </html>
    `)
    win.document.close()
    const printNow = () => {
      win.focus()
      win.print()
    }
    if (!snapshot) {
      printNow()
      return
    }
    const img = win.document.querySelector<HTMLImageElement>('.map-image')
    if (!img) {
      printNow()
      return
    }
    if (img.complete) {
      printNow()
      return
    }
    img.onload = () => printNow()
    img.onerror = () => printNow()
  }

  return (
    <div>
      <Typography.Title level={4} style={{ marginTop: 0 }}>
        <HistoryOutlined style={{ marginRight: 8 }} />
        历史脉络
      </Typography.Title>

      {error ?
        <Alert type="error" message={error.message} showIcon style={{ marginBottom: 12 }} />
      : null}
      {islandError ?
        <Alert
          type="warning"
          showIcon
          style={{ marginBottom: 12 }}
          message="个案库接口不可用，移民类型筛选项可能不完整。"
          description={islandError.message}
        />
      : null}
      {locError ?
        <Alert
          type="warning"
          showIcon
          style={{ marginBottom: 12 }}
          message="地理位置接口不可用：按省份筛选依赖 location 表个案坐标；无该数据时省筛可能无法命中仅有 time 表的个案。"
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
                onChange={(v) => {
                  setProvinceFilter(v)
                  setInteraction(null)
                  anim.reset()
                }}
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
                onChange={(v) => {
                  setTypeFilter(v)
                  setInteraction(null)
                  anim.reset()
                }}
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
                onChange={(v) => {
                  setCaseFilter(v)
                  setInteraction(null)
                  anim.reset()
                }}
                options={caseNameOptions.map((n) => ({ label: n, value: n }))}
              />
            </div>
          </div>
          <Button
            type="primary"
            icon={<FilePdfOutlined />}
            loading={pdfExporting}
            disabled={!activeCase}
            onClick={() => setExportModalOpen(true)}
            style={{ flex: '0 0 auto' }}
          >
            打印 / 导出 PDF
          </Button>
        </div>
      </Card>

      <Card size="small" loading={pageLoading} title="迁徙路线">
        {caseFilter.length > 1 && activeCase ?
          <Alert
            type="info"
            showIcon
            style={{ marginBottom: 12 }}
            message={`已选 ${caseFilter.length} 个个案，迁徙路线与侧栏展示排序居首者：${activeCase.island_case}`}
          />
        : null}
        <Space wrap style={{ marginBottom: 12 }}>
          <Button
            type="primary"
            onClick={() => {
              setInteraction(null)
              anim.play()
            }}
            disabled={maxSegmentSteps <= 1 || anim.playing}
          >
            按时段点亮
          </Button>
          <Button
            onClick={() => {
              setInteraction(null)
              anim.reset()
            }}
          >
            重置高亮
          </Button>
        </Space>

        {!loading && cases.length === 0 ?
          <Empty description="暂无 time 表数据：请执行 sql/time.sql 后运行 npm run sync:time" />
        : !activeCase ?
          <Empty description="当前筛选下无可展示个案：请调整按省份、按移民类型或按个案（与空间与地理页逻辑一致）。" />
        : activeCase ?
          <div ref={exportCaptureRef}>
            <Row gutter={[16, 16]} wrap align="top">
            <Col xs={24} lg={15} xl={16} style={{ minWidth: 0 }}>
              <div style={{ width: '100%' }}>
                <MigrationTimelineMap
                  segments={segments}
                  immigrationType={activeCase.immigration_type}
                  caseLabel={activeCase.island_case}
                  emphasizeSortOrder={emphasizeSortOrder}
                  emphasizePointIndex={emphasizePointIndex}
                  highlightPlayback={anim.playing}
                  playbackVisibleSegmentCount={
                    anim.playing ? anim.visibleSegmentCount : null
                  }
                  isolateSegmentIndex={
                    !anim.playing && interaction != null ?
                      interaction.segmentIndex
                    : null
                  }
                  onMarkerClick={handleMarkerClick}
                  leafletMapRef={leafletMapRef}
                />
                {orderedSegments.length > 0 ?
                  <div style={{ marginTop: 10 }}>
                    <div
                      role="list"
                      aria-label="历史时段地图图例"
                      style={{
                        display: 'flex',
                        flexWrap: 'wrap',
                        gap: '10px 14px',
                        alignItems: 'flex-start',
                      }}
                    >
                      <Typography.Text
                        type="secondary"
                        style={{ fontSize: 12, flex: '0 0 auto', lineHeight: '22px' }}
                      >
                        图例
                      </Typography.Text>
                      {orderedSegments.map((s, i) => {
                        const place = stepPlaceLabel(s)
                        return (
                          <span
                            role="listitem"
                            key={s.id}
                            style={{
                              display: 'inline-flex',
                              alignItems: 'flex-start',
                              gap: 6,
                              fontSize: 12,
                              maxWidth: 360,
                            }}
                          >
                            <span
                              aria-hidden
                              style={{
                                width: 10,
                                height: 10,
                                borderRadius: '50%',
                                background: colorForTimelinePeriod(i),
                                flexShrink: 0,
                                border: '1px solid rgba(0,0,0,0.12)',
                                marginTop: 3,
                              }}
                            />
                            <span style={{ lineHeight: 1.4 }}>
                              <span style={{ color: 'rgba(0,0,0,0.88)' }}>
                                {segmentLabel(s)}
                              </span>
                              {place ?
                                <span style={{ color: 'rgba(0,0,0,0.55)' }}>
                                  {' '}
                                  · 示意地点：{place.length > 56 ? `${place.slice(0, 56)}…` : place}
                                </span>
                              : null}
                            </span>
                          </span>
                        )
                      })}
                    </div>
                  </div>
                : null}
              </div>
            </Col>
            <Col xs={24} lg={9} xl={8} style={{ minWidth: 0, boxSizing: 'border-box' }}>
              <div
                data-timeline-pdf-sidebar
                style={{
                  boxSizing: 'border-box',
                  height: '100%',
                  ...(sideBySide ?
                    {
                      borderLeft: '1px solid var(--ant-color-border-secondary, #f0f0f0)',
                      paddingLeft: 16,
                      maxHeight: 'min(72vh, 680px)',
                    }
                  : {
                      borderTop: '1px solid var(--ant-color-border-secondary, #f0f0f0)',
                      paddingTop: 16,
                    }),
                  overflowY: 'auto',
                }}
              >
              <div style={{ marginBottom: 12 }}>
                <Typography.Link
                  onClick={() => setAttachmentModalCase(activeCase.island_case)}
                  style={{ fontSize: 15, fontWeight: 600 }}
                >
                  {activeCase.island_case}
                </Typography.Link>
              </div>
              <Typography.Text strong style={{ display: 'block', marginBottom: 12 }}>
                历史阶段
              </Typography.Text>
              <Steps
                direction="vertical"
                size="small"
                current={displayStepIndex >= 0 ? displayStepIndex : 0}
                items={orderedSegments.map((s, i) => {
                  const place = stepPlaceLabel(s)
                  const active = displayStepIndex === i
                  const finished =
                    anim.playing &&
                    displayStepIndex >= 0 &&
                    i < displayStepIndex
                  return {
                    status:
                      active ? 'process'
                      : finished ? 'finish'
                      : 'wait',
                    title: (
                      <span
                        role="button"
                        tabIndex={0}
                        onClick={() => handleStepTitleClick(i)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault()
                            handleStepTitleClick(i)
                          }
                        }}
                        style={{
                          cursor: 'pointer',
                          color: active ?
                            'var(--ant-color-primary)'
                          : undefined,
                          fontWeight: active ? 600 : undefined,
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: 8,
                          flexWrap: 'wrap',
                        }}
                        aria-label={segmentLabel(s)}
                      >
                        <span
                          aria-hidden
                          style={{
                            width: 11,
                            height: 11,
                            borderRadius: '50%',
                            background: colorForTimelinePeriod(i),
                            flexShrink: 0,
                            border: '1px solid rgba(0,0,0,0.12)',
                            boxSizing: 'border-box',
                          }}
                        />
                        <span>{segmentLabel(s)}</span>
                      </span>
                    ),
                    description: (
                      <div>
                        {place ?
                          <div
                            style={{
                              marginBottom: 8,
                              fontWeight: 500,
                              color: 'var(--ant-color-primary)',
                            }}
                          >
                            地点：{place}
                          </div>
                        : null}
                        <span
                          style={{
                            whiteSpace: 'pre-wrap',
                            fontSize: 12,
                            color: 'rgba(0,0,0,0.65)',
                          }}
                        >
                          {s.stage_description.slice(0, 260)}
                          {s.stage_description.length > 260 ? '…' : ''}
                        </span>
                      </div>
                    ),
                  }
                })}
              />
              </div>
            </Col>
          </Row>
          </div>
        : null}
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
        onOk={() => void confirmTimelineExportPdf()}
        destroyOnHidden
        width={520}
        footer={(_, { OkBtn, CancelBtn }) => (
          <>
            <CancelBtn />
            <Button
              disabled={!activeCase || pdfExporting}
              onClick={() => {
                setExportModalOpen(false)
                void printCurrentView()
              }}
            >
              浏览器打印预览
            </Button>
            <OkBtn />
          </>
        )}
      >
        <Typography.Paragraph type="secondary" style={{ marginBottom: 0 }}>
          将导出当前所选个案「<Typography.Text strong>{activeCase?.island_case ?? '—'}</Typography.Text>
          」的迁徙路线与历史阶段。
        </Typography.Paragraph>
      </Modal>

      <Modal
        title={
          attachmentModalCase ? (
            <Space direction="vertical" size={0}>
              <span>历史起源 · 外链与附件</span>
              <Typography.Text type="secondary" style={{ fontSize: 13, fontWeight: 'normal' }}>
                {attachmentModalCase}
              </Typography.Text>
            </Space>
          ) : (
            '历史起源 · 外链与附件'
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
            cultureSubcategory={TIMELINE_HISTORY_ORIGIN_SUB}
          />
        ) : null}
      </Modal>
    </div>
  )
}
