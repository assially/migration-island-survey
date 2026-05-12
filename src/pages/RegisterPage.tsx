import { LockOutlined, PhoneOutlined, UserOutlined } from '@ant-design/icons'
import {
  Button,
  Card,
  Form,
  Input,
  Layout,
  Select,
  Typography,
  message,
} from 'antd'
import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { registerApi } from '../api/auth'
import { AppShellHeaderBar } from '../components/AppShellHeaderBar'
import type { OrganizationUnit } from '../types/auth'

const { Content } = Layout

const orgOptions: { value: OrganizationUnit; label: string }[] = [
  { value: 'institute', label: '研究所' },
  { value: 'data_center', label: '数据管理中心' },
  { value: 'super_center', label: '超级管理中心' },
]

export function RegisterPage() {
  const navigate = useNavigate()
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
          title="注册"
          style={{ width: '100%', maxWidth: 480 }}
          extra={<Link to="/login">返回登录</Link>}
        >
          <Typography.Paragraph type="secondary" style={{ marginTop: 0 }}>
            提交后账号将进入待审核状态；超级管理员审核通过后方可登录。所属单位将决定您获批后的角色权限。
          </Typography.Paragraph>
          <Form
            layout="vertical"
            requiredMark={false}
            onFinish={async (v: {
              username: string
              password: string
              organizationUnit: OrganizationUnit
              phone: string
            }) => {
              setLoading(true)
              try {
                const res = await registerApi({
                  username: v.username.trim(),
                  password: v.password,
                  organizationUnit: v.organizationUnit,
                  phone: v.phone.trim(),
                })
                message.success(res.message ?? '注册成功')
                navigate('/login', { replace: true })
              } catch (e) {
                message.error(e instanceof Error ? e.message : '注册失败')
              } finally {
                setLoading(false)
              }
            }}
          >
            <Form.Item
              name="username"
              label="用户名"
              rules={[
                { required: true, message: '请输入用户名' },
                { min: 2, message: '至少 2 个字符' },
              ]}
            >
              <Input prefix={<UserOutlined />} placeholder="登录账号" autoComplete="username" />
            </Form.Item>
            <Form.Item
              name="password"
              label="密码"
              extra="4～128 个字符"
              rules={[{ required: true, message: '请输入密码' }]}
            >
              <Input.Password
                prefix={<LockOutlined />}
                placeholder="密码"
                autoComplete="new-password"
              />
            </Form.Item>
            <Form.Item
              name="organizationUnit"
              label="所属单位"
              rules={[{ required: true, message: '请选择所属单位' }]}
            >
              <Select placeholder="研究所 / 数据管理中心 / 超级管理中心" options={orgOptions} />
            </Form.Item>
            <Form.Item
              name="phone"
              label="联系电话"
              rules={[
                { required: true, message: '请填写联系电话' },
                { min: 5, message: '联系电话过短' },
              ]}
            >
              <Input prefix={<PhoneOutlined />} placeholder="手机号或座机" />
            </Form.Item>
            <Form.Item style={{ marginBottom: 0 }}>
              <Button type="primary" htmlType="submit" block loading={loading}>
                提交注册
              </Button>
            </Form.Item>
          </Form>
        </Card>
      </Content>
    </Layout>
  )
}
