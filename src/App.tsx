import { App as AntApp, ConfigProvider } from 'antd'
import zhCN from 'antd/locale/zh_CN'
import { humanitiesMinimalTheme } from './theme/humanitiesMinimalTheme'
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import { ProtectedRoute } from './components/ProtectedRoute'
import { SuperAdminRoute } from './components/SuperAdminRoute'
import { MainLayout } from './layouts/MainLayout'
import { AdminUserManagementPage } from './pages/AdminUserManagementPage'
import { ForgotPasswordPage } from './pages/ForgotPasswordPage'
import { CaseLibraryPage } from './pages/CaseLibraryPage'
import { ChartsPage } from './pages/ChartsPage'
import { Home } from './pages/Home'
import { LoginPage } from './pages/LoginPage'
import { PlaceholderPage } from './pages/PlaceholderPage'
import { RegisterPage } from './pages/RegisterPage'
import { ReportExportPage } from './pages/ReportExportPage'
import { ResourceUploadPage } from './pages/ResourceUploadPage'
import { SpatialAnalysisPage } from './pages/SpatialAnalysisPage'
import { TimelinePage } from './pages/TimelinePage'

export default function App() {
  return (
    <ConfigProvider locale={zhCN} theme={humanitiesMinimalTheme}>
      <AntApp>
        <BrowserRouter>
          <Routes>
            <Route path="/login" element={<LoginPage />} />
            <Route path="/register" element={<RegisterPage />} />
            <Route path="/forgot-password" element={<ForgotPasswordPage />} />
            <Route element={<ProtectedRoute />}>
              <Route element={<MainLayout />}>
                <Route index element={<Home />} />
                <Route path="data" element={<CaseLibraryPage />} />
                <Route path="resources/import" element={<ResourceUploadPage />} />
                <Route path="spatial" element={<SpatialAnalysisPage />} />
                <Route path="timeline" element={<TimelinePage />} />
                <Route path="charts" element={<ChartsPage />} />
                <Route path="charts/diet" element={<ChartsPage />} />
                <Route path="charts/architecture" element={<ChartsPage />} />
                <Route path="charts/language" element={<ChartsPage />} />
                <Route path="charts/ritual" element={<ChartsPage />} />
                <Route path="charts/religion" element={<ChartsPage />} />
                <Route path="charts/art" element={<ChartsPage />} />
                <Route path="admin/pending" element={<Navigate to="/admin/users" replace />} />
                <Route element={<SuperAdminRoute />}>
                  <Route path="admin/users" element={<AdminUserManagementPage />} />
                </Route>
                <Route
                  path="reports"
                  element={<ReportExportPage />}
                />
                <Route
                  path="settings"
                  element={<PlaceholderPage title="系统设置" />}
                />
                <Route path="*" element={<Navigate to="/" replace />} />
              </Route>
            </Route>
          </Routes>
        </BrowserRouter>
      </AntApp>
    </ConfigProvider>
  )
}
