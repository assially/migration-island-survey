import L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import { Fragment, useEffect, useMemo, useState, type MutableRefObject } from 'react'
import { LeafletMapRefCapture } from './LeafletMapRefCapture'
import {
  GeoJSON,
  MapContainer,
  Marker,
  Polygon,
  Polyline,
  TileLayer,
  Tooltip,
  useMap,
} from 'react-leaflet'
import type { Feature, GeoJsonObject } from 'geojson'
import type { PlotPoint, TimelineSegment } from '../types/timeline'
import { segmentLabel, type TimelineMapMarkerClick } from './timelineMapExtras'
import { getCaseMarkerIcon } from '../utils/caseMarkerLeafletIcon'
import { isAmapAdminPolygonLevel } from '../utils/amapAdminLevel'
import { colorForMigrationType } from '../utils/migrationTypeShadowColors'
import { amapLeafletTileUrl } from '../utils/amapLeafletTileUrl'
import { chinaBoundsGcj, wgs84ToGcjLeaflet } from '../utils/mapCoords'
import { colorForTimelinePeriod } from '../utils/timelinePeriodColors'
import {
  curveBetweenLatLng,
  dedupeConsecutiveLatLng,
  smoothClosedLoopPositions,
} from '../utils/timelineSmoothLoop'

/** 与 IslandLocationMap 行政区面相同的描边与填充参数（仅颜色随移民类型变） */
function islandLocationAdminShadowStyles(fill: string): { polygon: L.PathOptions } {
  return {
    polygon: {
      color: fill,
      weight: 2,
      opacity: 0.95,
      fillColor: fill,
      fillOpacity: 0.32,
    },
  }
}

/** 播放中：已出现但不是当前步的时段略压暗，突出「正在点亮」的那一段 */
function dimPlaybackTrailStyle(
  base: L.PathOptions,
  dim: boolean,
): L.PathOptions {
  if (!dim) return base
  return {
    ...base,
    opacity: Math.min(0.8, Number(base.opacity ?? 0.95) * 0.72),
    fillOpacity: Number(base.fillOpacity ?? 0.3) * 0.52,
  }
}

/** 段间迁徙弧：按路径累计长度裁剪，配合量化步进呈现虚线「一段段」浮现 */
function cumulativePlanarLengths(positions: [number, number][]): number[] {
  const acc: number[] = [0]
  for (let i = 1; i < positions.length; i++) {
    const p0 = positions[i - 1]!
    const p1 = positions[i]!
    acc.push(acc[i - 1]! + Math.hypot(p1[0] - p0[0], p1[1] - p0[1]))
  }
  return acc
}

function trimPolylineByRatio(
  positions: [number, number][],
  cum: number[],
  ratio: number,
): [number, number][] {
  if (positions.length === 0) return []
  if (positions.length === 1 || ratio <= 0) return [positions[0]!]
  if (ratio >= 1) return positions
  const total = cum[cum.length - 1] ?? 0
  if (total <= 1e-15) return positions
  const target = total * ratio
  let j = 1
  while (j < cum.length && cum[j]! < target) j++
  const out = positions.slice(0, j) as [number, number][]
  const c0 = cum[j - 1]!
  const c1 = cum[j]!
  const segLen = c1 - c0
  if (segLen > 1e-12 && positions[j] != null && positions[j - 1] != null) {
    const t = (target - c0) / segLen
    const a = positions[j - 1]!
    const b = positions[j]!
    out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t])
  }
  return out
}

/** 与 `timelineMapExtras` 中时段步进间隔呼应：略短于 1450ms，避免下一步开始时仍未画完 */
const INTER_PERIOD_DRAW_MS = 980
/** 量化档位数：越大越接近连续，越小「一段段」越明显 */
const INTER_PERIOD_DRAW_STEPS = 18

function InterPeriodMigrationPolyline({
  legKey,
  positions,
  color,
  dim,
  latestLeg,
  playbackMode,
}: {
  legKey: string
  positions: [number, number][]
  color: string
  dim: boolean
  latestLeg: boolean
  /** 仅「按时段点亮」播放中对最新一段做逐步绘制；静态浏览仍一次性画满 */
  playbackMode: boolean
}) {
  const cum = useMemo(() => cumulativePlanarLengths(positions), [positions])
  const posSig = useMemo(
    () =>
      positions.length > 0 ?
        `${positions.length}:${positions[0]![0]},${positions[0]![1]},${
          positions[positions.length - 1]![0]
        },${positions[positions.length - 1]![1]}`
      : '0',
    [positions],
  )
  const shouldAnimate = playbackMode && latestLeg
  const [drawRatio, setDrawRatio] = useState(() => (shouldAnimate ? 0 : 1))

  useEffect(() => {
    if (!shouldAnimate) {
      setDrawRatio(1)
      return
    }
    setDrawRatio(0)
    let raf = 0
    const start = performance.now()
    const tick = (now: number) => {
      const u = Math.min(1, (now - start) / INTER_PERIOD_DRAW_MS)
      const eased = 1 - (1 - u) ** 2
      const stepped =
        INTER_PERIOD_DRAW_STEPS <= 1 ?
          eased
        : Math.min(
            1,
            Math.ceil(eased * INTER_PERIOD_DRAW_STEPS) / INTER_PERIOD_DRAW_STEPS,
          )
      setDrawRatio(stepped)
      if (u < 1) raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [shouldAnimate, legKey, posSig])

  let drawn: [number, number][] =
    shouldAnimate && drawRatio < 1 ?
      trimPolylineByRatio(positions, cum, drawRatio)
    : positions
  if (drawn.length < 2 && shouldAnimate && positions.length >= 2) {
    const a = positions[0]!
    const b = positions[1]!
    const t = 1e-5
    drawn = [a, [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]]
  }
  const weight = dim ? 2.25 : 3.25
  const opacity = dim ? 0.48 : 0.82

  if (drawn.length < 2) return null

  return (
    <Polyline
      positions={drawn}
      pathOptions={{
        color,
        weight,
        opacity,
        dashArray: '12 9',
        lineCap: 'round',
        lineJoin: 'round',
      }}
    />
  )
}

function readAmapKey(): string {
  return (import.meta.env.VITE_ISLANDLOCATION ?? '').trim()
}

function parseBoundaryFeature(raw: string | null | undefined): Feature | null {
  if (!raw?.trim()) return null
  try {
    const o = JSON.parse(raw) as unknown
    if (
      o &&
      typeof o === 'object' &&
      (o as Feature).type === 'Feature' &&
      (o as Feature).geometry
    ) {
      return o as Feature
    }
    return null
  } catch {
    return null
  }
}

/** 与 IslandLocationMap 一致：大面先画在下层，乡镇等小面在上 */
function ringBBoxDeg2(ring: number[][]): number {
  let minLng = Infinity
  let maxLng = -Infinity
  let minLat = Infinity
  let maxLat = -Infinity
  for (const pt of ring) {
    const lng = Number(pt[0])
    const lat = Number(pt[1])
    if (!Number.isFinite(lng) || !Number.isFinite(lat)) continue
    minLng = Math.min(minLng, lng)
    maxLng = Math.max(maxLng, lng)
    minLat = Math.min(minLat, lat)
    maxLat = Math.max(maxLat, lat)
  }
  if (!Number.isFinite(minLng)) return 0
  return Math.max(0, maxLng - minLng) * Math.max(0, maxLat - minLat)
}

function featureBBoxDeg2(f: Feature): number {
  const g = f.geometry
  if (!g) return 0
  if (g.type === 'Polygon') {
    let sum = 0
    for (const ring of g.coordinates as number[][][]) {
      sum += ringBBoxDeg2(ring)
    }
    return sum
  }
  if (g.type === 'MultiPolygon') {
    let sum = 0
    for (const poly of g.coordinates as number[][][][]) {
      for (const ring of poly) {
        sum += ringBBoxDeg2(ring)
      }
    }
    return sum
  }
  return 0
}

/** 该时段叙事路径在 GCJ-02 下的代表点：取路径末点作为时段结束时示意位置，用于段间迁徙连线 */
function segmentRepresentativeGcj(
  pathGcj: [number, number][],
): [number, number] | null {
  if (!pathGcj.length) return null
  return pathGcj[pathGcj.length - 1]!
}

function pathWgsForSegment(seg: TimelineSegment): PlotPoint[] {
  const raw = seg.plot_path
  if (raw && raw.length > 0) {
    return raw.filter(
      (p) =>
        p &&
        Number.isFinite(p.lat) &&
        Number.isFinite(p.lng),
    )
  }
  if (
    seg.plot_lat != null &&
    seg.plot_lng != null &&
    Number.isFinite(seg.plot_lat) &&
    Number.isFinite(seg.plot_lng)
  ) {
    return [{ lat: seg.plot_lat, lng: seg.plot_lng }]
  }
  return []
}

/** 固定视窗：仅 invalidateSize，不改变中心与缩放（无 fitBounds / setView） */
function MapSizeSync({ layoutKey }: { layoutKey: string }) {
  const map = useMap()
  useEffect(() => {
    const fix = () => {
      map.invalidateSize({ animate: false })
    }
    fix()
    const t1 = window.setTimeout(fix, 100)
    const t2 = window.setTimeout(fix, 400)
    window.addEventListener('resize', fix)
    return () => {
      clearTimeout(t1)
      clearTimeout(t2)
      window.removeEventListener('resize', fix)
    }
  }, [map, layoutKey])
  return null
}

export function MigrationTimelineMap({
  segments,
  /** 与「空间与地理」一致：按移民类型统一阴影与针标颜色 */
  immigrationType = null,
  /** 用于针标 title，如个案名 */
  caseLabel = '',
  emphasizeSortOrder,
  emphasizePointIndex = null,
  highlightPlayback = false,
  /** 按时段点亮播放：按时间顺序只显示前 N 个时段（累积浮现） */
  playbackVisibleSegmentCount = null,
  /** 非播放且点选某阶段时：地图上只画该阶段的路线与标点（不画其它阶段与段间虚线） */
  isolateSegmentIndex = null,
  onMarkerClick,
  leafletMapRef,
}: {
  segments: TimelineSegment[]
  immigrationType?: string | null
  caseLabel?: string
  emphasizeSortOrder?: number | null
  /** 与 emphasizeSortOrder 同时生效：仅高亮该段内某一标点 */
  emphasizePointIndex?: number | null
  highlightPlayback?: boolean
  /** 播放中传入 1…n，非播放传 null */
  playbackVisibleSegmentCount?: number | null
  isolateSegmentIndex?: number | null
  onMarkerClick?: (info: TimelineMapMarkerClick) => void
  leafletMapRef?: MutableRefObject<L.Map | null>
}) {
  const amapKey = readAmapKey()
  const shadowFill = useMemo(
    () => colorForMigrationType(immigrationType),
    [immigrationType],
  )
  const tileUrl = amapKey.trim()
    ? amapLeafletTileUrl(amapKey)
    : 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png'
  const tileSubdomains = amapKey.trim() ? (['1', '2', '3', '4'] as const) : (['a', 'b', 'c'] as const)

  const ordered = useMemo(
    () => [...segments].sort((a, b) => a.sort_order - b.sort_order),
    [segments],
  )

  const mapLayoutKey = useMemo(
    () =>
      [
        caseLabel,
        immigrationType ?? '',
        ordered.map((s) => s.id).join(','),
        highlightPlayback ? '1' : '0',
        String(isolateSegmentIndex ?? ''),
        String(emphasizeSortOrder ?? ''),
        String(emphasizePointIndex ?? ''),
        String(playbackVisibleSegmentCount ?? ''),
      ].join('|'),
    [
      caseLabel,
      immigrationType,
      ordered,
      highlightPlayback,
      playbackVisibleSegmentCount,
      isolateSegmentIndex,
      emphasizeSortOrder,
      emphasizePointIndex,
    ],
  )

  const segmentPathsGcj = useMemo(() => {
    return ordered.map((seg) => {
      const wgs = pathWgsForSegment(seg)
      return wgs.map((p) => wgs84ToGcjLeaflet(p.lat, p.lng) as [number, number])
    })
  }, [ordered])

  const segmentPathsWgs = useMemo(() => {
    return ordered.map((seg) => pathWgsForSegment(seg))
  }, [ordered])

  const periodColors = useMemo(
    () => ordered.map((_, si) => colorForTimelinePeriod(si)),
    [ordered],
  )

  /** 按时间顺序用Bezier弧连接各时段代表点（WGS84→GCJ 后与底图对齐） */
  const interPeriodMigrationLines = useMemo(() => {
    type Leg = { key: string; positions: [number, number][]; color: string }
    const legs: Leg[] = []
    for (let i = 0; i < ordered.length - 1; i++) {
      const a = segmentRepresentativeGcj(segmentPathsGcj[i] ?? [])
      const b = segmentRepresentativeGcj(segmentPathsGcj[i + 1] ?? [])
      if (!a || !b) continue
      const dLat = a[0] - b[0]
      const dLng = a[1] - b[1]
      if (dLat * dLat + dLng * dLng < 1e-10) continue
      const chord = Math.hypot(dLat, dLng)
      const curve = curveBetweenLatLng(a, b, {
        segments: Math.min(80, Math.max(26, Math.round(30 + chord * 380))),
        bulgeFactor: 0.27,
        side: i % 2 === 0 ? 1 : -1,
      })
      legs.push({
        key: `tl-mig-${ordered[i]!.id}-${ordered[i + 1]!.id}`,
        positions: curve,
        color: periodColors[i] ?? shadowFill,
      })
    }
    return legs
  }, [ordered, segmentPathsGcj, periodColors, shadowFill])

  const isolateSi =
    isolateSegmentIndex != null &&
    !highlightPlayback &&
    isolateSegmentIndex >= 0 &&
    isolateSegmentIndex < ordered.length ?
      isolateSegmentIndex
    : null

  const playbackCap =
    highlightPlayback &&
    playbackVisibleSegmentCount != null &&
    playbackVisibleSegmentCount > 0 ?
      Math.min(playbackVisibleSegmentCount, ordered.length)
    : null

  const attribution = tileUrl.includes('autonavi')
    ? '© 高德地图'
    : '© OpenStreetMap'

  /**
   * path 对齐边界 + 地点串关键词阴影（plot_place_shadows），adcode 去重；
   * 叠置顺序同 location 地图：行政区面从大到小。
   * 未点选时段时全部绘制；点选某阶段时仅保留该段（见下方 filtered*）。
   */
  const adminPolygonLayers = useMemo(() => {
    type Item = {
      key: string
      data: GeoJsonObject
      si: number
      area: number
    }
    const items: Item[] = []
    const pushFeature = (
      seg: (typeof ordered)[0],
      si: number,
      f: Feature,
      dedupe: string,
      keyPrefix: string,
      idx: number,
      seen: Set<string>,
    ) => {
      const lvl = (f.properties as { level?: string } | null)?.level
      if (!isAmapAdminPolygonLevel(lvl)) return
      if (seen.has(dedupe)) return
      seen.add(dedupe)
      items.push({
        key: `${keyPrefix}-${seg.id}-${idx}-${dedupe}`,
        data: f as unknown as GeoJsonObject,
        si,
        area: featureBBoxDeg2(f),
      })
    }

    ordered.forEach((seg, si) => {
      const seen = new Set<string>()
      const boundaries = seg.plot_boundaries
      if (boundaries?.length) {
        boundaries.forEach((raw, bi) => {
          if (!raw) return
          const f = parseBoundaryFeature(raw)
          if (!f?.geometry) return
          const ad = (f.properties as { adcode?: string | number } | null)?.adcode
          const dedupe =
            ad != null && String(ad) ? `ad:${ad}` : `raw:${raw.slice(0, 240)}`
          pushFeature(seg, si, f, dedupe, 'adm-path', bi, seen)
        })
      }
      const shadows = seg.plot_place_shadows
      if (shadows?.length) {
        shadows.forEach((raw, ei) => {
          if (!raw) return
          const f = parseBoundaryFeature(raw)
          if (!f?.geometry) return
          const ad = (f.properties as { adcode?: string | number } | null)?.adcode
          const dedupe =
            ad != null && String(ad) ? `ad:${ad}` : `raw:${raw.slice(0, 240)}`
          pushFeature(seg, si, f, dedupe, 'adm-sh', ei, seen)
        })
      }
    })
    return [...items].sort((a, b) => b.area - a.area)
  }, [ordered])

  /** 每时段 ≥2 地点：闭合曲线围成示意圈（Catmull-Rom） */
  const segmentEnclosureRings = useMemo(() => {
    type Ring = {
      key: string
      si: number
      positions: [number, number][]
      color: string
    }
    const rings: Ring[] = []
    ordered.forEach((seg, si) => {
      const raw = segmentPathsGcj[si]
      if (!raw?.length) return
      const knots = dedupeConsecutiveLatLng(raw)
      if (knots.length < 2) return
      const positions = smoothClosedLoopPositions(knots, 14)
      if (positions.length < 4) return
      rings.push({
        key: `tl-loop-${seg.id}`,
        si,
        positions,
        color: periodColors[si] ?? shadowFill,
      })
    })
    return rings
  }, [ordered, segmentPathsGcj, periodColors, shadowFill])

  const filterByIsolate = <T extends { si: number }>(items: T[]): T[] =>
    isolateSi === null ? items : items.filter((x) => x.si === isolateSi)

  const filterByPlayback = <T extends { si: number }>(items: T[]): T[] =>
    playbackCap === null ? items : items.filter((x) => x.si < playbackCap)

  const visibleAdminLayers = filterByPlayback(filterByIsolate(adminPolygonLayers))
  const visibleEnclosures = filterByPlayback(filterByIsolate(segmentEnclosureRings))

  const visibleInterPeriodLines = (() => {
    let lines = isolateSi === null ? interPeriodMigrationLines : []
    if (playbackCap != null) {
      lines = lines.filter((_, legIdx) => legIdx < playbackCap - 1)
    }
    return lines
  })()

  const playbackTrailDim = (si: number) =>
    playbackCap != null && si < playbackCap - 1

  return (
    <MapContainer
      className="migration-timeline-map-host"
      center={[31.5, 106.2]}
      zoom={5}
      maxZoom={18}
      /** 与 IslandLocationMap 一致：线/面走 Canvas，html2canvas 导出 PDF 才能带上轨迹；纯 SVG 在 transform 下常被截没 */
      preferCanvas
      style={{ height: 520, width: '100%', borderRadius: 8, minHeight: 400 }}
      maxBounds={chinaBoundsGcj()}
      maxBoundsViscosity={0.85}
      scrollWheelZoom
    >
      <TileLayer
        attribution={attribution}
        url={tileUrl}
        subdomains={[...tileSubdomains]}
        maxZoom={amapKey.trim() ? 18 : 19}
        maxNativeZoom={amapKey.trim() ? 18 : 19}
      />
      {leafletMapRef ?
        <LeafletMapRefCapture mapRef={leafletMapRef} />
      : null}
      <MapSizeSync layoutKey={mapLayoutKey} />

      {visibleAdminLayers.map(({ key, data, si }) => {
        const fill = periodColors[si] ?? shadowFill
        const st = islandLocationAdminShadowStyles(fill)
        const dim = playbackTrailDim(si)
        return (
          <GeoJSON
            key={key}
            data={data}
            interactive={false}
            style={dimPlaybackTrailStyle(st.polygon, dim)}
          />
        )
      })}

      {visibleEnclosures.map(({ key, positions, color, si }) => {
        const dim = playbackTrailDim(si)
        const base = {
          color,
          weight: 2.5,
          opacity: 0.92,
          fillColor: color,
          fillOpacity: 0.14,
          lineJoin: 'round' as const,
        }
        return (
          <Polygon
            key={key}
            positions={positions}
            pathOptions={dimPlaybackTrailStyle(base, dim)}
          />
        )
      })}

      {visibleInterPeriodLines.map(({ key, positions, color }, legIdx) => {
        const latestLeg =
          playbackCap != null && legIdx === playbackCap - 2
        const dim = playbackCap != null && !latestLeg
        return (
          <InterPeriodMigrationPolyline
            key={key}
            legKey={key}
            positions={positions}
            color={color}
            dim={dim}
            latestLeg={latestLeg}
            playbackMode={highlightPlayback}
          />
        )
      })}

      {ordered.map((seg, si) => {
        if (isolateSi !== null && si !== isolateSi) return null
        if (playbackCap !== null && si >= playbackCap) return null
        const path = segmentPathsGcj[si]
        const pathWgs = segmentPathsWgs[si] ?? []
        const labels = seg.plot_labels ?? []
        if (path.length === 0) return null

        const pinColor = periodColors[si] ?? shadowFill

        return (
          <Fragment key={`seg-m-${seg.id}`}>
            {path.map((latlng, pi) => {
              const label = labels[pi] ?? `点 ${pi + 1}`
              const pinTitle =
                caseLabel.trim() ? `${caseLabel.trim()} · ${label}` : label
              const pinEmphasized =
                (emphasizePointIndex != null &&
                  emphasizePointIndex === pi) ||
                (highlightPlayback &&
                  emphasizeSortOrder != null &&
                  seg.sort_order === emphasizeSortOrder)
              const trailDim = playbackTrailDim(si)
              const wgsPt = pathWgs[pi]

              return (
                <Fragment key={`${seg.id}-pt-wrap-${pi}`}>
                  <Marker
                    position={latlng}
                    icon={getCaseMarkerIcon(pinColor, pinTitle, {
                      emphasized: pinEmphasized,
                    })}
                    zIndexOffset={
                      pinEmphasized ? 950 : trailDim ? 760 : 820
                    }
                    opacity={trailDim ? 0.72 : 1}
                    eventHandlers={
                      onMarkerClick ?
                        {
                          click: (e) => {
                            L.DomEvent.stopPropagation(e)
                            onMarkerClick({
                              sortOrder: seg.sort_order,
                              pointIndex: pi,
                            })
                          },
                        }
                      : undefined
                    }
                  >
                    <Tooltip direction="top" offset={[0, -28]} opacity={0.95}>
                      <div style={{ maxWidth: 280 }}>
                        <strong>{segmentLabel(seg)}</strong>
                        <div style={{ marginTop: 4, fontSize: 12, color: '#333' }}>
                          {label}
                        </div>
                        {wgsPt ?
                          <div
                            style={{
                              marginTop: 6,
                              fontSize: 11,
                              color: 'rgba(0,0,0,0.55)',
                              fontFamily: 'monospace',
                            }}
                          >
                            解析示意坐标（WGS84）:{' '}
                            {wgsPt.lat.toFixed(5)}, {wgsPt.lng.toFixed(5)}
                            <br />
                            地图叠置（GCJ-02）: {latlng[0].toFixed(5)},{' '}
                            {latlng[1].toFixed(5)}
                          </div>
                        : null}
                        <div style={{ marginTop: 4, fontSize: 12 }}>
                          {seg.stage_description.slice(0, 140)}
                          {seg.stage_description.length > 140 ? '…' : ''}
                        </div>
                      </div>
                    </Tooltip>
                  </Marker>
                </Fragment>
              )
            })}
          </Fragment>
        )
      })}
    </MapContainer>
  )
}
