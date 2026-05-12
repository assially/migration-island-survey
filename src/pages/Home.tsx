import { Alert, Card, Col, Row, Statistic, Typography } from 'antd'
import { useMemo } from 'react'
import { useIslandCases } from '../hooks/useIslandCases'
import { countByMigrationType } from '../utils/islandCaseStats'

export function Home() {
  const { data, loading, error } = useIslandCases()

  const stats = useMemo(() => {
    const cases = data?.cases ?? []
    const dims = data?.dimensions?.length ?? 0
    const types = countByMigrationType(cases)
    const typeSummary =
      types.length > 0
        ? types.map((t) => `${t.type} ${t.count}`).join(' · ')
        : '—'
    return {
      nCases: cases.length,
      nDims: dims,
      typeSummary,
    }
  }, [data])

  return (
    <div>
      <Typography.Title level={4} style={{ marginTop: 0 }}>
        数据概览
      </Typography.Title>
      <Typography.Paragraph
        type="secondary"
        style={{ marginTop: 4, marginBottom: 20, maxWidth: 720, lineHeight: 1.65 }}
      >
        本模块将田野笔记、地方文献与结构化字段并置，便于检索与跨个案对照。下列统计为当前库内可解析条目，不等同于全部已刊材料。
      </Typography.Paragraph>
      {error ? (
        <Alert
          type="error"
          showIcon
          message="个案数据加载失败"
          description={error.message}
          style={{ marginBottom: 16 }}
        />
      ) : null}
      <Row gutter={[16, 16]}>
        <Col xs={24} sm={12} lg={8}>
          <Card loading={loading}>
            <Statistic title="汉族移民岛个案数" value={stats.nCases} suffix="个" />
          </Card>
        </Col>
        <Col xs={24} sm={12} lg={8}>
          <Card loading={loading}>
            <Statistic title="人类学主题列数" value={stats.nDims} suffix="列" />
          </Card>
        </Col>
        <Col xs={24} sm={12} lg={8}>
          <Card loading={loading}>
            <Typography.Text type="secondary">移民类型分布（摘要）</Typography.Text>
            <Typography.Paragraph style={{ marginTop: 8, marginBottom: 0 }}>
              {stats.typeSummary}
            </Typography.Paragraph>
          </Card>
        </Col>
      </Row>
    </div>
  )
}
