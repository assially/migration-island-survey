import {
  FilePdfOutlined,
  FileTextOutlined,
  LinkOutlined,
  PictureOutlined,
} from '@ant-design/icons'
import {
  Alert,
  Button,
  Card,
  Modal,
  Select,
  Space,
  Spin,
  Table,
  Tag,
  Typography,
  message,
} from 'antd'
import type { ColumnsType } from 'antd/es/table'
import { flushSync } from 'react-dom'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { fetchLocations } from '../../api/locations'
import { triggerDownload } from '../../api/exportReport'
import type { LocationRow } from '../../types/location'
import {
  ARCHITECTURE_TAG_CATALOG,
  type ArchitectureTableRow,
  buildArchitectureTableRows,
  mergeBuildingDimensionIntoArchitectureRow,
  splitBuildingFieldToSegments,
} from '../../utils/architectureAnalysis'
import { useIslandCases } from '../../hooks/useIslandCases'
import { useBuildingRows } from '../../hooks/useBuildingRows'
import type { IslandCaseRow } from '../../types/islandCase'
import type { ResourceRow } from '../../types/resource'
import { colorForMigrationType } from '../../utils/migrationTypeShadowColors'
import { apiUrl } from '../../utils/apiBase'
import {
  buildPrintExportPdfFromPngPages,
  captureDomToPngDataUrl,
  inlineImagesForHtml2Canvas,
} from '../../utils/printExportPdf'
import { ArchitectureExpandableRowContent } from './ArchitectureExpandableRowContent'
import { BuildingAttachmentsPanel } from './BuildingAttachmentsPanel'
import { ResourceAppendixPdfCaptureBlock } from '../export/ResourceAppendixPdfCaptureBlock'
import { ResourceExportPrintResourceSection } from '../export/ResourceExportPrintResourceSection'
import {
  buildResourceAppendixPrintHtml,
  escapeHtml,
  partitionResourcesForExportPrint,
  resourceAbsoluteUrl,
  waitForImages,
} from '../../utils/resourceAppendixForPrint'

/** 与个案外链弹窗一致，并纳入「空间与地理」子类 resources */
const ARCH_PRINT_RESOURCE_SUBCATEGORIES = ['建筑文化', '空间与地理'] as const

export function ArchitectureAnalysisPanel() {
  const { data, loading, error, refetch: refetchIslandCases } = useIslandCases()
  const { rows: buildingRows, refresh: refreshBuilding } = useBuildingRows()
  const cases = useMemo(() => data?.cases ?? [], [data])
  const [searchParams] = useSearchParams()
  const caseFromUrl = searchParams.get('case')?.trim() ?? ''

  const [locRows, setLocRows] = useState<LocationRow[]>([])
  const [locError, setLocError] = useState<Error | null>(null)

  const [tagFilter, setTagFilter] = useState<string[]>([])
  const [provinceFilter, setProvinceFilter] = useState<string[]>([])
  const [migrationFilter, setMigrationFilter] = useState<string[]>([])
  const [caseFilter, setCaseFilter] = useState<string[]>([])
  const [focusCase, setFocusCase] = useState<string | null>(null)
  /** 点击个案名打开：resources 表按子类（如建筑文化）筛选的外链与附件 */
  const [attachmentModalCase, setAttachmentModalCase] = useState<string | null>(null)

  const exportCaptureRef = useRef<HTMLDivElement | null>(null)
  const [exportModalOpen, setExportModalOpen] = useState(false)
  const [pdfExporting, setPdfExporting] = useState(false)
  /** 导出前临时展开全表、避免分页与展开行截断截图 */
  const [exportSnapshotMode, setExportSnapshotMode] = useState(false)
  const appendixCaptureRef = useRef<HTMLDivElement | null>(null)
  const [appendixCaptureItems, setAppendixCaptureItems] = useState<ResourceRow[]>([])
  const [exportModalResources, setExportModalResources] = useState<ResourceRow[]>([])
  const [exportResourcesLoading, setExportResourcesLoading] = useState(false)
  const [selectedResourceIds, setSelectedResourceIds] = useState<Set<number>>(() => new Set())
  const exportResourceCasesKeyRef = useRef('')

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

  const archRowsBase = useMemo(
    () => buildArchitectureTableRows(cases as IslandCaseRow[]),
    [cases],
  )

  /** 有 `building` 维度行时主表列以库为准，缺省列仍用本地规则摘要 */
  const archRows: ArchitectureTableRow[] = useMemo(() => {
    return archRowsBase.map((row) => {
      const dim = buildingRows.find(
        (r) =>
          r.island_case === row.island_case &&
          !(r.url != null && String(r.url).trim()),
      )
      return mergeBuildingDimensionIntoArchitectureRow(row, dim)
    })
  }, [archRowsBase, buildingRows])

  const locByCase = useMemo(() => {
    const m = new Map<string, LocationRow>()
    for (const r of locRows) m.set(r.island_case, r)
    return m
  }, [locRows])

  const provinceOptions = useMemo(() => {
    const s = new Set<string>()
    for (const r of locRows) {
      if (r.province?.trim()) s.add(r.province.trim())
    }
    return [...s].sort((a, b) => a.localeCompare(b, 'zh-Hans-CN'))
  }, [locRows])

  const tagOptions = useMemo(() => {
    const fromCatalog = ARCHITECTURE_TAG_CATALOG.map((t) => ({
      label: t.label,
      value: t.label,
    }))
    const seen = new Set(fromCatalog.map((o) => o.value))
    const extra: { label: string; value: string }[] = []
    for (const r of archRows) {
      for (const t of r.tags) {
        if (!seen.has(t)) {
          seen.add(t)
          extra.push({ label: t, value: t })
        }
      }
    }
    extra.sort((a, b) => a.label.localeCompare(b.label, 'zh-Hans-CN'))
    return [...fromCatalog, ...extra]
  }, [archRows])

  const migrationOptions = useMemo(() => {
    const s = new Set<string>()
    for (const r of archRows) {
      if (r.migration_type && r.migration_type !== '—') s.add(r.migration_type)
    }
    return [...s].sort((a, b) => a.localeCompare(b, 'zh-Hans-CN'))
  }, [archRows])

  const caseOptions = useMemo(() => {
    return [...archRows]
      .map((r) => r.island_case)
      .filter(Boolean)
      .sort((a, b) => a.localeCompare(b, 'zh-Hans-CN'))
  }, [archRows])

  /** 筛选应用顺序：省份 → 移民类型 → 个案 → 文化标签（与控件从左到右一致） */
  const filteredRows = useMemo(() => {
    let rows = archRows
    if (provinceFilter.length) {
      rows = rows.filter((r) => {
        const loc = locByCase.get(r.island_case)
        const p = loc?.province?.trim()
        return p && provinceFilter.includes(p)
      })
    }
    if (migrationFilter.length) {
      rows = rows.filter((r) => migrationFilter.includes(r.migration_type))
    }
    if (caseFilter.length) {
      rows = rows.filter((r) => caseFilter.includes(r.island_case))
    }
    if (tagFilter.length) {
      rows = rows.filter((r) => tagFilter.some((t) => r.tags.includes(t)))
    }
    return rows
  }, [archRows, provinceFilter, migrationFilter, caseFilter, tagFilter, locByCase])

  const exportFilterDescription = useMemo(() => {
    const parts: string[] = []
    if (provinceFilter.length) parts.push(`省份：${provinceFilter.join('、')}`)
    if (migrationFilter.length) parts.push(`移民类型：${migrationFilter.join('、')}`)
    if (caseFilter.length) parts.push(`个案：${caseFilter.join('、')}`)
    if (tagFilter.length) parts.push(`文化标签：${tagFilter.join('、')}`)
    return parts.length ? parts.join('；') : '筛选项：全部（未限制）'
  }, [provinceFilter, migrationFilter, caseFilter, tagFilter])

  const exportCasesKey = useMemo(
    () => [...new Set(filteredRows.map((r) => r.island_case))].sort().join('\0'),
    [filteredRows],
  )

  const exportResourcesPartitioned = useMemo(
    () => partitionResourcesForExportPrint(exportModalResources),
    [exportModalResources],
  )
  const { media: exportMedia, links: exportLinks, docs: exportDocs } = exportResourcesPartitioned

  const allExportSelectableIds = useMemo(
    () => [...exportMedia, ...exportLinks, ...exportDocs].map((r) => r.id),
    [exportMedia, exportLinks, exportDocs],
  )

  useEffect(() => {
    if (!exportModalOpen) {
      exportResourceCasesKeyRef.current = ''
      return
    }
    let cancelled = false
    const cases = [...new Set(filteredRows.map((r) => r.island_case))]
    ;(async () => {
      setExportResourcesLoading(true)
      const merged = new Map<number, ResourceRow>()
      try {
        await Promise.all(
          cases.flatMap((island_case) =>
            ARCH_PRINT_RESOURCE_SUBCATEGORIES.map(async (subcategory) => {
              const q = new URLSearchParams({ island_case, subcategory })
              try {
                const res = await fetch(apiUrl(`/api/resources?${q}`))
                const j = (await res.json()) as { rows?: ResourceRow[] }
                for (const row of Array.isArray(j.rows) ? j.rows : []) {
                  merged.set(row.id, row)
                }
              } catch {
                /* ignore */
              }
            }),
          ),
        )
      } finally {
        if (cancelled) {
          setExportResourcesLoading(false)
          return
        }
        const list = [...merged.values()].sort((a, b) => {
          const c = a.island_case.localeCompare(b.island_case, 'zh-Hans-CN')
          if (c !== 0) return c
          return a.id - b.id
        })
        setExportModalResources(list)
        setExportResourcesLoading(false)
        const keyNow = exportCasesKey
        if (exportResourceCasesKeyRef.current !== keyNow) {
          exportResourceCasesKeyRef.current = keyNow
          const selectable = list.filter(
            (r) => r.resource_type === 'link' || r.resource_type === 'file',
          )
          setSelectedResourceIds(new Set(selectable.map((r) => r.id)))
        }
      }
    })()
    return () => {
      cancelled = true
    }
  }, [exportModalOpen, exportCasesKey, filteredRows])

  /** 打印 / PDF 附录顺序：与个案弹窗一致 — 图片与视频 → 外链 → 附件文档 */
  const selectedAppendixResources = useMemo(() => {
    const { media, links, docs } = partitionResourcesForExportPrint(exportModalResources)
    const pick = (rows: ResourceRow[]) => rows.filter((r) => selectedResourceIds.has(r.id))
    return [...pick(media), ...pick(links), ...pick(docs)]
  }, [exportModalResources, selectedResourceIds])

  const runArchitectureCapturePng = useCallback(
    async (appendixRows: ResourceRow[]): Promise<string[]> => {
      if (!filteredRows.length) return []
      setExportSnapshotMode(true)
      await new Promise<void>((r) => setTimeout(r, 320))
      try {
        const block = exportCaptureRef.current
        if (!block) return []
        const tablePng = await captureDomToPngDataUrl(block)
        const appendix = appendixRows.filter(
          (r) => r.resource_type === 'link' || r.resource_type === 'file',
        )
        if (!appendix.length) return [tablePng]
        flushSync(() => setAppendixCaptureItems(appendix))
        await new Promise<void>((r) => setTimeout(r, 200))
        const appendixEl = appendixCaptureRef.current
        if (appendixEl) await inlineImagesForHtml2Canvas(appendixEl)
        await waitForImages(appendixEl)
        await new Promise<void>((r) => setTimeout(r, 120))
        const appendixPng =
          appendixEl ? await captureDomToPngDataUrl(appendixEl).catch(() => null) : null
        return appendixPng ? [tablePng, appendixPng] : [tablePng]
      } catch {
        return []
      } finally {
        setAppendixCaptureItems([])
        setExportSnapshotMode(false)
      }
    },
    [filteredRows],
  )

  const confirmArchitectureExportPdf = useCallback(async () => {
    if (!filteredRows.length) {
      message.warning('当前筛选下无数据可导出')
      return
    }
    setPdfExporting(true)
    try {
      const pages = await runArchitectureCapturePng(selectedAppendixResources)
      if (!pages.length || !pages[0]) throw new Error('截图为空，请重试')
      const n = filteredRows.length
      const docTitle =
        n <= 2
          ? `建筑文化 · ${filteredRows.map((r) => r.island_case).join('、')}`
          : `建筑文化 · 建筑特征对比（${n} 行）`
      const slug =
        n === 1
          ? filteredRows[0]!.island_case.replace(/[/\\?%*:|"<>]/g, '_').slice(0, 72)
          : `${n}例`
      const blob = await buildPrintExportPdfFromPngPages(pages, docTitle)
      triggerDownload(
        blob,
        `建筑特征对比-${slug}-${new Date().toISOString().slice(0, 10)}.pdf`,
      )
      message.success('已导出 PDF')
      setExportModalOpen(false)
    } catch (e) {
      message.error(e instanceof Error ? e.message : '导出失败')
    } finally {
      setPdfExporting(false)
    }
  }, [filteredRows, runArchitectureCapturePng, selectedAppendixResources])

  const printArchitecturePreview = useCallback(async () => {
    if (!filteredRows.length) {
      message.warning('当前筛选下无数据可打印')
      return
    }
    setExportModalOpen(false)
    const appendixRows = selectedAppendixResources
    let pages: string[] = []
    try {
      pages = await runArchitectureCapturePng(appendixRows)
    } catch {
      pages = []
    }
    const snapshot = pages[0]
    const appendixHtml = buildResourceAppendixPrintHtml(appendixRows)
    const win = window.open('', '_blank')
    if (!win) return
    const now = new Date().toLocaleString('zh-CN', { hour12: false })
    const meta = escapeHtml(exportFilterDescription)
    const rowCount = filteredRows.length
    win.document.write(`
      <!doctype html>
      <html lang="zh-CN">
      <head>
        <meta charset="UTF-8" />
        <title>建筑特征对比打印</title>
        <style>
          body { margin: 24px; color: #111; font-family: "Microsoft YaHei", sans-serif; }
          .title { font-size: 22px; font-weight: 700; margin-bottom: 8px; }
          .meta { margin-bottom: 16px; color: #555; font-size: 13px; line-height: 1.5; }
          .panel { border: 1px solid #e5e7eb; border-radius: 8px; padding: 12px; margin-bottom: 16px; }
          .panel-title { margin: 0 0 10px 0; font-size: 16px; }
          .shot { width: 100%; object-fit: contain; background: #fff; border: 1px solid #eee; }
          .res-meta { font-size: 12px; color: #666; margin-bottom: 4px; }
          .apx-sec { font-size: 15px; margin: 18px 0 8px 0; font-weight: 700; }
          .apx-sec:first-child { margin-top: 0; }
          .apx-sec-body { margin-bottom: 4px; }
          @page { size: A4 landscape; margin: 10mm; }
        </style>
      </head>
      <body>
        <div class="title">建筑特征对比</div>
        <div class="meta">共 ${rowCount} 行 ｜ ${meta} ｜ 导出时间：${escapeHtml(now)}</div>
        <section class="panel">
          <h3 class="panel-title">表格视图</h3>
          ${
            snapshot
              ? `<img class="shot" src="${snapshot}" alt="建筑特征对比" />`
              : '<p>截图失败，请关闭弹窗后重试。</p>'
          }
        </section>
        ${
          appendixHtml ?
            `<section class="panel"><h3 class="panel-title">所选外链与附件</h3>${appendixHtml}</section>`
          : ''
        }
      </body>
      </html>
    `)
    win.document.close()
    const printNow = () => {
      win.focus()
      win.print()
    }
    const imgs = [...win.document.images]
    const incomplete = imgs.filter((img) => !img.complete)
    if (incomplete.length === 0) {
      printNow()
      return
    }
    let pending = incomplete.length
    for (const img of incomplete) {
      const done = () => {
        pending--
        if (pending <= 0) printNow()
      }
      img.onload = done
      img.onerror = done
    }
  }, [
    filteredRows,
    exportFilterDescription,
    runArchitectureCapturePng,
    selectedAppendixResources,
  ])

  useEffect(() => {
    const t = window.setTimeout(() => window.dispatchEvent(new Event('resize')), 120)
    return () => window.clearTimeout(t)
  }, [filteredRows.length, provinceFilter, migrationFilter, caseFilter, tagFilter])

  const renderFeatureTags = useCallback((text: string, color: string) => {
    const parts = splitBuildingFieldToSegments(text)
    if (!parts.length) {
      return <Typography.Text type="secondary">—</Typography.Text>
    }
    return (
      <Space size={[4, 4]} wrap>
        {parts.map((x, i) => (
          <Tag
            key={`${i}-${x}`}
            color={color}
            style={{ margin: 0, whiteSpace: 'normal', wordBreak: 'break-word', lineHeight: 1.35 }}
          >
            {x}
          </Tag>
        ))}
      </Space>
    )
  }, [])

  const columns: ColumnsType<ArchitectureTableRow> = useMemo(
    () => [
      {
        title: '个案',
        dataIndex: 'island_case',
        fixed: 'left',
        width: 132,
        render: (text: string) => (
          <Typography.Link
            onClick={(e) => {
              e.stopPropagation()
              openAttachmentModal(text)
            }}
            style={{ whiteSpace: 'normal', wordBreak: 'break-word' }}
          >
            {text}
          </Typography.Link>
        ),
      },
      {
        title: '移民类型',
        dataIndex: 'migration_type',
        width: 120,
        render: (m: string) =>
          m && m !== '—' ? (
            <Tag color={colorForMigrationType(m)} style={{ margin: 0, whiteSpace: 'normal' }}>
              {m}
            </Tag>
          ) : (
            <Typography.Text type="secondary">—</Typography.Text>
          ),
      },
      {
        title: '文化标签',
        dataIndex: 'tags',
        width: 200,
        render: (tags: string[]) =>
          tags.length ? (
            <Space size={[4, 4]} wrap>
              {tags.map((x) => (
                <Tag
                  key={x}
                  color="blue"
                  style={{ margin: 0, whiteSpace: 'normal', wordBreak: 'break-word', lineHeight: 1.35 }}
                >
                  {x}
                </Tag>
              ))}
            </Space>
          ) : (
            <Typography.Text type="secondary">—</Typography.Text>
          ),
      },
      {
        title: '形制',
        key: 'form',
        width: 112,
        render: (_, r) => renderFeatureTags(r.features.form, 'cyan'),
      },
      {
        title: '材料',
        key: 'material',
        width: 112,
        render: (_, r) => renderFeatureTags(r.features.material, 'blue'),
      },
      {
        title: '结构',
        key: 'structure',
        width: 104,
        render: (_, r) => renderFeatureTags(r.features.structure, 'geekblue'),
      },
      {
        title: '防御设计',
        key: 'defense',
        width: 112,
        render: (_, r) => renderFeatureTags(r.features.defense, 'orange'),
      },
      {
        title: '文化符号',
        key: 'symbol',
        width: 112,
        render: (_, r) => renderFeatureTags(r.features.symbol, 'purple'),
      },
    ],
    [openAttachmentModal, renderFeatureTags],
  )

  return (
    <div>
      {error ? (
        <Alert type="error" message={error.message} showIcon style={{ marginBottom: 12 }} />
      ) : null}
      {locError ? (
        <Alert
          type="warning"
          showIcon
          style={{ marginBottom: 12 }}
          message="地理位置接口不可用，省级筛选可能无数据。"
          description={locError.message}
        />
      ) : null}

      <Card size="small" loading={loading} style={{ marginBottom: 12 }}>
        <div
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'flex-end',
            gap: '12px 16px',
            width: '100%',
          }}
        >
          <div style={{ flex: '1 1 200px', minWidth: 180, maxWidth: 300 }}>
            <div style={{ marginTop: 4 }}>
              <Select
                mode="multiple"
                allowClear
                placeholder="按省份"
                style={{ width: '100%' }}
                options={provinceOptions.map((p) => ({ label: p, value: p }))}
                value={provinceFilter}
                onChange={setProvinceFilter}
                disabled={!provinceOptions.length}
              />
            </div>
          </div>
          <div style={{ flex: '1 1 200px', minWidth: 180, maxWidth: 300 }}>
            <div style={{ marginTop: 4 }}>
              <Select
                mode="multiple"
                allowClear
                placeholder="按移民类型"
                style={{ width: '100%' }}
                options={migrationOptions.map((m) => ({ label: m, value: m }))}
                value={migrationFilter}
                onChange={setMigrationFilter}
                disabled={!migrationOptions.length}
              />
            </div>
          </div>
          <div style={{ flex: '1 1 200px', minWidth: 180, maxWidth: 300 }}>
            <div style={{ marginTop: 4 }}>
              <Select
                mode="multiple"
                allowClear
                placeholder="按个案"
                style={{ width: '100%' }}
                showSearch
                optionFilterProp="label"
                options={caseOptions.map((c) => ({ label: c, value: c }))}
                value={caseFilter}
                onChange={setCaseFilter}
              />
            </div>
          </div>
          <div style={{ flex: '1 1 220px', minWidth: 200, maxWidth: 320 }}>
            <div style={{ marginTop: 4 }}>
              <Select
                mode="multiple"
                allowClear
                placeholder="按文化标签"
                style={{ width: '100%' }}
                options={tagOptions}
                value={tagFilter}
                onChange={setTagFilter}
                optionFilterProp="label"
              />
            </div>
          </div>
          <Button
            onClick={() => {
              setProvinceFilter([])
              setMigrationFilter([])
              setCaseFilter([])
              setTagFilter([])
              setFocusCase(null)
              setAttachmentModalCase(null)
            }}
            style={{ flex: '0 0 auto' }}
          >
            重置筛选
          </Button>
          <Button
            type="primary"
            icon={<FilePdfOutlined />}
            loading={pdfExporting}
            onClick={() => setExportModalOpen(true)}
            style={{ flex: '0 0 auto' }}
          >
            打印 / 导出 PDF
          </Button>
        </div>
      </Card>

      <div ref={exportCaptureRef}>
        <Card size="small" title="建筑特征对比" loading={loading} style={{ marginBottom: 12 }}>
          <Table<ArchitectureTableRow>
            key={exportSnapshotMode ? 'architecture-export' : 'architecture-main'}
            className="architecture-feature-table"
            size="small"
            rowKey="key"
            columns={columns}
            dataSource={filteredRows}
            pagination={
              exportSnapshotMode || filteredRows.length <= 10
                ? false
                : { pageSize: 10, showSizeChanger: false }
            }
            scroll={{ x: 1400 }}
          onRow={(record) => ({
            onClick: () => setFocusCase(record.island_case),
          })}
          rowClassName={(record) =>
            focusCase === record.island_case ? 'architecture-row-active' : ''
          }
          expandable={{
            expandedRowRender: (record) => (
              <ArchitectureExpandableRowContent
                record={record}
                buildingRows={buildingRows}
                onRefreshCases={refetchIslandCases}
                onRefreshBuilding={refreshBuilding}
              />
            ),
          }}
        />
        </Card>
      </div>

      <Modal
        title="打印 / 导出 PDF"
        open={exportModalOpen}
        onCancel={() => {
          if (!pdfExporting) setExportModalOpen(false)
        }}
        okText="导出 PDF"
        cancelText="取消"
        confirmLoading={pdfExporting}
        onOk={() => void confirmArchitectureExportPdf()}
        destroyOnHidden
        width={640}
        okButtonProps={{ disabled: filteredRows.length === 0 }}
        footer={(_, { OkBtn, CancelBtn }) => (
          <>
            <CancelBtn />
            <Button
              disabled={filteredRows.length === 0 || pdfExporting}
              onClick={() => {
                setExportModalOpen(false)
                void printArchitecturePreview()
              }}
            >
              浏览器打印预览
            </Button>
            <OkBtn />
          </>
        )}
      >
        {exportResourcesLoading ?
          <div style={{ padding: '12px 0' }}>
            <Spin size="small" />{' '}
            <Typography.Text type="secondary">正在加载外链与附件列表…</Typography.Text>
          </div>
        : allExportSelectableIds.length > 0 ?
          <Space direction="vertical" size="middle" style={{ width: '100%' }}>
            <Space wrap>
              <Button
                size="small"
                onClick={() => setSelectedResourceIds(new Set(allExportSelectableIds))}
              >
                全部勾选
              </Button>
              <Button size="small" onClick={() => setSelectedResourceIds(new Set())}>
                全部取消
              </Button>
            </Space>
            <ResourceExportPrintResourceSection
              title="图片与视频"
              icon={<PictureOutlined />}
              rows={exportMedia}
              selectedResourceIds={selectedResourceIds}
              setSelectedResourceIds={setSelectedResourceIds}
              emptyHint="暂无图片与视频"
              renderRowExtra={(r) => (
                <>
                  <Typography.Text strong>{(r.title ?? '').trim() || '（无标题）'}</Typography.Text>
                  <Typography.Text
                    type="secondary"
                    style={{ fontSize: 12, wordBreak: 'break-all', display: 'block' }}
                  >
                    {resourceAbsoluteUrl(r.url)}
                  </Typography.Text>
                </>
              )}
            />
            <ResourceExportPrintResourceSection
              title="外部链接"
              icon={<LinkOutlined />}
              rows={exportLinks}
              selectedResourceIds={selectedResourceIds}
              setSelectedResourceIds={setSelectedResourceIds}
              emptyHint="暂无外链"
              renderRowExtra={(r) => {
                const abs = resourceAbsoluteUrl(r.url)
                return (
                  <>
                    <Typography.Text strong>{(r.title ?? '').trim() || '（无标题）'}</Typography.Text>
                    <Typography.Text
                      type="secondary"
                      style={{ fontSize: 12, wordBreak: 'break-all', display: 'block' }}
                    >
                      {abs}
                    </Typography.Text>
                  </>
                )
              }}
            />
            <ResourceExportPrintResourceSection
              title="附件文档"
              icon={<FileTextOutlined />}
              rows={exportDocs}
              selectedResourceIds={selectedResourceIds}
              setSelectedResourceIds={setSelectedResourceIds}
              emptyHint="暂无附件文档"
              titleNoteRed="请用阅读器打开后打印，可选页码"
              renderRowExtra={(r) => (
                <>
                  <Typography.Text strong>{(r.title ?? '').trim() || '（无标题）'}</Typography.Text>
                  <Typography.Text
                    type="secondary"
                    style={{ fontSize: 12, wordBreak: 'break-all', display: 'block' }}
                  >
                    {resourceAbsoluteUrl(r.url)}
                  </Typography.Text>
                </>
              )}
            />
          </Space>
        : (
          <Typography.Text type="secondary" style={{ fontSize: 13 }}>
            当前筛选个案下暂无上述子类外链与附件。
          </Typography.Text>
        )}
      </Modal>

      <Modal
        title={
          attachmentModalCase ? (
            <Space direction="vertical" size={0}>
              <span>建筑文化 · 外链与附件</span>
              <Typography.Text type="secondary" style={{ fontSize: 13, fontWeight: 'normal' }}>
                {attachmentModalCase}
              </Typography.Text>
            </Space>
          ) : (
            '建筑文化 · 外链与附件'
          )
        }
        open={attachmentModalCase != null}
        onCancel={() => setAttachmentModalCase(null)}
        footer={null}
        width={640}
        destroyOnHidden
        styles={{ body: { maxHeight: 'min(78vh, 640px)', overflowY: 'auto' } }}
      >
        {attachmentModalCase ? (
          <BuildingAttachmentsPanel
            islandCase={attachmentModalCase}
            rows={[]}
            onRefresh={refreshBuilding}
            resourcesOnly
          />
        ) : null}
      </Modal>

      <div
        ref={appendixCaptureRef}
        style={{
          position: 'fixed',
          left: -14000,
          top: 0,
          width: 1120,
          boxSizing: 'border-box',
          padding: 20,
          background: '#fff',
          color: '#111',
          fontFamily: '"Microsoft YaHei", "PingFang SC", sans-serif',
          fontSize: 13,
          lineHeight: 1.45,
        }}
        aria-hidden
      >
        {appendixCaptureItems.length > 0 ?
          <>
            <div
              style={{
                fontSize: 17,
                fontWeight: 700,
                marginBottom: 12,
                borderBottom: '1px solid #eee',
                paddingBottom: 8,
              }}
            >
              外链与附件（打印所选）
            </div>
            <ResourceAppendixPdfCaptureBlock rows={appendixCaptureItems} />
          </>
        : null}
      </div>

      <style>{`
        .architecture-feature-table .ant-table-thead > tr > th,
        .architecture-feature-table .ant-table-tbody > tr > td {
          padding: 2px 4px;
          vertical-align: top;
        }
        .architecture-feature-table .ant-table-cell {
          white-space: normal !important;
          word-break: break-word;
          overflow-wrap: anywhere;
        }
        .architecture-row-active td {
          background: #e6f4ff !important;
        }
        .architecture-expand-segments-table .ant-table-thead > tr > th,
        .architecture-expand-segments-table .ant-table-tbody > tr > td {
          padding: 3px 5px;
          vertical-align: top;
        }
        .architecture-expand-segments-table .ant-table-cell {
          white-space: normal !important;
          word-break: break-word;
          overflow-wrap: anywhere;
        }
      `}</style>
    </div>
  )
}
