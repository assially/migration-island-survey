import {
  FilePdfOutlined,
  FileTextOutlined,
  LinkOutlined,
  MinusOutlined,
  PictureOutlined,
  PlusOutlined,
} from '@ant-design/icons'
import {
  Alert,
  Button,
  Card,
  Col,
  Modal,
  Popover,
  Row,
  Select,
  Space,
  Spin,
  Table,
  Tag,
  Typography,
  message,
} from 'antd'
import type { ColumnsType } from 'antd/es/table'
import ReactECharts from 'echarts-for-react'
import { flushSync } from 'react-dom'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useLocation, useSearchParams } from 'react-router-dom'
import { ArchitectureAnalysisPanel } from '../components/architecture/ArchitectureAnalysisPanel'
import { ArtAnalysisPanel } from '../components/art/ArtAnalysisPanel'
import { RitualAnalysisPanel } from '../components/ritual/RitualAnalysisPanel'
import { ReligionAnalysisPanel } from '../components/religion/ReligionAnalysisPanel'
import { LanguageAnalysisPanel } from '../components/language/LanguageAnalysisPanel'
import { triggerDownload } from '../api/exportReport'
import { CaseDietAttachmentsPanel, DietMatrixExpandedRow, FoodPhotoQuickModal } from '../components/DietCaseFoodEditor'
import { useFoodKeywords } from '../hooks/useFoodKeywords'
import { useIslandCases } from '../hooks/useIslandCases'
import { useAuthStore } from '../stores/useAuthStore'
import { CASE_NAME_KEY, MIGRATION_TYPE_KEY, type DimensionKey } from '../types/islandCase'
import { FOOD_CATEGORY_OPTIONS } from '../types/food'
import { colorForMigrationType } from '../utils/migrationTypeShadowColors'
import {
  LONGLI_CASE_DIET_IMAGE_URL,
  LONGLI_CHAOMI_IMAGE_URL,
  isLongliCaseForMatrix,
  isLongliChaomiKeyword,
} from '../utils/longliFoodMatrixLinks'
import {
  buildPrintExportPdfFromPngPages,
  captureDomToPngDataUrl,
  inlineImagesForHtml2Canvas,
} from '../utils/printExportPdf'
import { ChartsOverviewConsole } from '../components/charts/ChartsOverviewConsole'
import { BuildingAttachmentsPanel } from '../components/architecture/BuildingAttachmentsPanel'
import { ResourceAppendixPdfCaptureBlock } from '../components/export/ResourceAppendixPdfCaptureBlock'
import { ResourceExportPrintResourceSection } from '../components/export/ResourceExportPrintResourceSection'
import type { ResourceRow } from '../types/resource'
import { apiUrl } from '../utils/apiBase'
import {
  buildResourceAppendixPrintHtml,
  caseDietAttachmentToResourceRow,
  foodRowToDietExportResourceRow,
  longliCaseDietMatrixImageResourceRow,
  partitionResourcesForExportPrint,
  resourceAbsoluteUrl,
  waitForImages,
} from '../utils/resourceAppendixForPrint'

const DIET_DIM = '饮食' as const satisfies DimensionKey

/** 基础对比表：单元格内展示的食物词与命中次数 */
type FoodMatrixTag = {
  keyword: string
  hit_count: number
  foodId?: number
  photo_path?: string | null
}

type FoodMatrixRowData = {
  key: string
  island_case: string
  categoryTags: Record<string, FoodMatrixTag[]>
  /** 个案「饮食」维度原文，用于表格行展开 */
  dietNarrative: string
}

function renderFoodMatrixTags(
  tags: FoodMatrixTag[] | undefined,
  islandCase: string,
  opts?: {
    token: string | null
    onFoodTagPhoto?: (row: { id: number; keyword: string; photo_path: string | null }) => void
  },
) {
  if (!tags?.length) {
    return (
      <Typography.Text type="secondary" style={{ fontSize: 11 }}>
        —
      </Typography.Text>
    )
  }
  const token = opts?.token ?? null
  const onPhoto = opts?.onFoodTagPhoto
  return (
    <Space size={[2, 4]} wrap>
      {tags.map((t) => {
        const label = t.hit_count > 1 ? `${t.keyword}（${t.hit_count}）` : t.keyword
        const chaomi = isLongliChaomiKeyword(t.keyword, islandCase)
        const canPhoto = Boolean(token && t.foodId != null && onPhoto)
        return (
          <Tag
            key={`${t.keyword}-${t.foodId ?? ''}`}
            color="blue"
            style={{ margin: 0, fontSize: 11, lineHeight: 1.2, padding: '0 5px' }}
          >
            {chaomi ? (
              <Popover
                title="隆里 · 炒米"
                placement="rightTop"
                trigger="click"
                destroyOnHidden
                zIndex={1100}
                content={
                  <img
                    src={LONGLI_CHAOMI_IMAGE_URL}
                    alt="炒米"
                    style={{ maxWidth: 320, maxHeight: 280, display: 'block', borderRadius: 4 }}
                  />
                }
              >
                <Typography.Link style={{ fontSize: 11 }} onClick={(e) => e.stopPropagation()}>
                  {label}
                </Typography.Link>
              </Popover>
            ) : canPhoto ? (
              <Typography.Link
                style={{ fontSize: 11 }}
                onClick={(e) => {
                  e.stopPropagation()
                  onPhoto!({
                    id: t.foodId!,
                    keyword: t.keyword,
                    photo_path: t.photo_path ?? null,
                  })
                }}
              >
                {label}
              </Typography.Link>
            ) : (
              label
            )}
          </Tag>
        )
      })}
    </Space>
  )
}

function escapeHtmlForPrint(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

export function ChartsPage() {
  const radarChartRef = useRef<ReactECharts | null>(null)
  const dietTableExportRef = useRef<HTMLDivElement | null>(null)
  const [dietExportSnapshotMode, setDietExportSnapshotMode] = useState(false)
  const [radarPdfExporting, setRadarPdfExporting] = useState(false)
  const [dietExportModalOpen, setDietExportModalOpen] = useState(false)
  const dietAppendixCaptureRef = useRef<HTMLDivElement | null>(null)
  const [dietAppendixCaptureItems, setDietAppendixCaptureItems] = useState<ResourceRow[]>([])
  const [dietExportModalResources, setDietExportModalResources] = useState<ResourceRow[]>([])
  const [dietExportResourcesLoading, setDietExportResourcesLoading] = useState(false)
  const [dietExportSelectedResourceIds, setDietExportSelectedResourceIds] = useState<Set<number>>(
    () => new Set(),
  )
  const dietExportResourceCasesKeyRef = useRef('')
  const { data, loading, error, refetch: refetchCases } = useIslandCases()
  const token = useAuthStore((s) => s.token)
  const location = useLocation()
  const [searchParams] = useSearchParams()
  const caseFromUrl = searchParams.get('case')?.trim() ?? ''
  const chartsTabKey =
    location.pathname === '/charts/diet'
      ? 'diet'
      : location.pathname === '/charts/architecture'
        ? 'architecture'
        : location.pathname === '/charts/language'
          ? 'language'
          : location.pathname === '/charts/ritual'
            ? 'ritual'
            : location.pathname === '/charts/religion'
              ? 'religion'
              : location.pathname === '/charts/art'
                ? 'art'
                : 'overview'
  const chartsPageTitle =
    chartsTabKey === 'overview'
      ? '综合概览'
      : chartsTabKey === 'architecture'
        ? '建筑'
        : chartsTabKey === 'language'
          ? '语言'
          : chartsTabKey === 'ritual'
            ? '人生仪礼'
            : chartsTabKey === 'religion'
              ? '宗教信仰'
              : chartsTabKey === 'art'
                ? '艺术文化'
                : '饮食'
  const dietTabActive = chartsTabKey === 'diet'
  const [foodFilterCases, setFoodFilterCases] = useState<string[]>([])
  const [foodFilterCategories, setFoodFilterCategories] = useState<string[]>([])
  const [foodFilterKeywords, setFoodFilterKeywords] = useState<string[]>([])
  const { data: foodPayload, loading: foodLoading, error: foodError, refetch: refetchFood } =
    useFoodKeywords(dietTabActive)

  useEffect(() => {
    if (chartsTabKey !== 'diet' || !caseFromUrl) return
    setFoodFilterCases([caseFromUrl])
  }, [chartsTabKey, caseFromUrl])
  const [tagPhotoRow, setTagPhotoRow] = useState<{
    id: number
    keyword: string
    photo_path: string | null
  } | null>(null)
  const [dietAttachmentModalCase, setDietAttachmentModalCase] = useState<string | null>(null)

  const openDietAttachmentModal = useCallback((caseName: string) => {
    setDietAttachmentModalCase(caseName)
  }, [])

  const refreshDietData = () => {
    refetchCases()
    refetchFood()
  }

  const foodKeywordOptions = useMemo(() => {
    if (!foodPayload?.rows.length) return []
    const set = new Set<string>()
    for (const r of foodPayload.rows) {
      if (r.keyword?.trim()) set.add(r.keyword.trim())
    }
    return [...set].sort((a, b) => a.localeCompare(b, 'zh-Hans-CN'))
  }, [foodPayload?.rows])

  const filteredFoodRows = useMemo(() => {
    if (!foodPayload?.rows.length) return []
    return foodPayload.rows.filter((r) => {
      if (foodFilterCases.length && !foodFilterCases.includes(r.island_case)) return false
      if (foodFilterCategories.length && !foodFilterCategories.includes(r.category)) return false
      if (foodFilterKeywords.length && !foodFilterKeywords.includes(r.keyword)) return false
      return true
    })
  }, [foodPayload?.rows, foodFilterCases, foodFilterCategories, foodFilterKeywords])

  /** 矩阵/雷达的列或轴：未选类型时展示全部，多选时仅展示所选（顺序与库表一致） */
  const activeFoodCategories = useMemo(() => {
    const base = foodPayload?.categories ?? [...FOOD_CATEGORY_OPTIONS]
    if (!foodFilterCategories.length) return base
    const set = new Set(foodFilterCategories)
    return base.filter((c) => set.has(c))
  }, [foodPayload?.categories, foodFilterCategories])

  const foodCaseOptions = useMemo(() => {
    const names = (data?.cases ?? []).map((c) => c[CASE_NAME_KEY]).filter(Boolean)
    return [...new Set(names)].sort((a, b) => a.localeCompare(b, 'zh-Hans-CN'))
  }, [data?.cases])

  const hasFoodFilters =
    foodFilterCases.length > 0 || foodFilterCategories.length > 0 || foodFilterKeywords.length > 0

  /** 与建筑子模块导出说明一致：按控件顺序拼接 */
  const dietExportFilterDescription = useMemo(() => {
    const parts: string[] = []
    if (foodFilterCases.length) parts.push(`个案：${foodFilterCases.join('、')}`)
    if (foodFilterCategories.length) parts.push(`饮食类型：${foodFilterCategories.join('、')}`)
    if (foodFilterKeywords.length) parts.push(`食物关键词：${foodFilterKeywords.join('、')}`)
    return parts.length ? parts.join('；') : '筛选项：全部（未限制）'
  }, [foodFilterCases, foodFilterCategories, foodFilterKeywords])

  const dietTextByCaseName = useMemo(() => {
    const m = new Map<string, string>()
    for (const c of data?.cases ?? []) {
      const name = c[CASE_NAME_KEY]
      if (!name) continue
      m.set(name, typeof c[DIET_DIM] === 'string' ? c[DIET_DIM] : '')
    }
    return m
  }, [data?.cases])

  const foodMatrixColumns = useMemo(() => {
    const cats = activeFoodCategories
    const base: ColumnsType<FoodMatrixRowData> = [
      {
        title: '个案',
        dataIndex: 'island_case',
        fixed: 'left',
        width: 148,
        ellipsis: true,
        render: (text: string) => (
          <Typography.Link
            onClick={(e) => {
              e.stopPropagation()
              openDietAttachmentModal(text)
            }}
          >
            {text}
          </Typography.Link>
        ),
      },
      ...cats.map((c) => ({
        title: c,
        key: `cat-${c}`,
        width: 200,
        align: 'left' as const,
        render: (_: unknown, record: FoodMatrixRowData) =>
          renderFoodMatrixTags(record.categoryTags[c], record.island_case, {
            token,
            onFoodTagPhoto: (row) => setTagPhotoRow(row),
          }),
      })),
    ]
    return base
  }, [activeFoodCategories, token, openDietAttachmentModal])

  const foodMatrixDataSource = useMemo((): FoodMatrixRowData[] => {
    if (!filteredFoodRows.length || !activeFoodCategories.length) return []
    const cats = activeFoodCategories
    const names = [...new Set(filteredFoodRows.map((r) => r.island_case))].sort((a, b) =>
      a.localeCompare(b, 'zh-Hans-CN'),
    )
    return names.map((name) => {
      const categoryTags: Record<string, FoodMatrixTag[]> = {}
      for (const cat of cats) {
        const byKw = new Map<
          string,
          { hit_count: number; foodId?: number; photo_path: string | null | undefined }
        >()
        for (const r of filteredFoodRows) {
          if (r.island_case !== name || r.category !== cat) continue
          const prev = byKw.get(r.keyword)
          if (!prev) {
            byKw.set(r.keyword, {
              hit_count: r.hit_count,
              foodId: r.id,
              photo_path: r.photo_path,
            })
          } else {
            prev.hit_count += r.hit_count
            if (prev.foodId == null && r.id != null) prev.foodId = r.id
            if (!prev.photo_path && r.photo_path) prev.photo_path = r.photo_path
          }
        }
        const tags: FoodMatrixTag[] = [...byKw.entries()]
          .map(([keyword, v]) => ({
            keyword,
            hit_count: v.hit_count,
            foodId: v.foodId,
            photo_path: v.photo_path ?? null,
          }))
          .sort((a, b) => b.hit_count - a.hit_count || a.keyword.localeCompare(b.keyword, 'zh-Hans-CN'))
        categoryTags[cat] = tags
      }
      return {
        key: name,
        island_case: name,
        categoryTags,
        dietNarrative: dietTextByCaseName.get(name) ?? '',
      }
    })
  }, [filteredFoodRows, activeFoodCategories, dietTextByCaseName])

  const foodRadarByMigrationOption = useMemo(() => {
    if (!filteredFoodRows.length || !data?.cases.length || !activeFoodCategories.length) return null
    const caseType = new Map<string, string>()
    for (const c of data.cases) {
      caseType.set(c[CASE_NAME_KEY], (c[MIGRATION_TYPE_KEY] ?? '未标注').trim() || '未标注')
    }
    const cats = activeFoodCategories
    const agg = new Map<string, number[]>()
    for (const r of filteredFoodRows) {
      const mt = caseType.get(r.island_case) ?? '未标注'
      if (!agg.has(mt)) agg.set(mt, cats.map(() => 0))
      const idx = cats.indexOf(r.category)
      if (idx >= 0) {
        const arr = agg.get(mt)!
        arr[idx] += r.hit_count
      }
    }
    let maxVal = 1
    for (const arr of agg.values()) {
      for (const v of arr) if (v > maxVal) maxVal = v
    }
    const indicators = cats.map((c) => ({ name: c, max: maxVal * 1.08 }))
    const caseNamesByMigration = new Map<string, Set<string>>()
    for (const r of filteredFoodRows) {
      const mt = caseType.get(r.island_case) ?? '未标注'
      if (!caseNamesByMigration.has(mt)) caseNamesByMigration.set(mt, new Set())
      caseNamesByMigration.get(mt)!.add(r.island_case)
    }
    const seriesData = [...agg.entries()]
      .sort((a, b) => a[0].localeCompare(b[0], 'zh-Hans-CN'))
      .map(([mt, values]) => ({
        value: values,
        name: mt,
        areaStyle: { opacity: 0.12 },
        lineStyle: { width: 2, color: colorForMigrationType(mt) },
        itemStyle: { color: colorForMigrationType(mt) },
      }))
    return {
      title: {
        text: '饮食维度 · 多族群（移民类型）对比',
        subtext: '各轴为词表命中合计；叠合多条雷达线为不同移民类型；悬浮显示该类型下个案名',
        left: 'center',
        textStyle: { fontSize: 15 },
        subtextStyle: { fontSize: 11, color: '#666' },
      },
      tooltip: {
        trigger: 'item',
        formatter: (params: unknown) => {
          const raw = Array.isArray(params) ? params[0] : params
          const p = raw as {
            name?: string
            seriesName?: string
            value?: number[]
            marker?: string
          }
          // 雷达图 data 项的 name 在 params.name；seriesName 常为系列名而非移民类型
          const mt = (p.name ?? p.seriesName ?? '').trim()
          const vals = Array.isArray(p.value) ? p.value : []
          const marker = p.marker ?? ''
          const dimLines = cats.map((c, i) => `${c}：${vals[i] ?? 0}`)
          const set = caseNamesByMigration.get(mt)
          const caseLine =
            set && set.size > 0
              ? `<br/>个案名：${[...set].sort((a, b) => a.localeCompare(b, 'zh-Hans-CN')).join('、')}`
              : ''
          return `${marker}${mt}<br/>${dimLines.join('<br/>')}${caseLine}`
        },
      },
      legend: {
        bottom: 8,
        type: 'scroll',
        data: seriesData.map((s) => s.name),
      },
      radar: {
        indicator: indicators,
        center: ['50%', '48%'],
        radius: '58%',
      },
      series: [{ type: 'radar', data: seriesData, emphasis: { focus: 'series' } }],
    }
  }, [filteredFoodRows, activeFoodCategories, data?.cases])

  const dietCanExportPrint = useMemo(
    () => Boolean(foodPayload?.rows.length && filteredFoodRows.length > 0),
    [foodPayload?.rows.length, filteredFoodRows.length],
  )

  const dietExportCasesKey = useMemo(
    () => [...new Set(filteredFoodRows.map((r) => r.island_case))].sort().join('\0'),
    [filteredFoodRows],
  )

  useEffect(() => {
    if (!dietExportModalOpen) {
      dietExportResourceCasesKeyRef.current = ''
      return
    }
    const cases = [...new Set(filteredFoodRows.map((r) => r.island_case))].sort((a, b) =>
      a.localeCompare(b, 'zh-Hans-CN'),
    )
    /** 个案集合 + 当前筛选内食品配图签名，用于附件列表变化时恢复「默认全选」 */
    const appendixKey = [
      cases.join('\0'),
      filteredFoodRows.map((r) => `${r.id}:${(r.photo_path ?? '').trim()}`).sort().join('|'),
    ].join('\x1e')
    let cancelled = false
    ;(async () => {
      setDietExportResourcesLoading(true)
      const merged = new Map<number, ResourceRow>()
      try {
        await Promise.all(
          cases.map(async (island_case) => {
            const q = new URLSearchParams({ island_case, subcategory: DIET_DIM })
            try {
              const [resRes, attachRes] = await Promise.all([
                fetch(apiUrl(`/api/resources?${q}`)),
                fetch(
                  apiUrl(
                    `/api/case-diet-attachments?island_case=${encodeURIComponent(island_case)}`,
                  ),
                ),
              ])
              const j = (await resRes.json()) as { rows?: ResourceRow[] }
              for (const row of Array.isArray(j.rows) ? j.rows : []) {
                merged.set(row.id, row)
              }
              if (attachRes.ok) {
                const aj = (await attachRes.json()) as {
                  attachments?: {
                    id: number
                    island_case: string
                    kind: string
                    title: string | null
                    url: string
                  }[]
                }
                for (const a of Array.isArray(aj.attachments) ? aj.attachments : []) {
                  const row = caseDietAttachmentToResourceRow(a)
                  merged.set(row.id, row)
                }
              }
            } catch {
              /* ignore */
            }
            const ll = longliCaseDietMatrixImageResourceRow(island_case)
            if (ll) merged.set(ll.id, ll)
          }),
        )
        for (const fr of filteredFoodRows) {
          const row = foodRowToDietExportResourceRow(fr)
          if (row) merged.set(row.id, row)
        }
      } finally {
        if (cancelled) {
          setDietExportResourcesLoading(false)
          return
        }
        const list = [...merged.values()].sort((a, b) => {
          const c = a.island_case.localeCompare(b.island_case, 'zh-Hans-CN')
          if (c !== 0) return c
          return a.id - b.id
        })
        setDietExportModalResources(list)
        setDietExportResourcesLoading(false)
        if (dietExportResourceCasesKeyRef.current !== appendixKey) {
          dietExportResourceCasesKeyRef.current = appendixKey
          const selectable = list.filter(
            (r) => r.resource_type === 'link' || r.resource_type === 'file',
          )
          setDietExportSelectedResourceIds(new Set(selectable.map((r) => r.id)))
        }
      }
    })()
    return () => {
      cancelled = true
    }
  }, [dietExportModalOpen, dietExportCasesKey, filteredFoodRows])

  const dietExportResourcesPartitioned = useMemo(
    () => partitionResourcesForExportPrint(dietExportModalResources),
    [dietExportModalResources],
  )
  const { media: dietExportMedia, links: dietExportLinks, docs: dietExportDocs } =
    dietExportResourcesPartitioned

  const dietSelectedAppendixResources = useMemo(() => {
    const { media, links, docs } = dietExportResourcesPartitioned
    const pick = (rows: ResourceRow[]) => rows.filter((r) => dietExportSelectedResourceIds.has(r.id))
    return [...pick(media), ...pick(links), ...pick(docs)]
  }, [dietExportResourcesPartitioned, dietExportSelectedResourceIds])

  const allDietExportSelectableIds = useMemo(
    () => [...dietExportMedia, ...dietExportLinks, ...dietExportDocs].map((r) => r.id),
    [dietExportMedia, dietExportLinks, dietExportDocs],
  )

  const captureDietTableAndRadarOnly = useCallback(async (): Promise<string[]> => {
    const el = dietTableExportRef.current
    if (!el) throw new Error('表格区域未就绪')
    flushSync(() => setDietExportSnapshotMode(true))
    await new Promise<void>((r) => setTimeout(r, 360))
    try {
      await inlineImagesForHtml2Canvas(el)
      await new Promise<void>((r) => setTimeout(r, 120))
      const tablePng = await captureDomToPngDataUrl(el)
      const out: string[] = [tablePng]
      const chart = radarChartRef.current?.getEchartsInstance?.()
      if (chart) {
        try {
          out.push(
            chart.getDataURL({
              type: 'png',
              pixelRatio: 2,
              backgroundColor: '#fff',
            }),
          )
        } catch {
          /* ignore */
        }
      }
      return out
    } finally {
      flushSync(() => setDietExportSnapshotMode(false))
    }
  }, [])

  const runDietExportCapture = useCallback(
    async (appendixRows: ResourceRow[]): Promise<string[]> => {
      const base = await captureDietTableAndRadarOnly()
      const appendix = appendixRows.filter(
        (r) => r.resource_type === 'link' || r.resource_type === 'file',
      )
      if (!appendix.length) return base
      flushSync(() => setDietAppendixCaptureItems(appendix))
      await new Promise<void>((r) => setTimeout(r, 200))
      try {
        const appendixEl = dietAppendixCaptureRef.current
        if (appendixEl) {
          await inlineImagesForHtml2Canvas(appendixEl)
          await waitForImages(appendixEl)
          await new Promise<void>((r) => setTimeout(r, 120))
          const appendixPng = await captureDomToPngDataUrl(appendixEl).catch(() => null)
          if (appendixPng) return [...base, appendixPng]
        }
        return base
      } finally {
        flushSync(() => setDietAppendixCaptureItems([]))
      }
    },
    [captureDietTableAndRadarOnly],
  )

  const handleExportDietPdf = useCallback(async () => {
    if (!dietCanExportPrint) {
      message.warning('当前筛选下无数据可导出')
      return
    }
    setRadarPdfExporting(true)
    try {
      const pages = await runDietExportCapture(dietSelectedAppendixResources)
      if (!pages.length || !pages[0]) throw new Error('截图为空，请重试')
      const n = pages.length
      const docTitle =
        n >= 3
          ? '文化要素对比 · 个案×饮食库、饮食雷达与所选外链附件'
          : n === 2
            ? '文化要素对比 · 个案×饮食库与饮食雷达'
            : '文化要素对比 · 个案×饮食库'
      const blob = await buildPrintExportPdfFromPngPages(pages, docTitle)
      const fname = `饮食对比-${new Date().toISOString().slice(0, 10)}.pdf`
      triggerDownload(blob, fname)
      message.success('已导出 PDF')
      setDietExportModalOpen(false)
    } catch (e) {
      message.error(e instanceof Error ? e.message : '导出失败')
    } finally {
      setRadarPdfExporting(false)
    }
  }, [dietCanExportPrint, dietSelectedAppendixResources, runDietExportCapture])

  const printDietFullPreview = useCallback(async () => {
    if (!dietCanExportPrint) {
      message.warning('当前筛选下无数据可打印')
      return
    }
    setDietExportModalOpen(false)
    let pages: string[] = []
    try {
      pages = await runDietExportCapture(dietSelectedAppendixResources)
    } catch {
      message.error('生成预览失败')
      return
    }
    if (!pages[0]) {
      message.error('表格截图为空')
      return
    }
    const appendixHtml = buildResourceAppendixPrintHtml(dietSelectedAppendixResources)
    const win = window.open('', '_blank')
    if (!win) return
    const now = new Date().toLocaleString('zh-CN', { hour12: false })
    const meta = escapeHtmlForPrint(dietExportFilterDescription)
    const tableShot = pages[0]
    const radarShot = pages[1]
    const appendixShot = pages[2]
    const radarBlock =
      radarShot ?
        `<section class="panel"><h3 class="panel-title">饮食维度 · 多族群（移民类型）对比</h3><img class="shot" src="${radarShot}" alt="饮食雷达" /></section>`
      : ''
    const appendixImgBlock =
      appendixShot ?
        `<section class="panel"><h3 class="panel-title">所选外链、附件与配图（截图页）</h3><img class="shot" src="${appendixShot}" alt="外链附件配图" /></section>`
      : ''
    const appendixDetailBlock =
      appendixHtml ?
        `<section class="panel"><h3 class="panel-title">所选外链、附件与配图（明细）</h3>${appendixHtml}</section>`
      : ''
    win.document.write(`
      <!doctype html>
      <html lang="zh-CN">
      <head>
        <meta charset="UTF-8" />
        <title>饮食对比打印</title>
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
        <div class="title">个案 × 饮食库与雷达</div>
        <div class="meta">${meta} ｜ 导出时间：${escapeHtmlForPrint(now)}</div>
        <section class="panel">
          <h3 class="panel-title">个案 × 饮食库</h3>
          <img class="shot" src="${tableShot}" alt="饮食矩阵" />
        </section>
        ${radarBlock}
        ${appendixImgBlock}
        ${appendixDetailBlock}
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
      img.addEventListener('load', done)
      img.addEventListener('error', done)
    }
  }, [
    dietCanExportPrint,
    dietExportFilterDescription,
    dietSelectedAppendixResources,
    runDietExportCapture,
  ])

  return (
    <div>
      <Typography.Title level={4} style={{ marginTop: 0 }}>
        {chartsPageTitle}
      </Typography.Title>
      {error ? (
        <Alert type="error" message={error.message} showIcon />
      ) : chartsTabKey === 'overview' ? (
        <ChartsOverviewConsole loading={loading} cases={data?.cases} />
      ) : chartsTabKey === 'architecture' ? (
        <ArchitectureAnalysisPanel />
      ) : chartsTabKey === 'language' ? (
        <LanguageAnalysisPanel />
      ) : chartsTabKey === 'ritual' ? (
        <RitualAnalysisPanel />
      ) : chartsTabKey === 'religion' ? (
        <ReligionAnalysisPanel />
      ) : chartsTabKey === 'art' ? (
        <ArtAnalysisPanel />
      ) : (
        <Row gutter={[16, 16]}>
          <Col span={24}>
            {foodError ? (
              <Alert type="warning" showIcon message={foodError.message} />
            ) : null}
            <Card
              loading={foodLoading}
              size="small"
              style={{ marginTop: foodError ? 12 : 0, marginBottom: 12 }}
            >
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
                      placeholder="按个案"
                      style={{ width: '100%' }}
                      maxTagCount="responsive"
                      showSearch
                      optionFilterProp="label"
                      value={foodFilterCases}
                      onChange={(v) => setFoodFilterCases(v)}
                      options={foodCaseOptions.map((n) => ({ label: n, value: n }))}
                      disabled={!foodCaseOptions.length}
                    />
                  </div>
                </div>
                <div style={{ flex: '1 1 200px', minWidth: 180, maxWidth: 300 }}>
                  <div style={{ marginTop: 4 }}>
                    <Select
                      mode="multiple"
                      allowClear
                      placeholder="按饮食类型"
                      style={{ width: '100%' }}
                      maxTagCount="responsive"
                      value={foodFilterCategories}
                      onChange={(v) => setFoodFilterCategories(v)}
                      options={[...FOOD_CATEGORY_OPTIONS].map((c) => ({ label: c, value: c }))}
                    />
                  </div>
                </div>
                <div style={{ flex: '1 1 220px', minWidth: 200, maxWidth: 320 }}>
                  <div style={{ marginTop: 4 }}>
                    <Select
                      mode="multiple"
                      allowClear
                      showSearch
                      placeholder="按食物关键词"
                      style={{ width: '100%' }}
                      maxTagCount="responsive"
                      value={foodFilterKeywords}
                      onChange={(v) => setFoodFilterKeywords(v)}
                      options={foodKeywordOptions.map((k) => ({ label: k, value: k }))}
                      optionFilterProp="label"
                      filterOption={(input, option) => {
                        const label = (option?.label ?? '').toString()
                        const q = input.trim()
                        if (!q) return true
                        return label.includes(q)
                      }}
                      disabled={!foodKeywordOptions.length}
                    />
                  </div>
                </div>
                <Button
                  onClick={() => {
                    setFoodFilterCases([])
                    setFoodFilterCategories([])
                    setFoodFilterKeywords([])
                  }}
                  style={{ flex: '0 0 auto' }}
                >
                  重置筛选
                </Button>
                <Button
                  type="primary"
                  icon={<FilePdfOutlined />}
                  onClick={() => setDietExportModalOpen(true)}
                  style={{ flex: '0 0 auto' }}
                >
                  打印 / 导出 PDF
                </Button>
              </div>
            </Card>
            <Card loading={foodLoading} size="small" title="个案 × 饮食库">
              {foodPayload && !foodPayload.rows.length ? (
                <Typography.Paragraph type="secondary" style={{ marginBottom: 0 }}>
                  暂无关键词数据。请在 MySQL 中执行 <Typography.Text code>sql/food.sql</Typography.Text>{' '}
                  建表后运行 <Typography.Text code>npm run sync:food</Typography.Text> 从个案饮食文本写入；
                  或在 .env 中设置 <Typography.Text code>SYNC_FOOD_ON_BOOT=1</Typography.Text> 随 API 启动同步。
                </Typography.Paragraph>
              ) : null}
              {foodPayload?.rows.length && filteredFoodRows.length > 0 ? (
                <>
                  <div
                    ref={dietTableExportRef}
                    style={{
                      background: '#fff',
                      padding: dietExportSnapshotMode ? '8px 4px 4px' : undefined,
                    }}
                  >
                    {dietExportSnapshotMode ? (
                      <div
                        style={{
                          fontWeight: 600,
                          fontSize: 16,
                          marginBottom: 10,
                          color: 'rgba(0,0,0,0.88)',
                        }}
                      >
                        个案 × 饮食库
                      </div>
                    ) : null}
                    <Table<FoodMatrixRowData>
                      key={dietExportSnapshotMode ? 'food-matrix-export' : 'food-matrix-main'}
                      className="food-matrix-table"
                      size="small"
                      styles={{
                        header: { cell: { paddingBlock: 6, paddingInline: 8 } },
                        body: { cell: { paddingBlock: 5, paddingInline: 8 } },
                      }}
                      scroll={{
                        x: Math.max(720, 40 + 148 + activeFoodCategories.length * 200),
                      }}
                      pagination={
                        dietExportSnapshotMode || foodMatrixDataSource.length <= 8
                          ? false
                          : { pageSize: 8, showSizeChanger: false }
                      }
                      rowKey="key"
                      columns={foodMatrixColumns}
                      dataSource={foodMatrixDataSource}
                      style={{ marginBottom: 12 }}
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
                            aria-label={expanded ? '收起原文' : '展开原文'}
                          >
                            {expanded ? <MinusOutlined /> : <PlusOutlined />}
                          </button>
                        ),
                        expandedRowRender: (record) => (
                          <DietMatrixExpandedRow
                            islandCase={record.island_case}
                            dietNarrative={record.dietNarrative}
                            token={token}
                            onAfterChange={refreshDietData}
                          />
                        ),
                      }}
                    />
                  </div>
                  {token ? (
                    <FoodPhotoQuickModal
                      open={tagPhotoRow != null}
                      row={tagPhotoRow}
                      token={token}
                      onClose={() => setTagPhotoRow(null)}
                      onSaved={refreshDietData}
                    />
                  ) : null}
                  {foodRadarByMigrationOption ? (
                    <ReactECharts
                      ref={radarChartRef}
                      option={foodRadarByMigrationOption}
                      style={{ height: 400, marginBottom: 12 }}
                      notMerge
                      lazyUpdate
                    />
                  ) : null}
                </>
              ) : null}
              {foodPayload?.rows.length && !filteredFoodRows.length && hasFoodFilters ? (
                <Alert
                  type="info"
                  showIcon
                  style={{ marginBottom: 12 }}
                  message="当前筛选下无匹配记录，已隐藏矩阵与图表；请放宽或重置筛选条件。"
                />
              ) : null}
            </Card>
            <Modal
              title="打印 / 导出 PDF"
              open={dietExportModalOpen}
              onCancel={() => {
                if (!radarPdfExporting) setDietExportModalOpen(false)
              }}
              okText="导出 PDF"
              cancelText="取消"
              confirmLoading={radarPdfExporting}
              onOk={() => void handleExportDietPdf()}
              destroyOnHidden
              width={640}
              okButtonProps={{ disabled: !dietCanExportPrint }}
              footer={(_, { OkBtn, CancelBtn }) => (
                <>
                  <CancelBtn />
                  <Button
                    disabled={!dietCanExportPrint || radarPdfExporting}
                    onClick={() => {
                      void printDietFullPreview()
                    }}
                  >
                    浏览器打印预览
                  </Button>
                  <OkBtn />
                </>
              )}
            >
              <Typography.Paragraph type="secondary" style={{ marginBottom: 8 }}>
                将<strong>个案 × 饮食库</strong>矩阵、<strong>饮食雷达图</strong>，以及下方勾选的<strong>
                resources · {DIET_DIM}</strong>、<strong>个案饮食外链/上传</strong>与<strong>当前矩阵内食品配图</strong>
                （单独一页截图 + 打印预览中的文字/链接明细）一并导出。
              </Typography.Paragraph>
              {dietCanExportPrint && dietExportResourcesLoading ? (
                <div style={{ padding: '12px 0' }}>
                  <Spin size="small" />{' '}
                  <Typography.Text type="secondary">正在加载外链、附件与配图列表…</Typography.Text>
                </div>
              ) : null}
              {dietCanExportPrint && !dietExportResourcesLoading && allDietExportSelectableIds.length > 0 ? (
                <Space direction="vertical" size="middle" style={{ width: '100%', marginBottom: 12 }}>
                  <Space wrap>
                    <Button
                      size="small"
                      onClick={() => setDietExportSelectedResourceIds(new Set(allDietExportSelectableIds))}
                    >
                      全部勾选
                    </Button>
                    <Button size="small" onClick={() => setDietExportSelectedResourceIds(new Set())}>
                      全部取消
                    </Button>
                  </Space>
                  <ResourceExportPrintResourceSection
                    title="图片与视频"
                    icon={<PictureOutlined />}
                    rows={dietExportMedia}
                    selectedResourceIds={dietExportSelectedResourceIds}
                    setSelectedResourceIds={setDietExportSelectedResourceIds}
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
                    rows={dietExportLinks}
                    selectedResourceIds={dietExportSelectedResourceIds}
                    setSelectedResourceIds={setDietExportSelectedResourceIds}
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
                    rows={dietExportDocs}
                    selectedResourceIds={dietExportSelectedResourceIds}
                    setSelectedResourceIds={setDietExportSelectedResourceIds}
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
              ) : null}
              {dietCanExportPrint &&
              !dietExportResourcesLoading &&
              dietExportModalResources.length === 0 &&
              !allDietExportSelectableIds.length ?
                <Typography.Paragraph type="secondary" style={{ marginBottom: 12 }}>
                  当前矩阵个案下暂无 resources「{DIET_DIM}」、个案饮食附件及矩阵内食品配图可导出；PDF
                  与打印仅含矩阵与雷达。
                </Typography.Paragraph>
              : null}
              <Typography.Paragraph type="secondary" style={{ marginBottom: 0, fontSize: 13 }}>
                {dietExportFilterDescription}
              </Typography.Paragraph>
              {!dietCanExportPrint ? (
                <Alert
                  type="info"
                  showIcon
                  style={{ marginTop: 12 }}
                  message="当前无矩阵数据可导出。请先调整筛选或等待数据加载。"
                />
              ) : null}
            </Modal>
            <div
              ref={dietAppendixCaptureRef}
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
              {dietAppendixCaptureItems.length > 0 ?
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
                    外链、附件与配图（打印所选）
                  </div>
                  <ResourceAppendixPdfCaptureBlock rows={dietAppendixCaptureItems} />
                </>
              : null}
            </div>
            <Modal
              title={
                dietAttachmentModalCase ? (
                  <Space direction="vertical" size={0}>
                    <span>饮食 · 外链与附件</span>
                    <Typography.Text type="secondary" style={{ fontSize: 13, fontWeight: 'normal' }}>
                      {dietAttachmentModalCase}
                    </Typography.Text>
                  </Space>
                ) : (
                  '饮食 · 外链与附件'
                )
              }
              open={dietAttachmentModalCase != null}
              onCancel={() => setDietAttachmentModalCase(null)}
              footer={null}
              width={560}
              destroyOnHidden
              styles={{ body: { maxHeight: 'min(72vh, 560px)', overflowY: 'auto' } }}
            >
              {dietAttachmentModalCase ? (
                <Space direction="vertical" size="middle" style={{ width: '100%' }}>
                  <BuildingAttachmentsPanel
                    islandCase={dietAttachmentModalCase}
                    rows={[]}
                    onRefresh={() => {}}
                    resourcesOnly
                    cultureSubcategory={DIET_DIM}
                  />
                  {isLongliCaseForMatrix(dietAttachmentModalCase) ? (
                    <div>
                      <Typography.Text
                        type="secondary"
                        style={{ fontSize: 12, display: 'block', marginBottom: 6 }}
                      >
                        隆里汉族移民 · 饮食配图
                      </Typography.Text>
                      <img
                        src={LONGLI_CASE_DIET_IMAGE_URL}
                        alt="饮食"
                        style={{ maxWidth: 320, maxHeight: 280, display: 'block', borderRadius: 4 }}
                      />
                    </div>
                  ) : null}
                  <CaseDietAttachmentsPanel islandCase={dietAttachmentModalCase} token={token} />
                </Space>
              ) : null}
            </Modal>
          </Col>
        </Row>
      )}
    </div>
  )
}
