/** 移民类型与地图阴影（行政区/兜底圆）描边及填充色一致（供图例等复用） */
export const MIGRATION_TYPE_SHADOW_COLORS: Record<string, string> = {
  军屯: '#1677ff',
  民屯: '#389e0d',
  商屯: '#d46b08',
}

export const MIGRATION_TYPE_SHADOW_FALLBACK = '#8c8c8c'

export function colorForMigrationType(
  migrationType: string | null | undefined,
): string {
  const t = (migrationType ?? '').trim()
  return MIGRATION_TYPE_SHADOW_COLORS[t] ?? MIGRATION_TYPE_SHADOW_FALLBACK
}
