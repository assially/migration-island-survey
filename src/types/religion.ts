import type { CeremonyStageGroup } from './ritual'

export type { CeremonyStageGroup }



export type ReligionRow = {

  island_case: string

  preservation_level: string | null

  central_surrounding_diff: string | null

  ceremony_stages: CeremonyStageGroup[]

  updated_at?: string | null

}

