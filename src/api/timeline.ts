import type { TimelinePayload } from '../types/timeline'

export async function fetchTimeline(): Promise<TimelinePayload> {
  const res = await fetch('/api/timeline')
  if (!res.ok) {
    let detail = `${res.status} ${res.statusText}`
    try {
      const j = (await res.json()) as { error?: string }
      if (j?.error) detail = j.error
    } catch {
      /* ignore */
    }
    throw new Error(`加载历史脉络数据失败: ${detail}`)
  }
  return res.json() as Promise<TimelinePayload>
}
