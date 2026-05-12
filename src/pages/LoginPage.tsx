import { LockOutlined, UserOutlined } from '@ant-design/icons'
import {
  Button,
  Card,
  Form,
  Input,
  Layout,
  Space,
  Typography,
  message,
} from 'antd'
import { useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { loginApi } from '../api/auth'
import { AppShellHeaderBar } from '../components/AppShellHeaderBar'
import { postLoginPath, useAuthStore } from '../stores/useAuthStore'
const { Content } = Layout

export function LoginPage() {
  const navigate = useNavigate()
  const location = useLocation()
  const setAuth = useAuthStore((s) => s.setAuth)
  const [loading, setLoading] = useState(false)

  const from =
    (location.state as { from?: string } | null)?.from &&
    (location.state as { from?: string }).from !== '/login'
      ? (location.state as { from: string }).from
      : undefined

  return (
    <Layout style={{ minHeight: '100vh', background: '#f0f2f5' }}>
      <AppShellHeaderBar paddingInline={24} />
      <Content
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          padding: 24,
        }}
      >
        <Card
          title="登录"
          style={{ width: '100%', maxWidth: 420 }}
          extra={
            <Space size="middle">
              <Link to="/forgot-password">忘记密码</Link>
              <Link to="/register">注册</Link>
            </Space>
          }
        >
          <Typography.Paragraph type="secondary" style={{ marginTop: 0 }}>
            输入账号与密码即可登录。
          </Typography.Paragraph>
          <Form
            layout="vertical"
            requiredMark={false}
            onFinish={async (v: { username: string; password: string }) => {
              setLoading(true)
              try {
                const { token, user } = await loginApi({
                  username: v.username.trim(),
                  password: v.password,
                })
                setAuth(token, user)
                message.success('登录成功')
                const target = from ?? postLoginPath(user.role)
                navigate(target, { replace: true })
              } catch (e) {
                message.error(e instanceof Error ? e.message : '登录失败')
              } finally {
                setLoading(false)
              }
            }}
          >
            <Form.Item
              name="username"
              label="账号"
              rules={[{ required: true, message: '请输入账号' }]}
            >
              <Input prefix={<UserOutlined />} placeholder="用户名" autoComplete="username" />
            </Form.Item>
            <Form.Item
              name="password"
              label="密码"
              rules={[{ required: true, message: '请输入密码' }]}
            >
              <Input.Password
                prefix={<LockOutlined />}
                placeholder="密码"
                autoComplete="current-password"
              />
            </Form.Item>
            <Form.Item style={{ marginBottom: 0 }}>
              <Button type="primary" htmlType="submit" block loading={loading}>
                登录
              </Button>
            </Form.Item>
          </Form>
        </Card>
      </Content>
    </Layout>
  )
}
