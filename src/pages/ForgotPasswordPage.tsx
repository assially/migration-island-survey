import { PhoneOutlined, UserOutlined } from '@ant-design/icons'
import { Button, Card, Form, Input, Layout, Typography, message } from 'antd'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { requestPasswordResetApi } from '../api/auth'
import { AppShellHeaderBar } from '../components/AppShellHeaderBar'

const { Content } = Layout

export function ForgotPasswordPage() {
  const [loading, setLoading] = useState(false)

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
          title="忘记密码"
          style={{ width: '100%', maxWidth: 420 }}
          extra={<Link to="/login">返回登录</Link>}
        >
          <Typography.Paragraph type="secondary" style={{ marginTop: 0 }}>
            请填写注册时的账号与联系电话。校验通过后，将生成密码重置申请，由超级管理员审核并设置新密码。
          </Typography.Paragraph>
          <Form
            layout="vertical"
            requiredMark={false}
            onFinish={async (v: { username: string; phone: string }) => {
              setLoading(true)
              try {
                const res = await requestPasswordResetApi({
                  username: v.username.trim(),
                  phone: v.phone.trim(),
                })
                message.success(res.message ?? '提交成功')
              } catch (e) {
                message.error(e instanceof Error ? e.message : '提交失败')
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
              name="phone"
              label="联系电话"
              rules={[{ required: true, message: '请输入联系电话' }]}
            >
              <Input prefix={<PhoneOutlined />} placeholder="与注册时一致" autoComplete="tel" />
            </Form.Item>
            <Form.Item style={{ marginBottom: 0 }}>
              <Button type="primary" htmlType="submit" block loading={loading}>
                提交申请
              </Button>
            </Form.Item>
          </Form>
        </Card>
      </Content>
    </Layout>
  )
}
