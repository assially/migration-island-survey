import { Navigate, Outlet, useLocation } from 'react-router-dom'
import { useAuthStore } from '../stores/useAuthStore'

/** 数据分析模块：仅超级管理员可访问用户管理（研究人员与其他角色不可见、不可直达路由） */
export function SuperAdminRoute() {
  const user = useAuthStore((s) => s.user)
  const location = useLocation()

  if (!user) {
    return <Navigate to="/login" state={{ from: location.pathname }} replace />
  }
  if (user.role !== 'super_admin') {
    return <Navigate to="/" replace />
  }
  return <Outlet />
}
