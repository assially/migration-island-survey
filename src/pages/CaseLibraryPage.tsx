import { PlusOutlined } from '@ant-design/icons'
import { Alert, Card, Modal, Space, Table, Tag, theme, Typography } from 'antd'
import type { ColumnsType, TableProps } from 'antd/es/table'
import type { FilterValue } from 'antd/es/table/interface'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { CaseLibraryExpandedRow } from '../components/caseLibrary/CaseLibraryExpandedRow'
import { fetchLocations } from '../api/locations'
import { useArtRows } from '../hooks/useArtRows'
import { useBuildingRows } from '../hooks/useBuildingRows'
import { useFoodKeywords } from '../hooks/useFoodKeywords'
import { useIslandCases } from '../hooks/useIslandCases'
import { useReligionRows } from '../hooks/useReligionRows'
import { useRitualRows } from '../hooks/useRitualRows'
import {
  CASE_NAME_KEY,
  HISTORY_KEY,
  MIGRATION_TYPE_KEY,
  type IslandCaseRow,
} from '../types/islandCase'
import {
  buildCaseLibraryTagsMap,
  type CaseLibraryDimensionTags,
} from '../utils/caseLibraryDimensionTags'

/** 表格「历史脉络」列：摘自主表长文，控制在十几个字内便于排版 */
function historyTeaserForCell(text: string | null | undefined, max = 22) {
  const t = (text ?? '').replace(/\s+/g, ' ').trim()
  if (!t) return '时间线'
  return t.length <= max ? t : `${t.slice(0, max)}…`
}

const CHARTS_PATH = {
  architecture: '/charts/architecture',
  diet: '/charts/diet',
  language: '/charts/language',
  ritual: '/charts/ritual',
  religion: '/charts/religion',
  art: '/charts/art',
} as const

const EMPTY_TYPE_VALUE = '__EMPTY_MIGRATION_TYPE__'
const EMPTY_LOC_VALUE = '__EMPTY_PROVINCE__'

function sortZh(a: string, b: string) {
  return a.localeCompare(b, 'zh-Hans-CN')
}

const EMPTY_DIM_TAGS: CaseLibraryDimensionTags = {
  architecture: [],
  diet: [],
  language: [],
  ritual: [],
  religion: [],
  art: [],
}

function uniqueSortedTags(
  cases: IslandCaseRow[],
  tagsByCase: Map<string, CaseLibraryDimensionTags>,
  pick: (t: CaseLibraryDimensionTags) => string[],
): { text: string; value: string }[] {
  const s = new Set<string>()
  for (const c of cases) {
    const name = c[CASE_NAME_KEY]
    if (!name) continue
    for (const x of pick(tagsByCase.get(name) ?? EMPTY_DIM_TAGS)) {
      const t = x.trim()
      if (t) s.add(t)
    }
  }
  return [...s].sort(sortZh).map((value) => ({ text: value, value }))
}

function TagLinksToChart({
  tags,
  caseName,
  path,
  color,
}: {
  tags: string[]
  caseName: string
  path: string
  color?: string
}) {
  if (!tags.length) {
    return (
      <Typography.Text type="secondary" style={{ fontSize: 12 }}>
        —
      </Typography.Text>
    )
  }
  const q = `?case=${encodeURIComponent(caseName)}`
  return (
    <Space size={[4, 4]} wrap>
      {tags.map((t) => (
        <Link key={t} to={`${path}${q}`} title={`在文化要素对比中查看「${caseName}」`}>
          <Tag color={color} style={{ margin: 0, cursor: 'pointer', fontSize: 11, lineHeight: 1.35 }}>
            {t}
          </Tag>
        </Link>
      ))}
    </Space>
  )
}

export function CaseLibraryPage() {
  const { token } = theme.useToken()
  const { data, loading, error, refetch: refetchCases } = useIslandCases()
  const { rows: buildingRows, loading: buildingLoading } = useBuildingRows()
  const { data: foodPayload, loading: foodLoading, refetch: refetchFood } = useFoodKeywords(true)
  const { rows: ritualRows, loading: ritualLoading } = useRitualRows()
  const { rows: religionRows, loading: religionLoading } = useReligionRows()
  const { rows: artRows, loading: artLoading } = useArtRows()
  const [caseTextOpen, setCaseTextOpen] = useState(false)
  const [caseTextRecord, setCaseTextRecord] = useState<IslandCaseRow | null>(null)
  const [locProvinceByCase, setLocProvinceByCase] = useState<
    Map<string, string | null>
  >(() => new Map())
  const [columnFilters, setColumnFilters] = useState<Record<string, FilterValue | null>>({})

  const cases = data?.cases ?? []

  useEffect(() => {
    let cancelled = false
    fetchLocations()
      .then((payload) => {
        if (cancelled) return
        const m = new Map<string, string | null>()
        for (const r of payload.locations ?? []) {
          m.set(r.island_case, r.province)
        }
        setLocProvinceByCase(m)
      })
      .catch(() => {
        if (!cancelled) setLocProvinceByCase(new Map())
      })
    return () => {
      cancelled = true
    }
  }, [])

  const tagsByCase = useMemo(() => {
    const cases = data?.cases ?? []
    if (!cases.length) return new Map()
    return buildCaseLibraryTagsMap(
      cases,
      buildingRows,
      foodPayload?.rows ?? [],
      ritualRows,
      religionRows,
      artRows,
    )
  }, [data?.cases, buildingRows, foodPayload?.rows, ritualRows, religionRows, artRows])

  const dimDataLoading =
    buildingLoading || foodLoading || ritualLoading || religionLoading || artLoading

  const onExpandedSave = useCallback(() => {
    refetchCases()
    refetchFood()
  }, [refetchCases, refetchFood])

  const caseTextModalName = caseTextOpen && caseTextRecord ? caseTextRecord[CASE_NAME_KEY] : null
  const caseTextRecordForModal = useMemo(() => {
    if (!caseTextModalName || !data?.cases?.length) return caseTextRecord
    return data.cases.find((r) => r[CASE_NAME_KEY] === caseTextModalName) ?? caseTextRecord
  }, [caseTextModalName, caseTextRecord, data?.cases])

  const headerFilterOptions = useMemo(() => {
    const nameOpts = [...new Set(cases.map((c) => c[CASE_NAME_KEY]).filter(Boolean))]
      .sort(sortZh)
      .map((value) => ({ text: value, value }))

    const typeSet = new Set<string>()
    for (const c of cases) {
      const t = (c[MIGRATION_TYPE_KEY] ?? '').toString().trim()
      typeSet.add(t || EMPTY_TYPE_VALUE)
    }
    const typeOpts = [...typeSet].sort(sortZh).map((value) => ({
      value,
      text: value === EMPTY_TYPE_VALUE ? '（未填）' : value,
    }))

    const locSet = new Set<string>()
    for (const c of cases) {
      const n = c[CASE_NAME_KEY]
      const raw = n ? locProvinceByCase.get(n) : null
      const label = (raw ?? '').trim()
      locSet.add(label || EMPTY_LOC_VALUE)
    }
    const locOpts = [...locSet].sort(sortZh).map((value) => ({
      value,
      text: value === EMPTY_LOC_VALUE ? '（无）' : value,
    }))

    const histSet = new Set<string>()
    for (const c of cases) {
      histSet.add(historyTeaserForCell(c[HISTORY_KEY]))
    }
    const historyOpts = [...histSet].sort(sortZh).map((value) => ({ text: value, value }))

    return {
      name: nameOpts,
      type: typeOpts,
      loc: locOpts,
      history: historyOpts,
      arch: uniqueSortedTags(cases, tagsByCase, (t) => t.architecture),
      diet: uniqueSortedTags(cases, tagsByCase, (t) => t.diet),
      lang: uniqueSortedTags(cases, tagsByCase, (t) => t.language),
      ritual: uniqueSortedTags(cases, tagsByCase, (t) => t.ritual),
      religion: uniqueSortedTags(cases, tagsByCase, (t) => t.religion),
      art: uniqueSortedTags(cases, tagsByCase, (t) => t.art),
    }
  }, [cases, locProvinceByCase, tagsByCase])

  const onTableChange = useCallback<NonNullable<TableProps<IslandCaseRow>['onChange']>>(
    (_pagination, filters) => {
      setColumnFilters(filters as Record<string, FilterValue | null>)
    },
    [],
  )

  /** 表头从左到右：名称 → 类型 → 地理 → 历史脉络紧挨；新列请插入本数组末尾（历史脉络之后）。 */
  const columns: ColumnsType<IslandCaseRow> = useMemo(
    () => [
      {
        title: '个案名称',
        dataIndex: CASE_NAME_KEY,
        key: 'name',
        width: 140,
        fixed: 'left',
        filterSearch: true,
        filters: headerFilterOptions.name,
        filteredValue: columnFilters.name ?? null,
        onFilter: (value, record) => record[CASE_NAME_KEY] === value,
        render: (v: string) => <Typography.Text strong>{v}</Typography.Text>,
      },
      {
        title: '移民类型',
        dataIndex: MIGRATION_TYPE_KEY,
        key: 'type',
        width: 100,
        filterSearch: true,
        filters: headerFilterOptions.type,
        filteredValue: columnFilters.type ?? null,
        onFilter: (value, record) => {
          const raw = (record[MIGRATION_TYPE_KEY] ?? '').toString().trim()
          return (raw || EMPTY_TYPE_VALUE) === value
        },
        render: (v: string | null | undefined) =>
          v ? <Tag color="blue">{v}</Tag> : '—',
      },
      {
        title: '地理位置',
        key: 'loc',
        width: 110,
        ellipsis: true,
        filterSearch: true,
        filters: headerFilterOptions.loc,
        filteredValue: columnFilters.loc ?? null,
        onFilter: (value, record) => {
          const name = record[CASE_NAME_KEY]
          const raw = locProvinceByCase.get(name)
          const label = (raw ?? '').trim()
          return (label || EMPTY_LOC_VALUE) === value
        },
        render: (_: unknown, record) => {
          const name = record[CASE_NAME_KEY]
          const raw = locProvinceByCase.get(name)
          const label = (raw ?? '').trim() || '—'
          const to = `/spatial?case=${encodeURIComponent(name)}`
          return (
            <Link to={to} title="在空间与地理中查看该个案">
              {label}
            </Link>
          )
        },
      },
      {
        title: '历史脉络',
        key: 'history',
        width: 128,
        ellipsis: true,
        filterSearch: true,
        filters: headerFilterOptions.history,
        filteredValue: columnFilters.history ?? null,
        onFilter: (value, record) => historyTeaserForCell(record[HISTORY_KEY]) === value,
        render: (_: unknown, record) => {
          const name = record[CASE_NAME_KEY]
          const to = `/timeline?case=${encodeURIComponent(name)}`
          return (
            <Link to={to} title="在历史脉络中查看迁徙路线">
              {historyTeaserForCell(record[HISTORY_KEY])}
            </Link>
          )
        },
      },
      {
        title: '建筑',
        key: 'dim-arch',
        width: 168,
        filterSearch: true,
        filters: headerFilterOptions.arch,
        filteredValue: columnFilters['dim-arch'] ?? null,
        onFilter: (value, record) => {
          const name = record[CASE_NAME_KEY]
          return (tagsByCase.get(name)?.architecture ?? []).includes(String(value))
        },
        render: (_: unknown, record) => {
          const name = record[CASE_NAME_KEY]
          const tags = tagsByCase.get(name)?.architecture ?? []
          return (
            <TagLinksToChart tags={tags} caseName={name} path={CHARTS_PATH.architecture} color="blue" />
          )
        },
      },
      {
        title: '饮食',
        key: 'dim-diet',
        width: 128,
        filterSearch: true,
        filters: headerFilterOptions.diet,
        filteredValue: columnFilters['dim-diet'] ?? null,
        onFilter: (value, record) => {
          const name = record[CASE_NAME_KEY]
          return (tagsByCase.get(name)?.diet ?? []).includes(String(value))
        },
        render: (_: unknown, record) => {
          const name = record[CASE_NAME_KEY]
          const tags = tagsByCase.get(name)?.diet ?? []
          return <TagLinksToChart tags={tags} caseName={name} path={CHARTS_PATH.diet} color="cyan" />
        },
      },
      {
        title: '语言',
        key: 'dim-lang',
        width: 148,
        filterSearch: true,
        filters: headerFilterOptions.lang,
        filteredValue: columnFilters['dim-lang'] ?? null,
        onFilter: (value, record) => {
          const name = record[CASE_NAME_KEY]
          return (tagsByCase.get(name)?.language ?? []).includes(String(value))
        },
        render: (_: unknown, record) => {
          const name = record[CASE_NAME_KEY]
          const tags = tagsByCase.get(name)?.language ?? []
          return (
            <TagLinksToChart tags={tags} caseName={name} path={CHARTS_PATH.language} color="geekblue" />
          )
        },
      },
      {
        title: '人生仪礼',
        key: 'dim-ritual',
        width: 168,
        filterSearch: true,
        filters: headerFilterOptions.ritual,
        filteredValue: columnFilters['dim-ritual'] ?? null,
        onFilter: (value, record) => {
          const name = record[CASE_NAME_KEY]
          return (tagsByCase.get(name)?.ritual ?? []).includes(String(value))
        },
        render: (_: unknown, record) => {
          const name = record[CASE_NAME_KEY]
          const tags = tagsByCase.get(name)?.ritual ?? []
          return (
            <TagLinksToChart tags={tags} caseName={name} path={CHARTS_PATH.ritual} color="purple" />
          )
        },
      },
      {
        title: '宗教信仰',
        key: 'dim-religion',
        width: 168,
        filterSearch: true,
        filters: headerFilterOptions.religion,
        filteredValue: columnFilters['dim-religion'] ?? null,
        onFilter: (value, record) => {
          const name = record[CASE_NAME_KEY]
          return (tagsByCase.get(name)?.religion ?? []).includes(String(value))
        },
        render: (_: unknown, record) => {
          const name = record[CASE_NAME_KEY]
          const tags = tagsByCase.get(name)?.religion ?? []
          return (
            <TagLinksToChart tags={tags} caseName={name} path={CHARTS_PATH.religion} color="magenta" />
          )
        },
      },
      {
        title: '艺术文化',
        key: 'dim-art',
        width: 148,
        filterSearch: true,
        filters: headerFilterOptions.art,
        filteredValue: columnFilters['dim-art'] ?? null,
        onFilter: (value, record) => {
          const name = record[CASE_NAME_KEY]
          return (tagsByCase.get(name)?.art ?? []).includes(String(value))
        },
        render: (_: unknown, record) => {
          const name = record[CASE_NAME_KEY]
          const tags = tagsByCase.get(name)?.art ?? []
          return <TagLinksToChart tags={tags} caseName={name} path={CHARTS_PATH.art} color="gold" />
        },
      },
    ],
    [columnFilters, headerFilterOptions, locProvinceByCase, tagsByCase],
  )

  return (
    <div>
      <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 12 }}>
        <Typography.Title level={4} style={{ marginTop: 0, marginBottom: 0 }}>
          个案库
        </Typography.Title>
      </div>
      {error ? (
        <Alert type="error" message={error.message} showIcon />
      ) : (
        <Card size="small">
          <Table<IslandCaseRow>
            rowKey={(r) => r[CASE_NAME_KEY]}
            loading={loading || dimDataLoading}
            dataSource={cases}
            columns={columns}
            pagination={false}
            onChange={onTableChange}
            locale={{ filterConfirm: '确定', filterReset: '重置' }}
            scroll={{ x: 2200 }}
            expandable={{
              columnWidth: 44,
              expandIcon: ({ record }) => (
                <button
                  type="button"
                  aria-label="打开主表原文编辑"
                  onClick={(e) => {
                    e.stopPropagation()
                    setCaseTextRecord(record)
                    setCaseTextOpen(true)
                  }}
                  style={{
                    border: 'none',
                    background: 'transparent',
                    cursor: 'pointer',
                    padding: '2px 6px',
                    lineHeight: 1,
                    color: token.colorPrimary,
                    borderRadius: 4,
                  }}
                >
                  <PlusOutlined style={{ fontSize: 15 }} />
                </button>
              ),
              expandedRowRender: () => null,
            }}
          />
          <Modal
            title={
              caseTextRecordForModal
                ? `主表原文 · ${caseTextRecordForModal[CASE_NAME_KEY]}`
                : '主表原文'
            }
            open={caseTextOpen}
            onCancel={() => {
              setCaseTextOpen(false)
              setCaseTextRecord(null)
            }}
            footer={null}
            width={680}
            centered
            destroyOnHidden
            styles={{
              body: {
                maxHeight: 'min(78vh, 720px)',
                overflowY: 'auto',
                paddingTop: 8,
              },
            }}
          >
            {caseTextRecordForModal ? (
              <CaseLibraryExpandedRow
                key={caseTextRecordForModal[CASE_NAME_KEY]}
                embedded
                record={caseTextRecordForModal}
                onSaved={onExpandedSave}
              />
            ) : null}
          </Modal>
        </Card>
      )}
    </div>
  )
}
