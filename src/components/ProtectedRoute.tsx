import { useEffect } from 'react'
import { Navigate, Outlet, useLocation } from 'react-router-dom'
import { fetchMe } from '../api/auth'
import { useAuthStore } from '../stores/useAuthStore'

export function ProtectedRoute() {
  const token = useAuthStore((s) => s.token)
  const clear = useAuthStore((s) => s.clear)
  const setAuth = useAuthStore((s) => s.setAuth)
  const location = useLocation()

  useEffect(() => {
    if (!token) return
    let cancelled = false
    ;(async () => {
      try {
        const { user } = await fetchMe(token)
        if (!cancelled) setAuth(token, user)
      } catch {
        if (!cancelled) clear()
      }
    })()
    return () => {
      cancelled = true
    }
  }, [token, clear, setAuth])

  if (!token) {
    return (
      <Navigate to="/login" state={{ from: location.pathname }} replace />
    )
  }

  return <Outlet />
}
