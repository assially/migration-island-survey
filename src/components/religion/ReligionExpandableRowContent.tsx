import { App, Button, Input, Space, Table, Typography } from 'antd'

import type { ColumnsType } from 'antd/es/table'

import { useCallback, useEffect, useMemo, useState } from 'react'

import { useAuthStore } from '../../stores/useAuthStore'

import type { CeremonyStageGroup } from '../../types/religion'

import { apiUrl } from '../../utils/apiBase'



async function parseApiError(res: Response): Promise<string> {

  try {

    const j = (await res.json()) as { error?: string }

    if (j?.error) return j.error

  } catch {

    /* ignore */

  }

  return `${res.status} ${res.statusText}`

}



function stagesToRows(stages: CeremonyStageGroup[]): { key: string; category: string; stepsLine: string }[] {

  return stages.map((s, i) => ({

    key: `${i}`,

    category: s.category,

    stepsLine: s.steps.join('、'),

  }))

}



function rowsToStages(rows: { category: string; stepsLine: string }[]): CeremonyStageGroup[] {

  return rows

    .map((r) => {

      const cat = r.category.trim()

      const steps = r.stepsLine

        .split(/[,，、;；]/)

        .map((x) => x.trim())

        .filter(Boolean)

      if (!cat && !steps.length) return null

      return { category: cat || '其他', steps }

    })

    .filter((x): x is CeremonyStageGroup => x != null)

}



export function ReligionExpandableRowContent({

  islandCase,

  initialNarrative,

  initialStructured,

  onAfterSave,

}: {

  islandCase: string

  initialNarrative: string

  initialStructured: {

    ceremony_stages: CeremonyStageGroup[]

  } | null

  onAfterSave: () => void

}) {

  const { message } = App.useApp()

  const token = useAuthStore((s) => s.token)

  const [narrative, setNarrative] = useState(initialNarrative)

  const [stageRows, setStageRows] = useState(() =>

    stagesToRows(initialStructured?.ceremony_stages ?? []),

  )

  const [savingText, setSavingText] = useState(false)

  const [previewing, setPreviewing] = useState(false)

  const [savingReligion, setSavingReligion] = useState(false)



  useEffect(() => {

    setNarrative(initialNarrative)

  }, [islandCase, initialNarrative])



  useEffect(() => {

    setStageRows(stagesToRows(initialStructured?.ceremony_stages ?? []))

  }, [islandCase, initialStructured])



  const saveNarrative = useCallback(async () => {

    if (!token) {

      message.warning('请先登录')

      return

    }

    setSavingText(true)

    try {

      const res = await fetch(apiUrl('/api/island-cases/religious-belief'), {

        method: 'PUT',

        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },

        body: JSON.stringify({

          island_case: islandCase,

          religious_belief_text: narrative,

        }),

      })

      if (!res.ok) throw new Error(await parseApiError(res))

      message.success('已保存宗教信仰原文至主表')

      onAfterSave()

    } catch (e) {

      message.error(e instanceof Error ? e.message : '保存失败')

    } finally {

      setSavingText(false)

    }

  }, [token, narrative, islandCase, message, onAfterSave])



  const runPreview = useCallback(async () => {

    if (!token) {

      message.warning('请先登录')

      return

    }

    const text = narrative.trim()

    if (!text) {

      message.warning('请先填写或保留原文')

      return

    }

    setPreviewing(true)

    try {

      const res = await fetch(apiUrl('/api/island-cases/religious-belief/ai-preview'), {

        method: 'POST',

        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },

        body: JSON.stringify({ religious_belief_text: text }),

      })

      const j = (await res.json()) as {

        error?: string

        ceremony_stages?: CeremonyStageGroup[]

      }

      if (!res.ok) throw new Error(j.error ?? (await parseApiError(res)))

      setStageRows(stagesToRows(Array.isArray(j.ceremony_stages) ? j.ceremony_stages : []))

      message.success('已生成预览（未写入数据库，可编辑后确认）')

    } catch (e) {

      message.error(e instanceof Error ? e.message : '预览失败')

    } finally {

      setPreviewing(false)

    }

  }, [token, narrative, message])



  const saveStructured = useCallback(async () => {

    if (!token) {

      message.warning('请先登录')

      return

    }

    setSavingReligion(true)

    try {

      const religious_belief_structured = {

        preservation_level: null,

        central_surrounding_diff: null,

        ceremony_stages: rowsToStages(stageRows),

      }

      const res = await fetch(apiUrl('/api/island-cases/religious-belief/ai-save'), {

        method: 'POST',

        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },

        body: JSON.stringify({

          island_case: islandCase,

          religious_belief_structured,

        }),

      })

      const j = (await res.json()) as { error?: string }

      if (!res.ok) throw new Error(j.error ?? (await parseApiError(res)))

      message.success('已写入 religion 表')

      onAfterSave()

    } catch (e) {

      message.error(e instanceof Error ? e.message : '保存失败')

    } finally {

      setSavingReligion(false)

    }

  }, [token, islandCase, stageRows, message, onAfterSave])



  const aiSaveFromText = useCallback(async () => {

    if (!token) {

      message.warning('请先登录')

      return

    }

    const text = narrative.trim()

    if (!text) {

      message.warning('原文为空，无法归纳')

      return

    }

    setSavingReligion(true)

    try {

      const res = await fetch(apiUrl('/api/island-cases/religious-belief/ai-save'), {

        method: 'POST',

        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },

        body: JSON.stringify({

          island_case: islandCase,

          religious_belief_text: text,

        }),

      })

      const j = (await res.json()) as {

        error?: string

        ceremony_stages?: CeremonyStageGroup[]

      }

      if (!res.ok) throw new Error(j.error ?? (await parseApiError(res)))

      setStageRows(stagesToRows(Array.isArray(j.ceremony_stages) ? j.ceremony_stages : []))

      message.success('已归纳并写入 religion 表')

      onAfterSave()

    } catch (e) {

      message.error(e instanceof Error ? e.message : '写入失败')

    } finally {

      setSavingReligion(false)

    }

  }, [token, narrative, islandCase, message, onAfterSave])



  const stageColumns: ColumnsType<{ key: string; category: string; stepsLine: string }> = useMemo(

    () => [

      {

        title: '仪式大类',

        dataIndex: 'category',

        width: 160,

        render: (_v, record) => (

          <Input

            size="small"

            value={record.category}

            placeholder="如：祖先祭祀"

            disabled={!token}

            onChange={(e) => {

              const v = e.target.value

              setStageRows((prev) =>

                prev.map((r) => (r.key === record.key ? { ...r, category: v } : r)),

              )

            }}

          />

        ),

      },

      {

        title: '环节（顿号或逗号分隔）',

        dataIndex: 'stepsLine',

        render: (_v, record) => (

          <Input

            size="small"

            value={record.stepsLine}

            placeholder="清明祭扫、中元祭祖"

            disabled={!token}

            onChange={(e) => {

              const v = e.target.value

              setStageRows((prev) =>

                prev.map((r) => (r.key === record.key ? { ...r, stepsLine: v } : r)),

              )

            }}

          />

        ),

      },

      {

        title: '',

        key: 'act',

        width: 72,

        render: (_v, record) => (

          <Button

            type="link"

            size="small"

            danger

            disabled={!token}

            onClick={() =>

              setStageRows((prev) => prev.filter((r) => r.key !== record.key))

            }

          >

            删除

          </Button>

        ),

      },

    ],

    [token],

  )



  return (

    <div style={{ maxWidth: 'min(100%, 1280px)' }}>

      <Typography.Text strong style={{ display: 'block', marginBottom: 8 }}>

        宗教信仰（原文）

      </Typography.Text>

      <Input.TextArea

        value={narrative}

        onChange={(e) => setNarrative(e.target.value)}

        placeholder="宗教信仰维度正文"

        disabled={!token}

        autoSize={{ minRows: 4, maxRows: 22 }}

        style={{ width: '100%' }}

      />

      <Space style={{ marginTop: 8 }} wrap>

        <Button

          size="small"

          type="primary"

          loading={savingText}

          disabled={!token}

          onClick={() => void saveNarrative()}

        >

          保存原文

        </Button>

      </Space>



      <Typography.Paragraph type="secondary" style={{ marginTop: 16, marginBottom: 8 }}>

        结构化归纳（religion 表）：仪式环节。可先「AI 预览」再编辑确认写入，或「AI 归纳并直接入库」。

      </Typography.Paragraph>

      <Space style={{ marginBottom: 8 }} wrap>

        <Button size="small" loading={previewing} disabled={!token} onClick={() => void runPreview()}>

          AI 预览（不写入）

        </Button>

        <Button size="small" loading={savingReligion} disabled={!token} onClick={() => void aiSaveFromText()}>

          AI 归纳并写入 religion 表

        </Button>

        <Button

          size="small"

          type="primary"

          loading={savingReligion}

          disabled={!token}

          onClick={() => void saveStructured()}

        >

          确认当前表单写入 religion 表

        </Button>

      </Space>



      <Typography.Text strong style={{ display: 'block', marginBottom: 8 }}>

        仪式环节

      </Typography.Text>

      <Table

        size="small"

        pagination={false}

        rowKey="key"

        columns={stageColumns}

        dataSource={stageRows}

        locale={{ emptyText: '暂无环节，可点击下方添加' }}

      />

      <Button

        size="small"

        style={{ marginTop: 8 }}

        disabled={!token}

        onClick={() =>

          setStageRows((prev) => [

            ...prev,

            { key: `n-${Date.now()}`, category: '', stepsLine: '' },

          ])

        }

      >

        添加仪式大类

      </Button>

    </div>

  )

}

