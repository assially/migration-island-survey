import { Checkbox, Space, Typography } from 'antd'
import type { Dispatch, ReactNode, SetStateAction } from 'react'
import type { CSSProperties } from 'react'
import type { ResourceRow } from '../../types/resource'

const printResourceSectionBox: CSSProperties = {
  border: '1px solid #f0f0f0',
  borderRadius: 8,
  padding: '12px 14px',
  background: '#fafafa',
}

const printResourceListScroll: CSSProperties = {
  maxHeight: 192,
  overflowY: 'auto',
  overflowX: 'hidden',
  paddingRight: 4,
  WebkitOverflowScrolling: 'touch',
}

/** 打印弹窗：与个案名 resources 弹窗相同的三大分区 + 本区全选 + 多选 */
export function ResourceExportPrintResourceSection({
  title,
  icon,
  rows,
  selectedResourceIds,
  setSelectedResourceIds,
  emptyHint,
  renderRowExtra,
  titleNoteRed,
}: {
  title: string
  icon: ReactNode
  rows: ResourceRow[]
  selectedResourceIds: Set<number>
  setSelectedResourceIds: Dispatch<SetStateAction<Set<number>>>
  emptyHint: string
  renderRowExtra: (r: ResourceRow) => ReactNode
  titleNoteRed?: string
}) {
  const ids = rows.map((r) => r.id)
  const nSel = ids.filter((id) => selectedResourceIds.has(id)).length
  const allChecked = ids.length > 0 && nSel === ids.length
  const indeterminate = nSel > 0 && !allChecked

  return (
    <div style={printResourceSectionBox}>
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: 8,
          marginBottom: 10,
        }}
      >
        <Space align="center" size={8} wrap>
          <span style={{ color: 'rgba(0,0,0,0.88)' }}>{icon}</span>
          <Typography.Text strong style={{ fontSize: 14 }}>
            {title}
          </Typography.Text>
          {titleNoteRed ?
            <Typography.Text type="danger" style={{ fontSize: 12 }}>
              {titleNoteRed}
            </Typography.Text>
          : null}
        </Space>
        {ids.length > 0 ?
          <Checkbox
            checked={allChecked}
            indeterminate={indeterminate}
            onChange={(e) => {
              const on = e.target.checked
              setSelectedResourceIds((prev) => {
                const n = new Set(prev)
                if (on) for (const id of ids) n.add(id)
                else for (const id of ids) n.delete(id)
                return n
              })
            }}
          >
            本区全选
          </Checkbox>
        : null}
      </div>
      {rows.length === 0 ?
        <Typography.Text type="secondary" style={{ fontSize: 12 }}>
          {emptyHint}
        </Typography.Text>
      : (
        <div style={printResourceListScroll}>
          <Checkbox.Group
            style={{ display: 'block', width: '100%' }}
            value={ids.filter((id) => selectedResourceIds.has(id))}
            onChange={(vals) => {
              const idSet = new Set(ids)
              setSelectedResourceIds((prev) => {
                const n = new Set([...prev].filter((x) => !idSet.has(x)))
                for (const v of vals as number[]) n.add(v)
                return n
              })
            }}
          >
            <Space direction="vertical" size={6} style={{ width: '100%' }}>
              {rows.map((r) => (
                <Checkbox key={r.id} value={r.id}>
                  <span style={{ whiteSpace: 'normal', wordBreak: 'break-word' }}>
                    <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                      {r.island_case}
                      {r.subcategory ? ` · ${r.subcategory}` : ''}
                    </Typography.Text>
                    <br />
                    {renderRowExtra(r)}
                  </span>
                </Checkbox>
              ))}
            </Space>
          </Checkbox.Group>
        </div>
      )}
    </div>
  )
}
