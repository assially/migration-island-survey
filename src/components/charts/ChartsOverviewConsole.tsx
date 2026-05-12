import {
  CoffeeOutlined,
  CommentOutlined,
  HeartOutlined,
  HomeOutlined,
  LeftOutlined,
  PictureOutlined,
  RightOutlined,
  StarOutlined,
} from '@ant-design/icons'
import { Button, Col, Row, Typography } from 'antd'
import ReactECharts from 'echarts-for-react'
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { humanitiesPrimary } from '../../theme/humanitiesMinimalTheme'
import { countByMigrationType } from '../../utils/islandCaseStats'
import { CASE_NAME_KEY, MIGRATION_TYPE_KEY, type DimensionKey } from '../../types/islandCase'
import type { IslandCaseRow } from '../../types/islandCase'

const TEXT_DIMS: DimensionKey[] = [
  '饮食',
  '建筑',
  '语言',
  '服饰',
  '人生仪礼',
  '岁时节庆',
  '艺术',
  '宗教信仰',
  '生计方式',
]

/** 与子菜单路由对应的维度入口（文化要素对比 → 各子模块） */
const ROUTED_DIMENSIONS: {
  key: DimensionKey
  path: string
  label: string
  short: string
  icon: ReactNode
}[] = [
  { key: '建筑', path: '/charts/architecture', label: '建筑文化对比', short: '建筑', icon: <HomeOutlined /> },
  { key: '饮食', path: '/charts/diet', label: '饮食矩阵与族群雷达', short: '饮食', icon: <CoffeeOutlined /> },
  { key: '语言', path: '/charts/language', label: '方言与语言特征', short: '语言', icon: <CommentOutlined /> },
  { key: '人生仪礼', path: '/charts/ritual', label: '人生仪礼分析', short: '人生仪礼', icon: <HeartOutlined /> },
  { key: '宗教信仰', path: '/charts/religion', label: '宗教信仰对比', short: '宗教信仰', icon: <StarOutlined /> },
  { key: '艺术', path: '/charts/art', label: '艺术文化归纳', short: '艺术文化', icon: <PictureOutlined /> },
]

/** 与 MainLayout Content（#f5f5f5）及 Ant 浅色组件对齐 */
const OUTER_BG = 'linear-gradient(180deg, #ffffff 0%, #fafafa 100%)'
const PANEL_BG = '#ffffff'
const ACCENT = humanitiesPrimary
const TEXT_MAIN = 'rgba(0, 0, 0, 0.88)'
const TEXT_MUTED = 'rgba(0, 0, 0, 0.45)'
const TEXT_HINT = 'rgba(0, 0, 0, 0.35)'
const BORDER = '1px solid #f0f0f0'
const SHADOW_CARD = '0 1px 2px 0 rgba(0, 0, 0, 0.03), 0 1px 6px -1px rgba(0, 0, 0, 0.02), 0 2px 4px 0 rgba(0, 0, 0, 0.02)'

const chartBase = {
  backgroundColor: 'transparent',
  textStyle: { color: TEXT_MUTED, fontSize: 11 },
}

/** 入场与数据更新动画（ECharts 6） */
const chartAnim = {
  animation: true,
  animationDuration: 1100,
  animationEasing: 'cubicOut' as const,
  animationDurationUpdate: 800,
  animationEasingUpdate: 'cubicInOut' as const,
}

function sumTextLength(cases: IslandCaseRow[], dim: DimensionKey) {
  let sum = 0
  for (const c of cases) {
    const t = c[dim]
    sum += t ? t.length : 0
  }
  return sum
}

function formatInt(n: number) {
  return n.toLocaleString('zh-Hans-CN')
}

export function ChartsOverviewConsole(props: {
  loading: boolean
  cases: IslandCaseRow[] | undefined
}) {
  const { loading, cases } = props
  const list = cases ?? []
  const listRef = useRef(list)
  listRef.current = list

  const [radarCaseIndex, setRadarCaseIndex] = useState(0)
  const [radarHold, setRadarHold] = useState(false)
  const radarSafeIndex = list.length ? radarCaseIndex % list.length : 0

  useEffect(() => {
    setRadarCaseIndex(0)
  }, [cases])

  useEffect(() => {
    if (list.length <= 1 || radarHold) return
    const id = window.setInterval(() => {
      const len = listRef.current.length
      if (len <= 1) return
      setRadarCaseIndex((i) => (i + 1) % len)
    }, 4200)
    return () => window.clearInterval(id)
  }, [list.length, radarHold])

  const kpi = useMemo(() => {
    const migrationTypes = new Set<string>()
    for (const c of list) {
      const t = (c[MIGRATION_TYPE_KEY] ?? '未标注').trim() || '未标注'
      migrationTypes.add(t)
    }
    return {
      caseCount: list.length,
      migrationTypeCount: migrationTypes.size,
    }
  }, [list])

  const dimTotals = useMemo(() => {
    const m = new Map<DimensionKey, number>()
    for (const d of TEXT_DIMS) {
      m.set(d, sumTextLength(list, d))
    }
    return m
  }, [list])

  const typeOption = useMemo(() => {
    if (!list.length) return null
    const rows = countByMigrationType(list)
    return {
      ...chartBase,
      ...chartAnim,
      title: {
        text: '移民类型分布',
        left: 'center',
        top: 8,
        textStyle: { color: TEXT_MAIN, fontSize: 14, fontWeight: 600 },
      },
      tooltip: {
        trigger: 'item',
        backgroundColor: '#ffffff',
        borderColor: '#f0f0f0',
        textStyle: { color: TEXT_MAIN, fontSize: 12 },
        extraCssText: 'box-shadow: 0 3px 12px rgba(0,0,0,0.12);',
      },
      series: [
        {
          type: 'pie',
          radius: ['38%', '62%'],
          center: ['50%', '54%'],
          animationType: 'scale' as const,
          animationTypeUpdate: 'expansion' as const,
          itemStyle: { borderColor: '#ffffff', borderWidth: 2 },
          label: { color: TEXT_MUTED, fontSize: 11 },
          emphasis: {
            scale: true,
            scaleSize: 8,
            itemStyle: {
              shadowBlur: 14,
              shadowColor: 'rgba(22, 119, 255, 0.25)',
            },
            label: { fontWeight: 600 },
          },
          data: rows.map((r, i) => ({
            name: r.type,
            value: r.count,
            itemStyle: {
              color: [humanitiesPrimary, '#52c41a', '#faad14', '#eb2f96', '#722ed1', '#13c2c2'][i % 6],
            },
          })),
        },
      ],
    }
  }, [list])

  const lengthOption = useMemo(() => {
    if (!list.length) return null
    const sums = TEXT_DIMS.map((dim) => ({ dim, sum: dimTotals.get(dim) ?? 0 }))
    return {
      ...chartBase,
      ...chartAnim,
      title: {
        text: '各主题维度记述总量（字符数合计）',
        left: 'center',
        top: 8,
        textStyle: { color: TEXT_MAIN, fontSize: 14, fontWeight: 600 },
      },
      tooltip: {
        trigger: 'axis',
        backgroundColor: '#ffffff',
        borderColor: '#f0f0f0',
        textStyle: { color: TEXT_MAIN, fontSize: 12 },
        extraCssText: 'box-shadow: 0 3px 12px rgba(0,0,0,0.12);',
        axisPointer: {
          type: 'shadow',
          shadowStyle: { color: 'rgba(22, 119, 255, 0.12)' },
        },
      },
      dataZoom: [
        {
          type: 'inside',
          xAxisIndex: 0,
          zoomOnMouseWheel: true,
          moveOnMouseMove: true,
          moveOnMouseWheel: false,
        },
      ],
      grid: { left: 52, right: 28, bottom: 88, top: 52 },
      xAxis: {
        type: 'category',
        data: sums.map((s) => s.dim),
        axisLabel: { rotate: 38, interval: 0, fontSize: 10, color: TEXT_MUTED },
        axisLine: { lineStyle: { color: 'rgba(0, 0, 0, 0.15)' } },
      },
      yAxis: {
        type: 'value',
        name: '字符',
        nameTextStyle: { color: TEXT_MUTED, fontSize: 11 },
        axisLabel: { color: TEXT_MUTED },
        splitLine: { lineStyle: { color: 'rgba(0, 0, 0, 0.06)' } },
      },
      series: [
        {
          type: 'bar',
          id: 'overview-dim-bar',
          universalTransition: true,
          data: sums.map((s) => s.sum),
          showBackground: true,
          backgroundStyle: { color: 'rgba(0, 0, 0, 0.04)', borderRadius: [4, 4, 0, 0] },
          animationDelay: (idx: number) => idx * 55,
          itemStyle: {
            color: {
              type: 'linear',
              x: 0,
              y: 0,
              x2: 0,
              y2: 1,
              colorStops: [
                { offset: 0, color: humanitiesPrimary },
                { offset: 1, color: 'rgba(22, 119, 255, 0.35)' },
              ],
            },
            borderRadius: [4, 4, 0, 0],
          },
          emphasis: {
            itemStyle: {
              color: {
                type: 'linear',
                x: 0,
                y: 0,
                x2: 0,
                y2: 1,
                colorStops: [
                  { offset: 0, color: '#4096ff' },
                  { offset: 1, color: 'rgba(64, 150, 255, 0.55)' },
                ],
              },
              shadowBlur: 10,
              shadowColor: 'rgba(22, 119, 255, 0.2)',
            },
          },
        },
      ],
    }
  }, [list.length, dimTotals])

  const radarOption = useMemo(() => {
    if (!list.length) return null
    const row = list[radarSafeIndex]
    const name = row[CASE_NAME_KEY]
    const indicators = TEXT_DIMS.map((dim) => {
      let max = 1
      for (const c of list) {
        const n = c[dim]?.length ?? 0
        if (n > max) max = n
      }
      return { name: dim, max: max * 1.1 }
    })
    return {
      ...chartBase,
      ...chartAnim,
      title: {
        text: `主题雷达 · ${name}`,
        left: 'center',
        top: 8,
        textStyle: { color: TEXT_MAIN, fontSize: 14, fontWeight: 600 },
      },
      tooltip: {
        backgroundColor: '#ffffff',
        borderColor: '#f0f0f0',
        textStyle: { color: TEXT_MAIN, fontSize: 12 },
        extraCssText: 'box-shadow: 0 3px 12px rgba(0,0,0,0.12);',
      },
      radar: {
        indicator: indicators,
        splitArea: { areaStyle: { color: ['rgba(0,0,0,0.02)', 'rgba(22,119,255,0.04)'] } },
        axisName: { color: TEXT_MUTED, fontSize: 10 },
        splitLine: { lineStyle: { color: 'rgba(0, 0, 0, 0.08)' } },
      },
      series: [
        {
          type: 'radar',
          id: 'overview-radar-case',
          universalTransition: true,
          data: [
            {
              value: TEXT_DIMS.map((dim) => row[dim]?.length ?? 0),
              name,
              areaStyle: { color: 'rgba(22, 119, 255, 0.18)' },
              lineStyle: { color: ACCENT, width: 2 },
              itemStyle: { color: ACCENT },
            },
          ],
          emphasis: {
            areaStyle: { color: 'rgba(22, 119, 255, 0.28)' },
            lineStyle: { width: 3 },
          },
        },
      ],
    }
  }, [list, radarSafeIndex])

  return (
    <div
      style={{
        background: OUTER_BG,
        border: BORDER,
        borderRadius: 12,
        padding: '20px 20px 24px',
        boxShadow: SHADOW_CARD,
      }}
    >
      {/* 顶栏：标题 + KPI */}
      <div
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'flex-start',
          justifyContent: 'space-between',
          gap: 16,
          marginBottom: 20,
          paddingBottom: 16,
          borderBottom: '1px solid #f0f0f0',
        }}
      >
        <div>
          <Typography.Title level={4} style={{ margin: 0, color: TEXT_MAIN, fontWeight: 600 }}>
            文化要素数据总控台
          </Typography.Title>
        </div>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10 }}>
          <KpiTile label="接入个案" value={loading ? '—' : formatInt(kpi.caseCount)} hint="库内典型案例条数" />
          <KpiTile
            label="移民类型档"
            value={loading ? '—' : formatInt(kpi.migrationTypeCount)}
            hint="分布统计中的类型数"
          />
        </div>
      </div>

      <div style={{ marginBottom: 22 }}>
        <Row gutter={[12, 12]}>
          {ROUTED_DIMENSIONS.map((r) => {
            const chars = dimTotals.get(r.key) ?? 0
            return (
              <Col xs={24} sm={12} md={8} lg={8} xl={4} key={r.path}>
                <Link
                  to={r.path}
                  style={{
                    display: 'block',
                    height: '100%',
                    textDecoration: 'none',
                    color: 'inherit',
                  }}
                >
                  <div
                    style={{
                      background: PANEL_BG,
                      border: BORDER,
                      borderRadius: 8,
                      padding: '14px 14px 12px',
                      height: '100%',
                      transition: 'border-color 0.2s, box-shadow 0.2s',
                    }}
                    className="charts-console-dim-card"
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 10 }}>
                      <span style={{ color: ACCENT, fontSize: 18, display: 'flex' }}>{r.icon}</span>
                      <Typography.Text strong style={{ color: TEXT_MAIN, fontSize: 14 }}>
                        {r.short}
                      </Typography.Text>
                    </div>
                    <Typography.Text style={{ fontSize: 11, color: TEXT_MUTED, display: 'block', marginBottom: 8 }}>
                      {r.label}
                    </Typography.Text>
                    <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: 8 }}>
                      <span style={{ fontSize: 11, color: TEXT_MUTED }}>文本字符合计</span>
                      <span
                        style={{
                          fontFamily: 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace',
                          fontSize: 16,
                          fontWeight: 600,
                          color: ACCENT,
                        }}
                      >
                        {loading ? '—' : formatInt(chars)}
                      </span>
                    </div>
                    <Typography.Text style={{ fontSize: 11, color: ACCENT, marginTop: 10, display: 'block' }}>
                      打开子模块 →
                    </Typography.Text>
                  </div>
                </Link>
              </Col>
            )
          })}
        </Row>
      </div>

      <style>{`
        .charts-console-dim-card:hover {
          border-color: rgba(22, 119, 255, 0.35) !important;
          box-shadow: 0 2px 8px rgba(0, 0, 0, 0.06);
        }
      `}</style>

      {/* 图表区 */}
      <Row gutter={[14, 14]}>
        <Col xs={24} lg={12}>
          <Panel title="族群结构" subtitle="移民类型占比 · 全库">
            {typeOption ? (
              <ReactECharts option={typeOption} style={{ height: 320 }} notMerge lazyUpdate />
            ) : (
              <EmptyChart loading={loading} />
            )}
          </Panel>
        </Col>
        <Col xs={24} lg={12}>
          <Panel title="个案主题轮廓" subtitle="各维度文本相对长度">
            {radarOption ? (
              <div
                onMouseEnter={() => setRadarHold(true)}
                onMouseLeave={() => setRadarHold(false)}
                style={{ display: 'flex', alignItems: 'center', gap: 0 }}
              >
                {list.length > 1 ? (
                  <Button
                    type="text"
                    icon={<LeftOutlined style={{ fontSize: 18 }} />}
                    aria-label="上一个个案"
                    onClick={() => {
                      const len = listRef.current.length
                      if (len <= 1) return
                      setRadarCaseIndex((i) => (i - 1 + len) % len)
                    }}
                    style={{
                      flexShrink: 0,
                      alignSelf: 'center',
                      width: 40,
                      height: 40,
                      color: TEXT_MUTED,
                    }}
                  />
                ) : null}
                <div style={{ flex: 1, minWidth: 0 }}>
                  <ReactECharts option={radarOption} style={{ height: 300 }} notMerge={false} lazyUpdate />
                </div>
                {list.length > 1 ? (
                  <Button
                    type="text"
                    icon={<RightOutlined style={{ fontSize: 18 }} />}
                    aria-label="下一个个案"
                    onClick={() => {
                      const len = listRef.current.length
                      if (len <= 1) return
                      setRadarCaseIndex((i) => (i + 1) % len)
                    }}
                    style={{
                      flexShrink: 0,
                      alignSelf: 'center',
                      width: 40,
                      height: 40,
                      color: TEXT_MUTED,
                    }}
                  />
                ) : null}
              </div>
            ) : (
              <EmptyChart loading={loading} />
            )}
          </Panel>
        </Col>
        <Col span={24}>
          <Panel title="全库维度载荷" subtitle="九大文本主题记述总量（字符）— 与上方子模块维度同源统计">
            {lengthOption ? (
              <ReactECharts option={lengthOption} style={{ height: 400 }} notMerge lazyUpdate />
            ) : (
              <EmptyChart loading={loading} />
            )}
          </Panel>
        </Col>
      </Row>
    </div>
  )
}

function KpiTile(props: { label: string; value: string; hint: string }) {
  return (
    <div
      style={{
        minWidth: 140,
        background: PANEL_BG,
        border: BORDER,
        borderRadius: 8,
        padding: '12px 16px',
      }}
    >
      <Typography.Text style={{ fontSize: 11, color: TEXT_MUTED, display: 'block' }}>{props.label}</Typography.Text>
      <Typography.Text
        style={{
          fontFamily: 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace',
          fontSize: 22,
          fontWeight: 700,
          color: ACCENT,
          display: 'block',
          marginTop: 4,
        }}
      >
        {props.value}
      </Typography.Text>
      <Typography.Text style={{ fontSize: 10, color: TEXT_HINT, marginTop: 4, display: 'block' }}>
        {props.hint}
      </Typography.Text>
    </div>
  )
}

function Panel(props: {
  title: string
  subtitle: string
  children: ReactNode
}) {
  return (
    <div
      style={{
        background: PANEL_BG,
        border: BORDER,
        borderRadius: 10,
        padding: '12px 12px 8px',
        height: '100%',
      }}
    >
      <div style={{ padding: '0 8px 8px' }}>
        <Typography.Text strong style={{ color: TEXT_MAIN, fontSize: 13, display: 'block' }}>
          {props.title}
        </Typography.Text>
        <Typography.Text style={{ fontSize: 11, color: TEXT_MUTED }}>{props.subtitle}</Typography.Text>
      </div>
      {props.children}
    </div>
  )
}

function EmptyChart(props: { loading: boolean }) {
  return (
    <div style={{ height: 200, display: 'flex', alignItems: 'center', justifyContent: 'center', color: TEXT_MUTED }}>
      {props.loading ? '加载中…' : '暂无数据'}
    </div>
  )
}
