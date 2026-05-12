import { Button, Input, Modal, Space, Table, Tabs, Typography, message } from 'antd'
import type { ColumnsType } from 'antd/es/table'
import { useMemo, useState } from 'react'
import { exportByCases, exportByModules, triggerDownload } from '../../api/exportReport'
import { fetchReportExportSupportData } from '../../api/reportExportSupport'
import type { IslandCaseRow } from '../../types/islandCase'
import { CASE_NAME_KEY, MIGRATION_TYPE_KEY } from '../../types/islandCase'
import { enrichReportExportXlsxBlob, type ReportExportModuleSpec } from '../../utils/enrichReportExportXlsx'
import { CULTURE_SUBMODULES, type CaseLibraryExportModule } from '../../utils/caseLibraryExport'
import { CaseLibraryExportModulePicker } from './CaseLibraryExportModulePicker'

type Props = {
  cases: IslandCaseRow[]
  loading?: boolean
}

type TabKey = 'by-case' | 'by-module'

const DEFAULT_EXPORT_MODULES: CaseLibraryExportModule[] = ['time', 'space', ...CULTURE_SUBMODULES]

export function CaseLibraryExportModalButton(props: Props) {
  const [open, setOpen] = useState(false)
  const [activeTab, setActiveTab] = useState<TabKey>('by-case')
  const [loading, setLoading] = useState(false)

  const [caseQuery, setCaseQuery] = useState('')
  const [selectedCaseNames, setSelectedCaseNames] = useState<string[]>([])
  const [selectedModules, setSelectedModules] = useState<CaseLibraryExportModule[]>([...DEFAULT_EXPORT_MODULES])
  const [caseModulesByName, setCaseModulesByName] = useState<Record<string, CaseLibraryExportModule[]>>({})
  const [selectedModuleCaseNames, setSelectedModuleCaseNames] = useState<string[]>([])

  const allCaseNames = useMemo(() => {
    return props.cases
      .map((c) => c[CASE_NAME_KEY])
      .filter(Boolean)
      .sort((a, b) => a.localeCompare(b, 'zh-Hans-CN'))
  }, [props.cases])

  const filteredCaseNames = useMemo(() => {
    const q = caseQuery.trim()
    if (!q) return allCaseNames
    return allCaseNames.filter((n) => n.includes(q))
  }, [allCaseNames, caseQuery])

  const caseTableData = useMemo(() => {
    const set = new Set(filteredCaseNames)
    return props.cases
      .filter((c) => set.has(c[CASE_NAME_KEY]))
      .map((c) => ({
        key: c[CASE_NAME_KEY],
        name: c[CASE_NAME_KEY],
        type: (c[MIGRATION_TYPE_KEY] ?? '').toString().trim() || '—',
      }))
  }, [props.cases, filteredCaseNames])

  const columns: ColumnsType<{ key: string; name: string; type: string }> = useMemo(
    () => [
      { title: '个案名称', dataIndex: 'name', key: 'name', ellipsis: true },
      { title: '移民类型', dataIndex: 'type', key: 'type', width: 140, ellipsis: true },
    ],
    [],
  )

  const selectedCountLabel = useMemo(() => {
    if (activeTab === 'by-case') return `已选 ${selectedCaseNames.length} / ${allCaseNames.length}`
    return `已选 ${selectedModuleCaseNames.length} / ${allCaseNames.length} 个案`
  }, [activeTab, selectedCaseNames.length, selectedModuleCaseNames.length, allCaseNames.length])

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
      message.error(activeTab === 'by-case' ? '请先勾选要导出的个案' : '暂无可导出的个案')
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

    setLoading(true)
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
        allCases: props.cases,
        locations: support.locations,
        religionRows: support.religionRows,
        artRows: support.artRows,
        moduleSpec,
      })
      triggerDownload(blob, filename)
      message.success('导出完成')
      setOpen(false)
    } catch (e) {
      message.error(e instanceof Error ? e.message : String(e))
    } finally {
      setLoading(false)
    }
  }

  return (
    <>
      <Button onClick={() => setOpen(true)} disabled={props.loading}>
        导出报表
      </Button>
      <Modal
        title="导出报表"
        open={open}
        okText="开始导出"
        cancelText="取消"
        confirmLoading={loading}
        onCancel={() => setOpen(false)}
        onOk={exportNow}
        width={860}
        centered
        destroyOnHidden
      >
        <Space direction="vertical" style={{ width: '100%' }} size={12}>
          <Typography.Text type="secondary">{selectedCountLabel}</Typography.Text>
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
                    </Space>
                    <Table
                      size="small"
                      rowKey="key"
                      columns={columns}
                      dataSource={caseTableData}
                      pagination={{ pageSize: 8, showSizeChanger: false }}
                      scroll={{ y: 320 }}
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
                              本个案导出维度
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
                      勾选个案后该行下方展开维度；各表仅包含勾选了对应维度的个案。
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
                    <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                      先选择分析模块，再在下方选择需要导出的个案。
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
                    </Space>
                    <Table
                      size="small"
                      rowKey="key"
                      columns={columns}
                      dataSource={caseTableData}
                      pagination={{ pageSize: 8, showSizeChanger: false }}
                      scroll={{ y: 280 }}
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
        </Space>
      </Modal>
    </>
  )
}

