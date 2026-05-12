import {
  AppstoreOutlined,
  BarChartOutlined,
  CoffeeOutlined,
  CommentOutlined,
  HomeOutlined,
  DatabaseOutlined,
  DownloadOutlined,
  EnvironmentOutlined,
  FolderAddOutlined,
  FilterOutlined,
  HeartOutlined,
  HistoryOutlined,
  LogoutOutlined,
  MenuFoldOutlined,
  MenuUnfoldOutlined,
  PictureOutlined,
  SettingOutlined,
  StarOutlined,
  TeamOutlined,
  UserOutlined,
} from '@ant-design/icons'
import { Button, Dropdown, Form, Layout, Menu, Select, Space, Typography } from 'antd'
import type { MenuProps } from 'antd'
import { useEffect, useMemo, useState } from 'react'
import { Link, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { useAuthStore } from '../stores/useAuthStore'
import { useIslandCases } from '../hooks/useIslandCases'
import { useLayoutStore } from '../stores/useLayoutStore'
import { AppShellHeaderBar } from '../components/AppShellHeaderBar'
import { caseOptionsForFilter, inferRegionHints } from '../utils/islandCaseStats'

const { Sider, Content } = Layout

const baseMenuItems: MenuProps['items'] = [
  { key: '/', icon: <AppstoreOutlined />, label: '数据概览' },
  { key: '/data', icon: <DatabaseOutlined />, label: '个案库' },
  {
    key: '/resources/import',
    icon: <FolderAddOutlined />,
    label: '资源导入',
  },
  { key: '/spatial', icon: <EnvironmentOutlined />, label: '空间与地理' },
  { key: '/timeline', icon: <HistoryOutlined />, label: '历史脉络' },
  {
    key: '/charts',
    label: (
      <Link
        to="/charts"
        onClick={(e) => e.stopPropagation()}
        style={{ color: 'inherit', display: 'inline-flex', alignItems: 'center', gap: 8 }}
      >
        <BarChartOutlined />
        文化要素对比
      </Link>
    ),
    children: [
      { key: '/charts/architecture', icon: <HomeOutlined />, label: '建筑' },
      { key: '/charts/diet', icon: <CoffeeOutlined />, label: '饮食' },
      { key: '/charts/language', icon: <CommentOutlined />, label: '语言' },
      { key: '/charts/ritual', icon: <HeartOutlined />, label: '人生仪礼' },
      { key: '/charts/religion', icon: <StarOutlined />, label: '宗教信仰' },
      { key: '/charts/art', icon: <PictureOutlined />, label: '艺术文化' },
    ],
  },
  { key: '/reports', icon: <DownloadOutlined />, label: '报表导出' },
  { key: '/settings', icon: <SettingOutlined />, label: '系统设置' },
]

export function MainLayout() {
  const user = useAuthStore((s) => s.user)
  const clear = useAuthStore((s) => s.clear)
  const navigate = useNavigate()
  const { data: islandData } = useIslandCases()
  const regionOptions = inferRegionHints(islandData?.cases ?? []).map((r) => ({
    value: r,
    label: r,
  }))
  const caseOpts = caseOptionsForFilter(islandData?.cases ?? [])

  const location = useLocation()
  const menuItems = useMemo(() => {
    const items = [...(baseMenuItems ?? [])]
    if (user?.role === 'super_admin') {
      items.splice(6, 0, {
        key: '/admin/users',
        icon: <TeamOutlined />,
        label: '用户管理',
      })
    }
    return items
  }, [user?.role])
  const selectedKeys = useMemo(
    () => [location.pathname === '/' ? '/' : location.pathname],
    [location.pathname],
  )

  const chartsParentKey = '/charts'
  const [menuOpenKeys, setMenuOpenKeys] = useState<string[]>(() =>
    location.pathname.startsWith('/charts') ? [chartsParentKey] : [],
  )
  useEffect(() => {
    if (location.pathname.startsWith('/charts')) {
      setMenuOpenKeys((prev) =>
        prev.includes(chartsParentKey) ? prev : [...prev, chartsParentKey],
      )
    }
  }, [location.pathname])

  const sidebarCollapsed = useLayoutStore((s) => s.sidebarCollapsed)
  const filterCollapsed = useLayoutStore((s) => s.filterCollapsed)
  const setSidebarCollapsed = useLayoutStore((s) => s.setSidebarCollapsed)
  const toggleSidebar = useLayoutStore((s) => s.toggleSidebar)
  const toggleFilter = useLayoutStore((s) => s.toggleFilter)

  return (
    <Layout style={{ minHeight: '100vh' }}>
      <AppShellHeaderBar
        sticky
        paddingInline={20}
        right={
          <Space size="middle" align="center">
            <Typography.Text style={{ color: 'rgba(255,255,255,0.65)' }}>
              舆图与方志 · 结构化呈现
            </Typography.Text>
            <Dropdown
              menu={{
                items: [
                  {
                    key: 'profile',
                    icon: <UserOutlined />,
                    label: user
                      ? `${user.username}（${user.roleLabel ?? user.role}）`
                      : '用户',
                    disabled: true,
                  },
                  { type: 'divider' },
                  {
                    key: 'logout',
                    icon: <LogoutOutlined />,
                    label: '退出登录',
                    danger: true,
                  },
                ],
                onClick: ({ key }) => {
                  if (key === 'logout') {
                    clear()
                    navigate('/login', { replace: true })
                  }
                },
              }}
              placement="bottomRight"
            >
              <Button type="text" style={{ color: '#fff' }} icon={<UserOutlined />}>
                {user?.username ?? '用户'}
              </Button>
            </Dropdown>
          </Space>
        }
      />

      <Layout>
        <Sider
          collapsible
          collapsed={sidebarCollapsed}
          onCollapse={setSidebarCollapsed}
          trigger={null}
          theme="light"
          width={220}
          style={{ background: '#fff' }}
        >
          <div
            style={{
              padding: '12px 12px 8px',
              borderBottom: '1px solid #f0f0f0',
            }}
          >
            <Button
              type="text"
              icon={
                sidebarCollapsed ? <MenuUnfoldOutlined /> : <MenuFoldOutlined />
              }
              onClick={toggleSidebar}
            />
          </div>
          <Menu
            mode="inline"
            selectedKeys={selectedKeys}
            {...(sidebarCollapsed
              ? {}
              : {
                  openKeys: menuOpenKeys,
                  onOpenChange: (keys: string[]) => setMenuOpenKeys(keys),
                })}
            items={menuItems}
            onClick={({ key }) => {
              if (!key.startsWith('/')) return
              navigate(key)
            }}
            style={{ borderRight: 0 }}
          />
        </Sider>

        <Layout>
          <Content
            style={{
              margin: 0,
              minHeight: 280,
              background: '#f5f5f5',
              padding: 16,
              overflow: 'auto',
            }}
          >
            <Outlet />
          </Content>
        </Layout>

        <Sider
          width={filterCollapsed ? 48 : 280}
          theme="light"
          style={{
            borderLeft: '1px solid #f0f0f0',
            background: '#fafafa',
          }}
        >
          <div
            style={{
              padding: '12px',
              borderBottom: '1px solid #f0f0f0',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 8,
            }}
          >
            {!filterCollapsed && (
              <Space>
                <FilterOutlined />
                <Typography.Text strong>筛选条件</Typography.Text>
              </Space>
            )}
            <Button
              type="text"
              size="small"
              icon={<FilterOutlined />}
              onClick={toggleFilter}
              title={filterCollapsed ? '展开筛选' : '收起筛选'}
            />
          </div>
          {!filterCollapsed && (
            <div style={{ padding: 12 }}>
              <Typography.Paragraph
                type="secondary"
                style={{ fontSize: 12, marginBottom: 12 }}
              >
                侧栏与主表字段对齐：省级提示来自地理文本抽取；个案来自主表名称（全局筛选将对接路由与列表）。
              </Typography.Paragraph>
              <Form layout="vertical" size="small">
                <Form.Item label="历史时期（示意）">
                  <Select
                    placeholder="明清—当代"
                    allowClear
                    options={[
                      { value: 'ming_qing', label: '明清' },
                      { value: 'republic', label: '民国' },
                      { value: 'prc', label: '新中国以来' },
                    ]}
                  />
                </Form.Item>
                <Form.Item label="省级关键词">
                  <Select
                    mode="multiple"
                    placeholder="从地理位置抽取"
                    allowClear
                    options={regionOptions}
                  />
                </Form.Item>
                <Form.Item label="个案名称">
                  <Select
                    mode="multiple"
                    placeholder="汉族移民岛典型案例"
                    allowClear
                    options={caseOpts}
                  />
                </Form.Item>
              </Form>
            </div>
          )}
        </Sider>
      </Layout>
    </Layout>
  )
}
