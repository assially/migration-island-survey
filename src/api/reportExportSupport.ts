import type { ArtRow } from '../types/art'
import type { LocationRow } from '../types/location'
import type { ReligionRow } from '../types/religion'
import { apiUrl } from '../utils/apiBase'

/** 供报表导出合并「分析归纳」表：并行拉取地理与艺术/宗教原始行 */
export async function fetchReportExportSupportData(): Promise<{
  locations: LocationRow[]
  artRows: ArtRow[]
  religionRows: ReligionRow[]
}> {
  const [locRes, artRes, relRes] = await Promise.all([
    fetch(apiUrl('/api/locations')),
    fetch(apiUrl('/api/art')),
    fetch(apiUrl('/api/religion')),
  ])

  let locations: LocationRow[] = []
  if (locRes.ok) {
    try {
      const j = (await locRes.json()) as { locations?: LocationRow[] }
      locations = j.locations ?? []
    } catch {
      locations = []
    }
  }

  let artRows: ArtRow[] = []
  if (artRes.ok) {
    try {
      const j = (await artRes.json()) as { rows?: ArtRow[] }
      artRows = j.rows ?? []
    } catch {
      artRows = []
    }
  }

  let religionRows: ReligionRow[] = []
  if (relRes.ok) {
    try {
      const j = (await relRes.json()) as { rows?: ReligionRow[] }
      religionRows = j.rows ?? []
    } catch {
      religionRows = []
    }
  }

  return { locations, artRows, religionRows }
}
