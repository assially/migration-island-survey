import { Alert, Button, Card, Input, Space, Table, Tabs, Typography, message } from 'antd'
import type { ColumnsType } from 'antd/es/table'
import { useMemo, useState } from 'react'
import { exportByCases, exportByModules, triggerDownload } from '../api/exportReport'
import { fetchReportExportSupportData } from '../api/reportExportSupport'
import { CaseLibraryExportModulePicker } from '../components/caseLibrary/CaseLibraryExportModulePicker'
import { useIslandCases } from '../hooks/useIslandCases'
import { CASE_NAME_KEY, MIGRATION_TYPE_KEY } from '../types/islandCase'
import { enrichReportExportXlsxBlob, type ReportExportModuleSpec } from '../utils/enrichReportExportXlsx'
import { CULTURE_SUBMODULES, type CaseLibraryExportModule } from '../utils/caseLibraryExport'

type TabKey = 'by-case' | 'by-module'

const DEFAULT_EXPORT_MODULES: CaseLibraryExportModule[] = ['time', 'space', ...CULTURE_SUBMODULES]

export function ReportExportPage() {
  const { data, loading, error } = useIslandCases()
  const [activeTab, setActiveTab] = useState<TabKey>('by-case')
  const [exporting, setExporting] = useState(false)
  const [caseQuery, setCaseQuery] = useState('')
  const [selectedCaseNames, setSelectedCaseNames] = useState<string[]>([])
  const [selectedModules, setSelectedModules] = useState<CaseLibraryExportModule[]>([...DEFAULT_EXPORT_MODULES])
  /** 按个案导出：每个已选个案一套分析模块 */
  const [caseModulesByName, setCaseModulesByName] = useState<Record<string, CaseLibraryExportModule[]>>({})
  const [selectedModuleCaseNames, setSelectedModuleCaseNames] = useState<string[]>([])

  const allCases = useMemo(() => data?.cases ?? [], [data?.cases])
  const allCaseNames = useMemo(
    () =>
      allCases
        .map((c) => c[CASE_NAME_KEY])
        .filter(Boolean)
        .sort((a, b) => a.localeCompare(b, 'zh-Hans-CN')),
    [allCases],
  )
  const filteredCaseNames = useMemo(() => {
    const q = caseQuery.trim()
    if (!q) return allCaseNames
    return allCaseNames.filter((n) => n.includes(q))
  }, [allCaseNames, caseQuery])
  const caseTableData = useMemo(() => {
    const set = new Set(filteredCaseNames)
    return allCases
      .filter((c) => set.has(c[CASE_NAME_KEY]))
      .map((c) => ({
        key: c[CASE_NAME_KEY],
        name: c[CASE_NAME_KEY],
        type: (c[MIGRATION_TYPE_KEY] ?? '').toString().trim() || '—',
      }))
  }, [allCases, filteredCaseNames])
  const columns: ColumnsType<{ key: string; name: string; type: string }> = useMemo(
    () => [
      { title: '个案名称', dataIndex: 'name', key: 'name', ellipsis: true },
      { title: '移民类型', dataIndex: 'type', key: 'type', width: 140, ellipsis: true },
    ],
    [],
  )

  const setSelectedCasesWithDefaults = (nextKeys: string[]) => {
    setSelectedCaseNames(nextKeys)
    setCaseModulesByName((prev) => {
      const next: Record<string, CaseLibraryExportModule[]> = {}
      for (const k of nextKeys) {
        next[k] = prev[k] ?? [...DEFAULT_EXPORT_MODULES]
      }
      return next
    })
  }

  const exportNow = async () => {
    if (activeTab === 'by-case' && !selectedCaseNames.length) {
      message.error('请先勾选要导出的个案')
      return
    }
    if (activeTab === 'by-case') {
      for (const name of selectedCaseNames) {
        const mods = caseModulesByName[name]
        if (!mods?.length) {
          message.error(`请为个案「${name}」至少选择一个分析模块`)
          return
        }
      }
    }
    if (activeTab === 'by-module' && !selectedModules.length) {
      message.error('请至少选择一个导出模块')
      return
    }
    if (activeTab === 'by-module' && !selectedModuleCaseNames.length) {
      message.error('请至少选择一个个案')
      return
    }
    setExporting(true)
    try {
      const { blob: rawBlob, filename } =
        activeTab === 'by-case'
          ? await exportByCases({
              caseExports: selectedCaseNames.map((caseName) => ({
                caseName,
                modules: caseModulesByName[caseName] ?? [...DEFAULT_EXPORT_MODULES],
              })),
            })
          : await exportByModules(selectedModules, selectedModuleCaseNames)

      const moduleSpec: ReportExportModuleSpec =
        activeTab === 'by-case'
          ? {
              kind: 'per-case',
              caseExports: selectedCaseNames.map((caseName) => ({
                caseName,
                modules: caseModulesByName[caseName] ?? [...DEFAULT_EXPORT_MODULES],
              })),
            }
          : { kind: 'batch', caseNames: selectedModuleCaseNames, modules: selectedModules }

      const support = await fetchReportExportSupportData()
      const blob = await enrichReportExportXlsxBlob(rawBlob, {
        allCases,
        locations: support.locations,
        religionRows: support.religionRows,
        artRows: support.artRows,
        moduleSpec,
      })
      triggerDownload(blob, filename)
      message.success('导出完成')
    } catch (e) {
      message.error(e instanceof Error ? e.message : String(e))
    } finally {
      setExporting(false)
    }
  }

  return (
    <div>
      <Typography.Title level={4} style={{ marginTop: 0 }}>
        报表导出
      </Typography.Title>
      <Typography.Paragraph type="secondary" style={{ marginTop: 0 }}>
        {
          '工作簿在服务端数据表（与各模块数据源一致）基础上，若勾选「宗教信仰」或「艺术文化」，会额外加入与各分析页导出 CSV/Excel 相同列的分析归纳表。历史脉络、空间与地理、建筑对比、饮食矩阵等页面的打印/导出 PDF 为版面截图，请在对应功能页单独导出。'
        }
      </Typography.Paragraph>
      {error ? (
        <Alert type="error" message={error.message} showIcon />
      ) : (
        <Card
          loading={loading}
          extra={
            <Button type="primary" loading={exporting} onClick={exportNow}>
              开始导出
            </Button>
          }
        >
          <Tabs
            activeKey={activeTab}
            onChange={(k) => setActiveTab(k as TabKey)}
            items={[
              {
                key: 'by-case',
                label: '按个案批量导出',
                children: (
                  <Space direction="vertical" style={{ width: '100%' }} size={10}>
                    <Space wrap>
                      <Input
                        allowClear
                        placeholder="搜索个案名称"
                        value={caseQuery}
                        onChange={(e) => setCaseQuery(e.target.value)}
                        style={{ width: 260 }}
                      />
                      <Button
                        onClick={() => setSelectedCasesWithDefaults(filteredCaseNames)}
                        disabled={!filteredCaseNames.length}
                      >
                        全选（当前筛选）
                      </Button>
                      <Button onClick={() => setSelectedCasesWithDefaults([])} disabled={!selectedCaseNames.length}>
                        清空
                      </Button>
                      <Typography.Text type="secondary">
                        已选 {selectedCaseNames.length} / {allCaseNames.length}
                      </Typography.Text>
                    </Space>
                    <Table
                      size="small"
                      rowKey="key"
                      columns={columns}
                      dataSource={caseTableData}
                      pagination={{ pageSize: 10, showSizeChanger: false }}
                      scroll={{ y: 400 }}
                      rowSelection={{
                        selectedRowKeys: selectedCaseNames,
                        onChange: (keys) => setSelectedCasesWithDefaults(keys.map(String)),
                      }}
                      expandable={{
                        expandedRowKeys: selectedCaseNames,
                        showExpandColumn: false,
                        onExpandedRowsChange: () => {},
                        expandedRowRender: (record) => (
                          <div
                            style={{
                              padding: '10px 12px 12px 12px',
                              background: 'var(--ant-color-fill-quaternary, rgba(0,0,0,0.02))',
                              borderRadius: 6,
                            }}
                          >
                            <Typography.Text type="secondary" style={{ display: 'block', marginBottom: 8 }}>
                              本个案导出维度（基础信息表始终包含该个案）
                            </Typography.Text>
                            <CaseLibraryExportModulePicker
                              value={caseModulesByName[record.name] ?? [...DEFAULT_EXPORT_MODULES]}
                              onChange={(next) =>
                                setCaseModulesByName((m) => ({
                                  ...m,
                                  [record.name]: next,
                                }))
                              }
                            />
                          </div>
                        ),
                      }}
                    />
                    <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                      勾选个案后，该行下方自动展开维度选择；各表仅包含勾选了对应维度的个案数据。勾选宗教信仰 / 艺术文化时，另含与对应分析页导出一致的分析表。
                    </Typography.Text>
                  </Space>
                ),
              },
              {
                key: 'by-module',
                label: '按模块批量导出',
                children: (
                  <Space direction="vertical" style={{ width: '100%' }} size={10}>
                    <CaseLibraryExportModulePicker value={selectedModules} onChange={setSelectedModules} />
                    <Typography.Text type="secondary">
                      已选导出项：{selectedModules.length} 个。请在下方选择要导出的个案（基础信息始终导出）。
                    </Typography.Text>
                    <Space wrap>
                      <Button
                        onClick={() => setSelectedModuleCaseNames(filteredCaseNames)}
                        disabled={!filteredCaseNames.length}
                      >
                        全选个案（当前筛选）
                      </Button>
                      <Button
                        onClick={() => setSelectedModuleCaseNames([])}
                        disabled={!selectedModuleCaseNames.length}
                      >
                        清空个案
                      </Button>
                      <Typography.Text type="secondary">
                        已选个案 {selectedModuleCaseNames.length} / {allCaseNames.length}
                      </Typography.Text>
                    </Space>
                    <Table
                      size="small"
                      rowKey="key"
                      columns={columns}
                      dataSource={caseTableData}
                      pagination={{ pageSize: 10, showSizeChanger: false }}
                      scroll={{ y: 380 }}
                      rowSelection={{
                        selectedRowKeys: selectedModuleCaseNames,
                        onChange: (keys) => setSelectedModuleCaseNames(keys.map(String)),
                      }}
                    />
                  </Space>
                ),
              },
            ]}
          />
        </Card>
      )}
    </div>
  )
}
