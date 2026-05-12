import { App, Button, Card, Input, theme, Typography } from 'antd'
import { InfoCircleOutlined } from '@ant-design/icons'
import { useCallback, useEffect, useState, type CSSProperties } from 'react'
import { useAuthStore } from '../../stores/useAuthStore'
import {
  CASE_NAME_KEY,
  HISTORY_KEY,
  LOCATION_KEY,
  MIGRATION_TYPE_KEY,
  type IslandCaseRow,
} from '../../types/islandCase'
import { apiUrl } from '../../utils/apiBase'

async function parseApiError(res: Response): Promise<string> {
  try {
    const j = (await res.json()) as { error?: string; hint?: string }
    if (j?.error) return j.hint ? `${j.error}（${j.hint}）` : j.error
  } catch {
    /* ignore */
  }
  return `${res.status} ${res.statusText}`
}

type SaveKey =
  | 'migration'
  | 'location'
  | 'history'
  | 'architecture'
  | 'diet'
  | 'language'
  | 'lifeRitual'
  | 'religion'
  | 'art'

/** 与个案库表头文化列色系呼应的细色条 */
const ACCENT: Record<SaveKey, string> = {
  migration: '#1677ff',
  location: '#13c2c2',
  history: '#fa8c16',
  architecture: '#2f54eb',
  diet: '#13c2c2',
  language: '#597ef7',
  lifeRitual: '#722ed1',
  religion: '#eb2f96',
  art: '#faad14',
}

function FieldBlock({
  fieldKey,
  label,
  hint,
  value,
  onChange,
  disabled,
  onSave,
  saving,
  minRows = 3,
}: {
  fieldKey: SaveKey
  label: string
  hint?: string
  value: string
  onChange: (v: string) => void
  disabled: boolean
  onSave: () => void
  saving: boolean
  minRows?: number
}) {
  const { token } = theme.useToken()
  const accent = ACCENT[fieldKey]

  const cardStyle: CSSProperties = {
    height: '100%',
    borderRadius: token.borderRadiusLG,
    overflow: 'hidden',
    border: `1px solid ${token.colorBorderSecondary}`,
    boxShadow: token.boxShadowTertiary,
  }

  return (
    <Card
      size="small"
      variant="borderless"
      style={cardStyle}
      styles={{
        header: {
          minHeight: 40,
          padding: '10px 14px',
          borderBottom: `1px solid ${token.colorSplit}`,
          background: token.colorFillAlter,
        },
        body: { padding: '12px 14px 14px' },
      }}
      title={
        <span
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: 8,
            fontSize: 13,
            fontWeight: 600,
            color: token.colorTextHeading,
          }}
        >
          <span
            aria-hidden
            style={{
              width: 3,
              height: 14,
              borderRadius: 2,
              background: accent,
              flexShrink: 0,
            }}
          />
          {label}
        </span>
      }
      extra={
        <Button
          type="link"
          size="small"
          loading={saving}
          disabled={disabled}
          onClick={onSave}
          style={{ padding: '0 4px', height: 'auto', fontWeight: 500 }}
        >
          保存
        </Button>
      }
    >
      {hint ? (
        <Typography.Paragraph
          type="secondary"
          style={{
            marginBottom: 10,
            fontSize: 12,
            lineHeight: 1.55,
            color: token.colorTextSecondary,
          }}
        >
          {hint}
        </Typography.Paragraph>
      ) : null}
      <Input.TextArea
        value={value}
        onChange={(e) => onChange(e.target.value)}
        disabled={disabled}
        autoSize={{ minRows, maxRows: 16 }}
        variant="filled"
        style={{ width: '100%', fontSize: 13, lineHeight: 1.65 }}
      />
    </Card>
  )
}

export function CaseLibraryExpandedRow({
  record,
  onSaved,
  embedded,
}: {
  record: IslandCaseRow
  onSaved: () => void
  /** 置于 Modal 内时去掉外层壳，避免与弹窗边框叠套 */
  embedded?: boolean
}) {
  const { message } = App.useApp()
  const { token } = theme.useToken()
  const tokenAuth = useAuthStore((s) => s.token)
  const caseName = record[CASE_NAME_KEY]

  const [migration, setMigration] = useState(() => String(record[MIGRATION_TYPE_KEY] ?? ''))
  const [location, setLocation] = useState(() => String(record[LOCATION_KEY] ?? ''))
  const [history, setHistory] = useState(() => String(record[HISTORY_KEY] ?? ''))
  const [architecture, setArchitecture] = useState(() => String(record['建筑'] ?? ''))
  const [diet, setDiet] = useState(() => String(record['饮食'] ?? ''))
  const [language, setLanguage] = useState(() => String(record['语言'] ?? ''))
  const [lifeRitual, setLifeRitual] = useState(() => String(record['人生仪礼'] ?? ''))
  const [religion, setReligion] = useState(() => String(record['宗教信仰'] ?? ''))
  const [art, setArt] = useState(() => String(record['艺术'] ?? ''))
  const [saving, setSaving] = useState<SaveKey | null>(null)

  useEffect(() => {
    setMigration(String(record[MIGRATION_TYPE_KEY] ?? ''))
    setLocation(String(record[LOCATION_KEY] ?? ''))
    setHistory(String(record[HISTORY_KEY] ?? ''))
    setArchitecture(String(record['建筑'] ?? ''))
    setDiet(String(record['饮食'] ?? ''))
    setLanguage(String(record['语言'] ?? ''))
    setLifeRitual(String(record['人生仪礼'] ?? ''))
    setReligion(String(record['宗教信仰'] ?? ''))
    setArt(String(record['艺术'] ?? ''))
  }, [
    caseName,
    record[MIGRATION_TYPE_KEY],
    record[LOCATION_KEY],
    record[HISTORY_KEY],
    record['建筑'],
    record['饮食'],
    record['语言'],
    record['人生仪礼'],
    record['宗教信仰'],
    record['艺术'],
  ])

  const runSave = useCallback(
    async (key: SaveKey) => {
      if (!tokenAuth) {
        message.warning('请先登录后再保存')
        return
      }
      setSaving(key)
      try {
        let path = ''
        let body: Record<string, string> = { island_case: caseName }
        switch (key) {
          case 'migration':
            path = '/api/island-cases/migration-type'
            body = { ...body, migration_type: migration }
            break
          case 'location':
            path = '/api/island-cases/location'
            body = { ...body, location_text: location }
            break
          case 'history':
            path = '/api/island-cases/history'
            body = { ...body, history_text: history }
            break
          case 'architecture':
            path = '/api/island-cases/architecture'
            body = { ...body, architecture_text: architecture }
            break
          case 'diet':
            path = '/api/island-cases/diet'
            body = { ...body, diet_text: diet }
            break
          case 'language':
            path = '/api/island-cases/language'
            body = { ...body, language_text: language }
            break
          case 'lifeRitual':
            path = '/api/island-cases/life-ritual'
            body = { ...body, life_ritual_text: lifeRitual }
            break
          case 'religion':
            path = '/api/island-cases/religious-belief'
            body = { ...body, religious_belief_text: religion }
            break
          case 'art':
            path = '/api/island-cases/art-culture'
            body = { ...body, art_culture_text: art }
            break
          default:
            return
        }
        const res = await fetch(apiUrl(path), {
          method: 'PUT',
          headers: { Authorization: `Bearer ${tokenAuth}`, 'Content-Type': 'application/json' },
          body: JSON.stringify(body),
        })
        if (!res.ok) throw new Error(await parseApiError(res))
        message.success('已保存')
        onSaved()
      } catch (e) {
        message.error(e instanceof Error ? e.message : '保存失败')
      } finally {
        setSaving(null)
      }
    },
    [
      tokenAuth,
      caseName,
      migration,
      location,
      history,
      architecture,
      diet,
      language,
      lifeRitual,
      religion,
      art,
      message,
      onSaved,
    ],
  )

  const disabled = !tokenAuth

  const shell: CSSProperties = embedded
    ? { width: '100%', minWidth: 0, padding: 0 }
    : {
        width: '100%',
        minWidth: 0,
        padding: '8px 8px 12px 20px',
        borderRadius: token.borderRadiusLG,
        background: token.colorFillAlter,
        border: `1px solid ${token.colorBorderSecondary}`,
      }

  const grid: CSSProperties = {
    display: 'grid',
    gridTemplateColumns: 'repeat(auto-fill, minmax(min(100%, 300px), 1fr))',
    gap: token.marginMD,
    alignItems: 'stretch',
  }

  return (
    <div style={shell}>
      <div
        style={{
          display: 'flex',
          alignItems: 'flex-start',
          gap: 10,
          marginBottom: token.marginMD,
          padding: embedded ? '0 0 8px' : '10px 12px',
          borderRadius: embedded ? 0 : token.borderRadius,
          background: embedded ? 'transparent' : token.colorBgContainer,
          border: embedded ? 'none' : `1px solid ${token.colorBorderSecondary}`,
        }}
      >
        <InfoCircleOutlined
          style={{
            color: token.colorPrimary,
            marginTop: embedded ? 2 : 3,
            flexShrink: 0,
          }}
        />
        <Typography.Paragraph
          type="secondary"
          style={{
            marginBottom: 0,
            fontSize: 12,
            lineHeight: 1.65,
            color: token.colorTextSecondary,
          }}
        >
          以下为与表格列对应的主表原文。登录后可编辑，各卡片右上角保存。保存饮食正文会同步提取关键词。
        </Typography.Paragraph>
      </div>

      <div style={grid}>
        <FieldBlock
          fieldKey="migration"
          label="移民类型"
          value={migration}
          onChange={setMigration}
          disabled={disabled}
          onSave={() => runSave('migration')}
          saving={saving === 'migration'}
          minRows={2}
        />
        <FieldBlock
          fieldKey="location"
          label="地理位置信息"
          hint="表格「地理位置」列若显示省份来自空间库；此处为个案主表中的地理位置原文。"
          value={location}
          onChange={setLocation}
          disabled={disabled}
          onSave={() => runSave('location')}
          saving={saving === 'location'}
        />
        <FieldBlock
          fieldKey="history"
          label="历史脉络梳理"
          value={history}
          onChange={setHistory}
          disabled={disabled}
          onSave={() => runSave('history')}
          saving={saving === 'history'}
        />
        <FieldBlock
          fieldKey="architecture"
          label="建筑"
          value={architecture}
          onChange={setArchitecture}
          disabled={disabled}
          onSave={() => runSave('architecture')}
          saving={saving === 'architecture'}
        />
        <FieldBlock
          fieldKey="diet"
          label="饮食"
          value={diet}
          onChange={setDiet}
          disabled={disabled}
          onSave={() => runSave('diet')}
          saving={saving === 'diet'}
        />
        <FieldBlock
          fieldKey="language"
          label="语言"
          value={language}
          onChange={setLanguage}
          disabled={disabled}
          onSave={() => runSave('language')}
          saving={saving === 'language'}
        />
        <FieldBlock
          fieldKey="lifeRitual"
          label="人生仪礼"
          value={lifeRitual}
          onChange={setLifeRitual}
          disabled={disabled}
          onSave={() => runSave('lifeRitual')}
          saving={saving === 'lifeRitual'}
        />
        <FieldBlock
          fieldKey="religion"
          label="宗教信仰"
          value={religion}
          onChange={setReligion}
          disabled={disabled}
          onSave={() => runSave('religion')}
          saving={saving === 'religion'}
        />
        <FieldBlock
          fieldKey="art"
          label="艺术"
          value={art}
          onChange={setArt}
          disabled={disabled}
          onSave={() => runSave('art')}
          saving={saving === 'art'}
        />
      </div>
    </div>
  )
}
