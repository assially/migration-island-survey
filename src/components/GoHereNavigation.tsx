import { EnvironmentOutlined } from '@ant-design/icons'
import { Button } from 'antd'
import type { CSSProperties } from 'react'

export type GoHereNavigationProps = {
  amapHref: string | null
  /** 保留供调用方一致传参；本组件不再展示 */
  caseName: string
  regionSummary: string
  coordsWgs84: string | null
  style?: CSSProperties
}

/** 详情表「到这里去」：一键打开高德路线 */
export function GoHereNavigationPanel(p: GoHereNavigationProps) {
  if (p.amapHref) {
    return (
      <Button
        type="default"
        href={p.amapHref}
        target="_blank"
        rel="noopener noreferrer"
        style={p.style}
      >
        到这里去
      </Button>
    )
  }
  return (
    <Button type="default" disabled style={p.style}>
      到这里去
    </Button>
  )
}

/** 卡片角标：图标一键打开高德路线 */
export function GoHereNavigationPopoverTrigger(p: GoHereNavigationProps) {
  if (p.amapHref) {
    return (
      <Button
        type="text"
        size="small"
        icon={<EnvironmentOutlined />}
        aria-label="到这里去"
        href={p.amapHref}
        target="_blank"
        rel="noopener noreferrer"
        style={{ color: 'var(--ant-color-primary)' }}
      />
    )
  }
  return (
    <Button
      type="text"
      size="small"
      icon={<EnvironmentOutlined />}
      aria-label="到这里去（暂无有效中心坐标）"
      disabled
      style={{ color: 'var(--ant-color-text-disabled)' }}
    />
  )
}
