import { RightOutlined } from '@ant-design/icons'
import { Empty, Tag, Typography } from 'antd'
import type { CeremonyStageGroup } from '../../types/ritual'

export function RitualCeremonyFlowchart({
  stages,
  emptyHint = '暂无仪式环节。可在下方表格添加「礼仪大类」与环节，或运行 AI 归纳。',
  compact = false,
  /** 仅展示环节箭头链，不显示礼仪大类标题 */
  flowOnly = false,
}: {
  stages: CeremonyStageGroup[]
  emptyHint?: string
  /** 主表单元格等场景：更小间距与字号 */
  compact?: boolean
  flowOnly?: boolean
}) {
  const groups = stages.filter((g) => {
    const hasSteps = (g.steps ?? []).some((s) => String(s).trim())
    if (flowOnly) return hasSteps
    return Boolean(g.category?.trim()) || hasSteps
  })

  if (!groups.length) {
    if (compact) {
      return (
        <Typography.Text type="secondary" style={{ fontSize: 12 }}>
          —
        </Typography.Text>
      )
    }
    return <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description={emptyHint} />
  }

  const rootClass = [
    'ritual-ceremony-flow-root',
    compact ? 'ritual-ceremony-flow-root--compact' : '',
    flowOnly ? 'ritual-ceremony-flow-root--flowonly' : '',
  ]
    .filter(Boolean)
    .join(' ')

  return (
    <div className={rootClass}>
      {groups.map((g, gi) => {
        const title = g.category?.trim() || '礼仪大类'
        const steps = (g.steps ?? []).map((s) => s.trim()).filter(Boolean)
        const blockClass = [
          'ritual-ceremony-flow-block',
          flowOnly ? 'ritual-ceremony-flow-block--flowonly' : '',
        ]
          .filter(Boolean)
          .join(' ')
        return (
          <div key={`${title}-${gi}`} className={blockClass}>
            {!flowOnly ? (
              <div className="ritual-ceremony-flow-category">
                <Typography.Text strong>{title}</Typography.Text>
              </div>
            ) : null}
            {steps.length === 0 ? (
              flowOnly ? null : (
                <Typography.Text type="secondary">该大类下暂无环节标签</Typography.Text>
              )
            ) : (
              <div className="ritual-ceremony-flow-steps" role="list">
                {steps.map((step, si) => (
                  <div key={`${step}-${si}`} className="ritual-ceremony-flow-item" role="listitem">
                    <Tag className="ritual-ceremony-flow-tag" color="geekblue">
                      {step}
                    </Tag>
                    {si < steps.length - 1 ? (
                      <span className="ritual-ceremony-flow-arrow" aria-hidden>
                        <RightOutlined />
                      </span>
                    ) : null}
                  </div>
                ))}
              </div>
            )}
          </div>
        )
      })}
      <style>{`
        .ritual-ceremony-flow-root {
          display: flex;
          flex-direction: column;
          gap: 16px;
        }
        .ritual-ceremony-flow-block {
          background: linear-gradient(145deg, #f8fafc 0%, #f0f5ff 100%);
          border: 1px solid #e8ecf4;
          border-radius: 12px;
          padding: 14px 16px 16px;
        }
        .ritual-ceremony-flow-category {
          margin-bottom: 10px;
          padding-bottom: 8px;
          border-bottom: 1px dashed rgba(22, 119, 255, 0.22);
          font-size: 15px;
        }
        .ritual-ceremony-flow-steps {
          display: flex;
          flex-wrap: wrap;
          align-items: center;
          gap: 6px 4px;
        }
        .ritual-ceremony-flow-item {
          display: inline-flex;
          align-items: center;
          gap: 4px;
        }
        .ritual-ceremony-flow-tag {
          margin: 0 !important;
          padding: 4px 11px;
          font-size: 13px;
          border-radius: 8px;
          border: none;
        }
        .ritual-ceremony-flow-arrow {
          display: inline-flex;
          align-items: center;
          color: #adc6ff;
          font-size: 12px;
          padding: 0 2px;
        }
        .ritual-ceremony-flow-root--compact {
          gap: 8px;
          max-width: 100%;
        }
        .ritual-ceremony-flow-root--compact .ritual-ceremony-flow-block {
          padding: 8px 10px 10px;
          border-radius: 8px;
        }
        .ritual-ceremony-flow-root--compact .ritual-ceremony-flow-category {
          margin-bottom: 6px;
          padding-bottom: 4px;
          font-size: 12px;
        }
        .ritual-ceremony-flow-root--compact .ritual-ceremony-flow-tag {
          padding: 1px 7px;
          font-size: 11px;
          border-radius: 6px;
        }
        .ritual-ceremony-flow-root--compact .ritual-ceremony-flow-arrow {
          font-size: 10px;
        }
        .ritual-ceremony-flow-root--flowonly {
          gap: 6px;
        }
        .ritual-ceremony-flow-block--flowonly {
          background: transparent;
          border: none;
          padding: 0;
          border-radius: 0;
        }
        .ritual-ceremony-flow-root--flowonly.ritual-ceremony-flow-root--compact {
          gap: 4px;
        }
      `}</style>
    </div>
  )
}
