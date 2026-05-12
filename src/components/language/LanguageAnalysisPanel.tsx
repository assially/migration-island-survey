import { Alert, Card, Modal, Segmented, Select, Space, Table, Tabs, Tag, Typography } from 'antd'
import type { ColumnsType } from 'antd/es/table'
import ReactECharts from 'echarts-for-react'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { useIslandCases } from '../../hooks/useIslandCases'
import {
  aggregateTermFrequency,
  analyzeAllLanguageCases,
  buildSimilarityMatrix,
  dialectTagCounts,
  type LanguageCaseAnalysis,
} from '../../utils/languageFeatureAnalysis'
import { colorForMigrationType } from '../../utils/migrationTypeShadowColors'
import { BuildingAttachmentsPanel } from '../architecture/BuildingAttachmentsPanel'

const DIALECT_CULTURE_RESOURCE_SUB = '方言文化'

export function LanguageAnalysisPanel() {
  const { data, loading, error } = useIslandCases()
  const [searchParams] = useSearchParams()
  const caseFromUrl = searchParams.get('case')?.trim() ?? ''

  const analyses = useMemo(
    () => (data?.cases?.length ? analyzeAllLanguageCases(data.cases) : []),
    [data?.cases],
  )

  const [dialectFilterMode, setDialectFilterMode] = useState<'case' | 'dialect'>('case')
  const [dialectFilterCase, setDialectFilterCase] = useState<string | undefined>()
  const [dialectFilterTag, setDialectFilterTag] = useState<string | undefined>()
  const [attachmentModalCase, setAttachmentModalCase] = useState<string | null>(null)

  const openAttachmentModal = useCallback((caseName: string) => {
    setAttachmentModalCase(caseName)
  }, [])

  useEffect(() => {
    if (!caseFromUrl) return
    setDialectFilterMode('case')
    setDialectFilterCase(caseFromUrl)
  }, [caseFromUrl])

  const dialectCaseOptions = useMemo(
    () =>
      [...analyses.map((a) => a.caseName)].sort((a, b) =>
        a.localeCompare(b, 'zh-Hans-CN'),
      ),
    [analyses],
  )

  const dialectTagOptions = useMemo(
    () => dialectTagCounts(analyses).map((d) => d.tag),
    [analyses],
  )

  const filteredDialectAnalyses = useMemo(() => {
    if (dialectFilterMode === 'case') {
      if (!dialectFilterCase) return analyses
      return analyses.filter((a) => a.caseName === dialectFilterCase)
    }
    if (!dialectFilterTag) return analyses
    return analyses.filter((a) => a.dialect.tags.some((t) => t.tag === dialectFilterTag))
  }, [analyses, dialectFilterMode, dialectFilterCase, dialectFilterTag])

  const dialectDist = useMemo(
    () => dialectTagCounts(filteredDialectAnalyses),
    [filteredDialectAnalyses],
  )
  const globalTerms = useMemo(() => aggregateTermFrequency(analyses).slice(0, 40), [analyses])

  const { heatmapOption, matrixTooLarge } = useMemo(() => {
    const n = analyses.length
    if (n === 0) return { heatmapOption: null, matrixTooLarge: false }
    const maxHeatmap = 16
    const matrixTooLarge = n > maxHeatmap
    const subset = matrixTooLarge ? analyses.slice(0, maxHeatmap) : analyses
    const { names, matrix } = buildSimilarityMatrix(subset)
    const heatData: [number, number, number][] = []
    for (let i = 0; i < names.length; i++) {
      for (let j = 0; j < names.length; j++) {
        heatData.push([j, i, Number(matrix[i][j].toFixed(4))])
      }
    }
    const h = Math.min(520, 120 + names.length * 26)
    const option = {
      title: {
        text: matrixTooLarge
          ? `个案间文本相似度（字二元组 Jaccard，前 ${maxHeatmap} 例）`
          : '个案间文本相似度（字二元组 Jaccard）',
        left: 'center',
        textStyle: { fontSize: 13 },
      },
      tooltip: {
        position: 'top' as const,
        formatter: (p: { data: [number, number, number] }) => {
          const [xIdx, yIdx, v] = p.data
          return `${names[yIdx]} × ${names[xIdx]}<br/>相似度：${(v * 100).toFixed(1)}%`
        },
      },
      grid: { left: 100, right: 48, top: 56, bottom: 72 },
      xAxis: {
        type: 'category' as const,
        data: names,
        splitArea: { show: true },
        axisLabel: { rotate: 42, fontSize: 10, interval: 0 },
      },
      yAxis: {
        type: 'category' as const,
        data: names,
        splitArea: { show: true },
        axisLabel: { fontSize: 10, width: 96, overflow: 'truncate' },
      },
      visualMap: {
        min: 0,
        max: 1,
        calculable: true,
        orient: 'horizontal' as const,
        left: 'center',
        bottom: 8,
        precision: 2,
        inRange: { color: ['#f0f5ff', '#1677ff', '#10239e'] },
      },
      series: [
        {
          name: '相似度',
          type: 'heatmap' as const,
          data: heatData,
          label: {
            show: names.length <= 10,
            fontSize: 9,
            formatter: (obj: { data: [number, number, number] }) => {
              const v = obj.data[2]
              return `${(v * 100).toFixed(0)}`
            },
          },
          emphasis: { itemStyle: { shadowBlur: 6, shadowColor: 'rgba(0,0,0,0.2)' } },
        },
      ],
    }
    return { heatmapOption: { option, height: h }, matrixTooLarge }
  }, [analyses])

  const dialectBarOption = useMemo(() => {
    if (!dialectDist.length) return null
    return {
      title: { text: '方言系属规则命中（个案数）', left: 'center', textStyle: { fontSize: 13 } },
      tooltip: { trigger: 'axis' as const },
      grid: { left: 12, right: 12, bottom: 8, top: 40, containLabel: true },
      xAxis: {
        type: 'category' as const,
        data: dialectDist.map((d) => d.tag),
        axisLabel: { rotate: 28, fontSize: 10, interval: 0 },
      },
      yAxis: { type: 'value' as const, name: '个案数', minInterval: 1 },
      series: [
        {
          type: 'bar' as const,
          data: dialectDist.map((d) => d.count),
          itemStyle: { color: '#722ed1' },
          barMaxWidth: 36,
        },
      ],
    }
  }, [dialectDist])

  const dialectColumns: ColumnsType<LanguageCaseAnalysis> = useMemo(
    () => [
      {
        title: '个案',
        dataIndex: 'caseName',
        key: 'caseName',
        width: 140,
        ellipsis: true,
        fixed: 'left',
        render: (v: string) => (
          <Typography.Link
            onClick={(e) => {
              e.stopPropagation()
              openAttachmentModal(v)
            }}
          >
            {v}
          </Typography.Link>
        ),
      },
      {
        title: '移民类型',
        dataIndex: 'migrationType',
        key: 'migrationType',
        width: 88,
        render: (t: string) => (
          <Tag color={colorForMigrationType(t)} style={{ margin: 0 }}>
            {t}
          </Tag>
        ),
      },
      {
        title: '推断标签',
        key: 'tags',
        render: (_, row) => (
          <Space size={[4, 4]} wrap>
            {row.dialect.tags.slice(0, 5).map((x) => (
              <Tag key={x.tag} color="purple">
                {x.tag}
              </Tag>
            ))}
            {row.dialect.tags.length === 0 ? (
              <Typography.Text type="secondary">—</Typography.Text>
            ) : null}
          </Space>
        ),
      },
      {
        title: '摘要',
        key: 'summary',
        ellipsis: true,
        render: (_, row) => (
          <Typography.Text type="secondary" style={{ fontSize: 12 }}>
            {row.dialect.summary}
          </Typography.Text>
        ),
      },
    ],
    [openAttachmentModal],
  )

  const contactColumns: ColumnsType<LanguageCaseAnalysis> = useMemo(
    () => [
      {
        title: '个案',
        dataIndex: 'caseName',
        key: 'caseName',
        width: 130,
        ellipsis: true,
        fixed: 'left',
        render: (v: string) => (
          <Typography.Link
            onClick={(e) => {
              e.stopPropagation()
              openAttachmentModal(v)
            }}
          >
            {v}
          </Typography.Link>
        ),
      },
      {
        title: '接触信号',
        key: 'signals',
        render: (_, row) => (
          <Space size={[4, 4]} wrap>
            {row.contact.signals
              .filter((s) => s.hit)
              .map((s) => (
                <Tag key={s.key} color="cyan" style={{ margin: 0 }}>
                  {s.label}
                </Tag>
              ))}
            {row.contact.signalCount === 0 ? (
              <Typography.Text type="secondary">未命中预设信号</Typography.Text>
            ) : null}
          </Space>
        ),
      },
      {
        title: '原文长度',
        dataIndex: 'textLen',
        key: 'textLen',
        width: 88,
        render: (n: number) => `${n} 字`,
      },
    ],
    [openAttachmentModal],
  )

  const pairColumns: ColumnsType<{
    key: string
    a: string
    b: string
    sim: number
  }> = useMemo(
    () => [
      {
        title: '个案 A',
        dataIndex: 'a',
        key: 'a',
        ellipsis: true,
        render: (v: string) => (
          <Typography.Link
            onClick={(e) => {
              e.stopPropagation()
              openAttachmentModal(v)
            }}
          >
            {v}
          </Typography.Link>
        ),
      },
      {
        title: '个案 B',
        dataIndex: 'b',
        key: 'b',
        ellipsis: true,
        render: (v: string) => (
          <Typography.Link
            onClick={(e) => {
              e.stopPropagation()
              openAttachmentModal(v)
            }}
          >
            {v}
          </Typography.Link>
        ),
      },
      {
        title: '相似度',
        dataIndex: 'sim',
        key: 'sim',
        width: 100,
        render: (v: number) => `${(v * 100).toFixed(1)}%`,
        sorter: (x, y) => x.sim - y.sim,
      },
    ],
    [openAttachmentModal],
  )

  const keywordCaseColumns: ColumnsType<LanguageCaseAnalysis> = useMemo(
    () => [
      {
        title: '个案',
        dataIndex: 'caseName',
        key: 'caseName',
        width: 130,
        ellipsis: true,
        render: (v: string) => (
          <Typography.Link
            onClick={(e) => {
              e.stopPropagation()
              openAttachmentModal(v)
            }}
          >
            {v}
          </Typography.Link>
        ),
      },
      {
        title: '命中词（示例）',
        key: 'terms',
        render: (_, row) => (
          <Space size={[4, 4]} wrap>
            {row.termHits.slice(0, 12).map((h) => (
              <Tag key={h.term} color="geekblue" style={{ margin: 0 }}>
                {h.term}×{h.count}
              </Tag>
            ))}
            {row.termHits.length === 0 ? '—' : null}
          </Space>
        ),
      },
    ],
    [openAttachmentModal],
  )

  const topPairs = useMemo(() => {
    const { names, matrix } = buildSimilarityMatrix(analyses)
    const pairs: { a: string; b: string; sim: number }[] = []
    for (let i = 0; i < names.length; i++) {
      for (let j = i + 1; j < names.length; j++) {
        pairs.push({ a: names[i], b: names[j], sim: matrix[i][j] })
      }
    }
    pairs.sort((x, y) => y.sim - x.sim)
    return pairs.slice(0, 24).map((p, idx) => ({ ...p, key: `${idx}` }))
  }, [analyses])

  if (error) {
    return <Alert type="error" message={error.message} showIcon />
  }

  return (
    <div>
      <Card loading={loading} size="small">
        {!loading && analyses.length === 0 ? (
          <Alert type="info" showIcon message="暂无个案或语言文本为空。" />
        ) : (
          <Tabs
            size="small"
            tabBarStyle={{ marginBottom: 12 }}
            items={[
              {
                key: 'dialect',
                label: '方言归属',
                children: (
                  <Space direction="vertical" size={12} style={{ width: '100%' }}>
                    <Space wrap align="center" size={12}>
                      <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                        筛选
                      </Typography.Text>
                      <Segmented
                        size="small"
                        value={dialectFilterMode}
                        onChange={(v) => {
                          setDialectFilterMode(v as 'case' | 'dialect')
                          setDialectFilterCase(undefined)
                          setDialectFilterTag(undefined)
                        }}
                        options={[
                          { label: '按个案', value: 'case' },
                          { label: '按方言', value: 'dialect' },
                        ]}
                      />
                      {dialectFilterMode === 'case' ? (
                        <Select
                          showSearch
                          allowClear
                          placeholder="全部个案"
                          style={{ minWidth: 220 }}
                          optionFilterProp="label"
                          options={dialectCaseOptions.map((name) => ({ label: name, value: name }))}
                          value={dialectFilterCase}
                          onChange={(v) => setDialectFilterCase(v)}
                        />
                      ) : (
                        <Select
                          showSearch
                          allowClear
                          placeholder="全部方言"
                          style={{ minWidth: 220 }}
                          optionFilterProp="label"
                          options={dialectTagOptions.map((tag) => ({ label: tag, value: tag }))}
                          value={dialectFilterTag}
                          onChange={(v) => setDialectFilterTag(v)}
                        />
                      )}
                    </Space>
                    {dialectBarOption ? (
                      <ReactECharts
                        option={dialectBarOption}
                        style={{ height: 260 }}
                        notMerge
                        lazyUpdate
                      />
                    ) : filteredDialectAnalyses.length === 0 && analyses.length > 0 ? (
                      <Alert type="info" showIcon message="当前筛选下无数据，请调整条件。" />
                    ) : null}
                    <Table<LanguageCaseAnalysis>
                      size="small"
                      rowKey="caseName"
                      columns={dialectColumns}
                      dataSource={filteredDialectAnalyses}
                      pagination={filteredDialectAnalyses.length > 8 ? { pageSize: 8 } : false}
                      scroll={{ x: 720 }}
                    />
                  </Space>
                ),
              },
              {
                key: 'contact',
                label: '语言接触',
                children: (
                  <Table<LanguageCaseAnalysis>
                    size="small"
                    rowKey="caseName"
                    columns={contactColumns}
                    dataSource={analyses}
                    pagination={analyses.length > 8 ? { pageSize: 8 } : false}
                    scroll={{ x: 640 }}
                  />
                ),
              },
              {
                key: 'similarity',
                label: '相似度',
                children: (
                  <Space direction="vertical" size={12} style={{ width: '100%' }}>
                    {heatmapOption ? (
                      <>
                        {matrixTooLarge ? (
                          <Alert
                            type="warning"
                            showIcon
                            message={`热力图仅展示前 ${16} 个个案；完整数据见下方「最相似个案对」。`}
                          />
                        ) : null}
                        <ReactECharts
                          option={heatmapOption.option}
                          style={{ height: heatmapOption.height }}
                          notMerge
                          lazyUpdate
                        />
                      </>
                    ) : null}
                    <Typography.Text strong style={{ fontSize: 13 }}>
                      最相似个案对（Top 24）
                    </Typography.Text>
                    <Table
                      size="small"
                      rowKey="key"
                      columns={pairColumns}
                      dataSource={topPairs}
                      pagination={false}
                      scroll={{ y: 280 }}
                    />
                  </Space>
                ),
              },
              {
                key: 'keywords',
                label: '关键词',
                children: (
                  <Space direction="vertical" size={12} style={{ width: '100%' }}>
                    <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                      统计预设领域词在各行文中出现次数之和（跨个案汇总）。
                    </Typography.Text>
                    <div style={{ lineHeight: 1.8 }}>
                      {globalTerms.map((t) => (
                        <Tag key={t.term} style={{ margin: '2px 4px 2px 0' }}>
                          {t.term}
                          <Typography.Text type="secondary" style={{ marginLeft: 4, fontSize: 11 }}>
                            ×{t.count}
                          </Typography.Text>
                        </Tag>
                      ))}
                      {globalTerms.length === 0 ? (
                        <Typography.Text type="secondary">无匹配领域词</Typography.Text>
                      ) : null}
                    </div>
                    <Table
                      size="small"
                      rowKey="caseName"
                      pagination={false}
                      scroll={{ y: 240 }}
                      dataSource={analyses}
                      columns={keywordCaseColumns}
                    />
                  </Space>
                ),
              },
            ]}
          />
        )}
      </Card>

      <Modal
        title={
          attachmentModalCase ? (
            <Space direction="vertical" size={0}>
              <span>方言文化 · 外链与附件</span>
              <Typography.Text type="secondary" style={{ fontSize: 13, fontWeight: 'normal' }}>
                {attachmentModalCase}
              </Typography.Text>
            </Space>
          ) : (
            '方言文化 · 外链与附件'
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
            cultureSubcategory={DIALECT_CULTURE_RESOURCE_SUB}
          />
        ) : null}
      </Modal>
    </div>
  )
}
