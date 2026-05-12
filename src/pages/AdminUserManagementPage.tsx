import {
  CheckOutlined,
  CloseOutlined,
  KeyOutlined,
  ReloadOutlined,
} from '@ant-design/icons'
import {
  App,
  Button,
  Card,
  Form,
  Input,
  Space,
  Table,
  Tabs,
  Typography,
} from 'antd'
import type { ColumnsType } from 'antd/es/table'
import { useCallback, useEffect, useState } from 'react'
import {
  adminResetPasswordApi,
  approveUserApi,
  fetchAllUsers,
  fetchPasswordResetRequests,
  fetchPendingUsers,
  resolvePasswordResetRequestApi,
  type ManagedUserRow,
  type PasswordResetRequestRow,
  type PendingUserRow,
} from '../api/auth'
import { useAuthStore } from '../stores/useAuthStore'

const orgLabels: Record<string, string> = {
  institute: '研究所',
  data_center: '数据管理中心',
  super_center: '超级管理中心',
}

const approvalLabels: Record<string, string> = {
  pending: '待审核',
  approved: '已通过',
  rejected: '已拒绝',
}

function formatTime(t: string) {
  return t ? String(t).replace('T', ' ').slice(0, 19) : '—'
}

export function AdminUserManagementPage() {
  const { message, modal } = App.useApp()
  const [pwdForm] = Form.useForm<{ newPassword: string }>()
  const token = useAuthStore((s) => s.token)
  const [tab, setTab] = useState('register')

  const [pendingLoading, setPendingLoading] = useState(true)
  const [pendingRows, setPendingRows] = useState<PendingUserRow[]>([])

  const [resetLoading, setResetLoading] = useState(false)
  const [resetRows, setResetRows] = useState<PasswordResetRequestRow[]>([])

  const [usersLoading, setUsersLoading] = useState(false)
  const [userRows, setUserRows] = useState<ManagedUserRow[]>([])

  const loadPending = useCallback(async () => {
    if (!token) return
    setPendingLoading(true)
    try {
      const { users } = await fetchPendingUsers(token)
      setPendingRows(users)
    } catch (e) {
      message.error(e instanceof Error ? e.message : '加载失败')
    } finally {
      setPendingLoading(false)
    }
  }, [token, message])

  const loadReset = useCallback(async () => {
    if (!token) return
    setResetLoading(true)
    try {
      const { requests } = await fetchPasswordResetRequests(token)
      setResetRows(requests)
    } catch (e) {
      message.error(e instanceof Error ? e.message : '加载失败')
    } finally {
      setResetLoading(false)
    }
  }, [token, message])

  const loadUsers = useCallback(async () => {
    if (!token) return
    setUsersLoading(true)
    try {
      const { users } = await fetchAllUsers(token)
      setUserRows(users)
    } catch (e) {
      message.error(e instanceof Error ? e.message : '加载失败')
    } finally {
      setUsersLoading(false)
    }
  }, [token, message])

  useEffect(() => {
    void loadPending()
  }, [loadPending])

  useEffect(() => {
    if (tab === 'reset') void loadReset()
    if (tab === 'users') void loadUsers()
  }, [tab, loadReset, loadUsers])

  const openSetPasswordModal = (title: string, onOk: (pwd: string) => Promise<void>) => {
    pwdForm.resetFields()
    modal.confirm({
      title,
      width: 420,
      content: (
        <Form
          form={pwdForm}
          layout="vertical"
          style={{ marginTop: 12 }}
          requiredMark={false}
        >
          <Form.Item
            name="newPassword"
            label="新密码（4～128 位）"
            rules={[
              { required: true, message: '请输入新密码' },
              { min: 4, max: 128, message: '密码长度应为 4～128 个字符' },
            ]}
          >
            <Input.Password placeholder="输入新密码" autoComplete="new-password" />
          </Form.Item>
        </Form>
      ),
      okText: '确定',
      onOk: async () => {
        const v = await pwdForm.validateFields()
        await onOk(v.newPassword)
      },
    })
  }

  const pendingColumns: ColumnsType<PendingUserRow> = [
    { title: '用户名', dataIndex: 'username', key: 'username' },
    {
      title: '申请角色',
      dataIndex: 'roleLabel',
      key: 'roleLabel',
      render: (_: unknown, r) => r.roleLabel ?? r.role,
    },
    {
      title: '所属单位',
      dataIndex: 'organizationUnit',
      key: 'organizationUnit',
      render: (u: string) => orgLabels[u] ?? u,
    },
    { title: '联系电话', dataIndex: 'phone', key: 'phone' },
    {
      title: '提交时间',
      dataIndex: 'createdAt',
      key: 'createdAt',
      render: (t: string) => formatTime(t),
    },
    {
      title: '操作',
      key: 'actions',
      render: (_: unknown, r) => (
        <Space>
          <Button
            type="primary"
            size="small"
            icon={<CheckOutlined />}
            onClick={() => {
              modal.confirm({
                title: `通过「${r.username}」的注册申请？`,
                onOk: async () => {
                  if (!token) return
                  await approveUserApi(token, r.id, true)
                  message.success('已通过审核')
                  await loadPending()
                },
              })
            }}
          >
            通过
          </Button>
          <Button
            danger
            size="small"
            icon={<CloseOutlined />}
            onClick={() => {
              modal.confirm({
                title: `拒绝「${r.username}」的注册申请？`,
                okText: '拒绝',
                okButtonProps: { danger: true },
                onOk: async () => {
                  if (!token) return
                  await approveUserApi(token, r.id, false)
                  message.success('已拒绝')
                  await loadPending()
                },
              })
            }}
          >
            拒绝
          </Button>
        </Space>
      ),
    },
  ]

  const resetColumns: ColumnsType<PasswordResetRequestRow> = [
    { title: '用户名', dataIndex: 'username', key: 'username' },
    {
      title: '角色',
      dataIndex: 'roleLabel',
      key: 'roleLabel',
      render: (_: unknown, r) => r.roleLabel ?? r.role,
    },
    {
      title: '所属单位',
      dataIndex: 'organizationUnit',
      key: 'organizationUnit',
      render: (u: string) => orgLabels[u] ?? u,
    },
    { title: '联系电话', dataIndex: 'phone', key: 'phone' },
    {
      title: '申请时间',
      dataIndex: 'createdAt',
      key: 'createdAt',
      render: (t: string) => formatTime(t),
    },
    {
      title: '操作',
      key: 'actions',
      render: (_: unknown, r) => (
        <Space>
          <Button
            type="primary"
            size="small"
            icon={<KeyOutlined />}
            onClick={() => {
              openSetPasswordModal(`为「${r.username}」设置新密码`, async (pwd) => {
                if (!token) return
                await resolvePasswordResetRequestApi(token, r.id, true, pwd)
                message.success('已设置新密码')
                await loadReset()
              })
            }}
          >
            通过并设密码
          </Button>
          <Button
            danger
            size="small"
            onClick={() => {
              modal.confirm({
                title: `拒绝「${r.username}」的密码重置申请？`,
                okText: '拒绝',
                okButtonProps: { danger: true },
                onOk: async () => {
                  if (!token) return
                  await resolvePasswordResetRequestApi(token, r.id, false)
                  message.success('已拒绝')
                  await loadReset()
                },
              })
            }}
          >
            拒绝
          </Button>
        </Space>
      ),
    },
  ]

  const usersColumns: ColumnsType<ManagedUserRow> = [
    { title: 'ID', dataIndex: 'id', key: 'id', width: 72 },
    { title: '用户名', dataIndex: 'username', key: 'username' },
    {
      title: '角色',
      dataIndex: 'roleLabel',
      key: 'roleLabel',
      render: (_: unknown, r) => r.roleLabel ?? r.role,
    },
    {
      title: '所属单位',
      dataIndex: 'organizationUnit',
      key: 'organizationUnit',
      render: (u: string) => orgLabels[u] ?? u,
    },
    { title: '联系电话', dataIndex: 'phone', key: 'phone' },
    {
      title: '审核状态',
      dataIndex: 'approvalStatus',
      key: 'approvalStatus',
      render: (s: string) => approvalLabels[s] ?? s,
    },
    {
      title: '注册时间',
      dataIndex: 'createdAt',
      key: 'createdAt',
      render: (t: string) => formatTime(t),
    },
    {
      title: '操作',
      key: 'actions',
      width: 140,
      render: (_: unknown, r) => (
        <Button
          type="link"
          size="small"
          icon={<KeyOutlined />}
          onClick={() => {
            openSetPasswordModal(`重置用户「${r.username}」的密码`, async (pwd) => {
              if (!token) return
              await adminResetPasswordApi(token, r.id, pwd)
              message.success('密码已更新')
              await loadUsers()
            })
          }}
        >
          重置密码
        </Button>
      ),
    },
  ]

  return (
    <div>
      <Typography.Title level={4} style={{ marginTop: 0 }}>
        用户管理
      </Typography.Title>
      <Typography.Paragraph type="secondary" style={{ marginTop: 0 }}>
        超级管理员可审核注册、处理密码重置申请，或直接为用户设置新密码。研究人员与其他角色无法访问本页。
      </Typography.Paragraph>
      <Tabs
        activeKey={tab}
        onChange={setTab}
        items={[
          {
            key: 'register',
            label: '注册审核',
            children: (
              <Card
                extra={
                  <Button icon={<ReloadOutlined />} onClick={() => void loadPending()}>
                    刷新
                  </Button>
                }
              >
                <Table<PendingUserRow>
                  rowKey="id"
                  loading={pendingLoading}
                  columns={pendingColumns}
                  dataSource={pendingRows}
                  pagination={false}
                />
              </Card>
            ),
          },
          {
            key: 'reset',
            label: '密码重置申请',
            children: (
              <Card
                extra={
                  <Button icon={<ReloadOutlined />} onClick={() => void loadReset()}>
                    刷新
                  </Button>
                }
              >
                <Table<PasswordResetRequestRow>
                  rowKey="id"
                  loading={resetLoading}
                  columns={resetColumns}
                  dataSource={resetRows}
                  pagination={false}
                />
              </Card>
            ),
          },
          {
            key: 'users',
            label: '全部用户',
            children: (
              <Card
                extra={
                  <Button icon={<ReloadOutlined />} onClick={() => void loadUsers()}>
                    刷新
                  </Button>
                }
              >
                <Table<ManagedUserRow>
                  rowKey="id"
                  loading={usersLoading}
                  columns={usersColumns}
                  dataSource={userRows}
                  pagination={false}
                  scroll={{ x: 'max-content' }}
                />
              </Card>
            ),
          },
        ]}
      />
    </div>
  )
}
