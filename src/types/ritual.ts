export type CeremonyStageGroup = {
  category: string
  steps: string[]
}

export type RitualRow = {
  island_case: string
  preservation_level: string | null
  central_surrounding_diff: string | null
  ceremony_stages: CeremonyStageGroup[]
  updated_at?: string | null
}
