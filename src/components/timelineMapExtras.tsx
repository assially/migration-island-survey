import { useCallback, useEffect, useRef, useState } from 'react'
import type { TimelineSegment } from '../types/timeline'

export function segmentLabel(s: TimelineSegment): string {
  const y0 = s.start_year
  const y1 = s.end_year
  let yr = '年代未标注'
  if (y0 != null && y1 != null) yr = `${y0}—${y1} 年`
  else if (y0 != null && s.open_end) yr = `${y0} 年—至今`
  else if (y0 != null) yr = `${y0} 年起`
  else if (y1 != null) yr = `至 ${y1} 年`
  const d = s.dynasty_label ? ` · ${s.dynasty_label}` : ''
  return `${yr}${d}`
}

/** 步骤条内展示的地点摘要（有迁徙叙事地名时优先） */
export function stepPlaceLabel(s: TimelineSegment): string {
  const labels = s.plot_labels?.filter(Boolean) ?? []
  if (labels.length > 0) return labels.join('、')
  const g = (s.geographic_location ?? '').trim()
  if (!g || g === '—') return ''
  const narrative = g.match(/^叙事地名：([^；]+)/)
  if (narrative) return narrative[1].trim()
  const settled = g.match(/定居地（源表 geographic_location）：(.+)/)
  if (settled) return settled[1].trim().slice(0, 160)
  return g.length > 120 ? `${g.slice(0, 120)}…` : g
}

export type TimelineMapMarkerClick = {
  sortOrder: number
  pointIndex: number
}

export function useTimelineAnimation(maxSegmentSteps: number) {
  const [visibleSegmentCount, setVisibleSegmentCount] = useState(1)
  const [playing, setPlaying] = useState(false)
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null)

  const stop = useCallback(() => {
    if (timerRef.current) {
      clearInterval(timerRef.current)
      timerRef.current = null
    }
    setPlaying(false)
  }, [])

  useEffect(() => {
    if (!playing || maxSegmentSteps <= 1) return
    timerRef.current = setInterval(() => {
      setVisibleSegmentCount((c) => {
        if (c >= maxSegmentSteps) {
          stop()
          return c
        }
        return c + 1
      })
    }, 1450)
    return () => {
      if (timerRef.current) clearInterval(timerRef.current)
    }
  }, [playing, maxSegmentSteps, stop])

  const reset = useCallback(() => {
    stop()
    setVisibleSegmentCount(1)
  }, [stop])

  const play = useCallback(() => {
    if (maxSegmentSteps <= 1) return
    setVisibleSegmentCount(1)
    setPlaying(true)
  }, [maxSegmentSteps])

  useEffect(() => {
    setVisibleSegmentCount(1)
    stop()
  }, [maxSegmentSteps, stop])

  return { visibleSegmentCount, playing, play, reset, stop }
}
