import { apiUrl } from '../utils/apiBase'
import type { CaseLibraryExportModule } from '../utils/caseLibraryExport'

export type CaseExportRow = { caseName: string; modules: CaseLibraryExportModule[] }

export type ExportByCasesInput =
  | { caseNames: string[]; modules?: CaseLibraryExportModule[] }
  | { caseExports: CaseExportRow[] }

export function triggerDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  a.click()
  URL.revokeObjectURL(url)
}

async function postBlob(path: string, body: Record<string, unknown>) {
  const res = await fetch(apiUrl(path), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
  if (!res.ok) {
    let detail = `${res.status} ${res.statusText}`
    try {
      const j = (await res.json()) as { error?: string }
      if (j.error) detail = j.error
    } catch {
      /* ignore */
    }
    throw new Error(`导出失败：${detail}`)
  }
  const blob = await res.blob()
  const dispo = res.headers.get('Content-Disposition') ?? ''
  const m = dispo.match(/filename\*=UTF-8''([^;]+)/i)
  const filename = m ? decodeURIComponent(m[1]) : `report-${Date.now()}.xlsx`
  return { blob, filename }
}

export async function exportByCases(input: ExportByCasesInput) {
  if ('caseExports' in input && input.caseExports.length > 0) {
    return postBlob('/api/export/byCases', { caseExports: input.caseExports })
  }
  const { caseNames, modules } = input as { caseNames: string[]; modules?: CaseLibraryExportModule[] }
  return postBlob('/api/export/byCases', { caseNames, modules })
}

export async function exportByModules(modules: CaseLibraryExportModule[], caseNames?: string[]) {
  return postBlob('/api/export/byModules', { modules, caseNames })
}
