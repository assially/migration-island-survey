import { Checkbox, Space, Typography } from 'antd'
import type { CaseLibraryCultureSubmodule, CaseLibraryExportModule } from '../../utils/caseLibraryExport'
import {
  CULTURE_SUBMODULE_LABELS,
  CULTURE_SUBMODULES,
  mergeExportModuleParts,
  splitExportModules,
} from '../../utils/caseLibraryExport'

type Props = {
  value: CaseLibraryExportModule[]
  onChange: (next: CaseLibraryExportModule[]) => void
}

export function CaseLibraryExportModulePicker(props: Props) {
  const { time, space, cultureSubs } = splitExportModules(props.value)

  const setParts = (next: { time: boolean; space: boolean; cultureSubs: CaseLibraryCultureSubmodule[] }) => {
    props.onChange(mergeExportModuleParts(next))
  }

  return (
    <Space direction="vertical" size={8} style={{ width: '100%' }}>
      <Space wrap size={[12, 8]}>
        <Checkbox
          checked={time}
          onChange={(e) => setParts({ time: e.target.checked, space, cultureSubs })}
        >
          时间维度
        </Checkbox>
        <Checkbox
          checked={space}
          onChange={(e) => setParts({ time, space: e.target.checked, cultureSubs })}
        >
          空间维度
        </Checkbox>
      </Space>
      <div>
        <Typography.Text strong style={{ display: 'block', marginBottom: 6 }}>
          文化要素（可选子类）
        </Typography.Text>
        <Checkbox.Group
          style={{ width: '100%' }}
          value={cultureSubs}
          onChange={(keys) =>
            setParts({
              time,
              space,
              cultureSubs: keys as CaseLibraryCultureSubmodule[],
            })
          }
          options={CULTURE_SUBMODULES.map((value) => ({
            value,
            label: CULTURE_SUBMODULE_LABELS[value],
          }))}
        />
      </div>
    </Space>
  )
}
