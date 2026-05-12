export type IchItem = {
  name: string
  level?: string
}

export type ArtFormItem = {
  name: string
  category?: string
}

export type ArtRow = {
  island_case: string
  ich_items: IchItem[]
  art_forms: ArtFormItem[]
  migration_origin_tags: string[]
  case_highlights: string | null
  updated_at?: string | null
}
