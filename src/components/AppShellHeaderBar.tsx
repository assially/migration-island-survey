import { Layout, Space, Typography } from 'antd'
import type { ReactNode } from 'react'

const { Header } = Layout

type AppShellHeaderBarProps = {
  /** 右侧区域（如用户菜单） */
  right?: ReactNode
  /** 与主布局对齐用 20，登录等页可用 24 */
  paddingInline?: number
  sticky?: boolean
}

export function AppShellHeaderBar({
  right,
  paddingInline = 20,
  sticky = false,
}: AppShellHeaderBarProps) {
  return (
    <Header
      className="app-shell-header"
      style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: right ? 'space-between' : 'flex-start',
        paddingInline,
        position: sticky ? 'sticky' : 'relative',
        top: sticky ? 0 : undefined,
        zIndex: 10,
      }}
    >
      <Space align="center" size="middle" className="app-shell-header__brand">
        <img
          src="/brand-logo-map-gazetteer.svg"
          alt=""
          width={36}
          height={36}
          decoding="async"
          className="app-shell-header__logo"
        />
        <Typography.Title
          level={4}
          className="app-shell-header__title"
          style={{ margin: 0, color: '#fff', fontWeight: 600 }}
        >
          汉族「移民岛」人类学调查 · 数据分析
        </Typography.Title>
      </Space>
      {right ? <div className="app-shell-header__right">{right}</div> : null}
    </Header>
  )
}
