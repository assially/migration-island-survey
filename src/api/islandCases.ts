import type { IslandCasesPayload } from '../types/islandCase'

let cache: Promise<IslandCasesPayload> | null = null

/** 写入主表后需调用，否则 refetch 仍命中缓存。 */
export function invalidateIslandCasesCache() {
  cache = null
}

async function parseErrorResponse(res: Response): Promise<string> {
  try {
    const j = (await res.json()) as { error?: string }
    if (j?.error) return j.error
  } catch {
    /* ignore */
  }
  return `${res.status} ${res.statusText}`
}

async function loadStaticDemo(): Promise<IslandCasesPayload> {
  const res = await fetch('/data/island-cases.json')
  if (!res.ok) {
    throw new Error(`加载本地演示数据失败: ${res.status} ${res.statusText}`)
  }
  return res.json() as Promise<IslandCasesPayload>
}

export function fetchIslandCases(): Promise<IslandCasesPayload> {
  if (!cache) {
    cache = (async () => {
      const tryApi = async (): Promise<IslandCasesPayload> => {
        const res = await fetch('/api/island-cases')
        if (!res.ok) {
          const detail = await parseErrorResponse(res)
          throw new Error(`加载个案数据失败: ${detail}`)
        }
        return res.json() as Promise<IslandCasesPayload>
      }

      try {
        const payload = await tryApi()
        const empty = !payload.cases?.length
        if (!empty) return payload
        // 库已连上但无个案：开发时用 public 下 JSON 演示，避免页面全空
        if (import.meta.env.DEV) return loadStaticDemo()
        return payload
      } catch (e) {
        // 仅开发环境：API 未启动或库不可达时用静态 JSON，便于只跑 Vite
        if (import.meta.env.DEV) {
          try {
            return await loadStaticDemo()
          } catch {
            /* fall through */
          }
        }
        throw e instanceof Error ? e : new Error(String(e))
      }
    })()
  }
  return cache
}
