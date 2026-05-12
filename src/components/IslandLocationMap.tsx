import { Typography } from 'antd'
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import { Fragment, useEffect, useMemo, type MutableRefObject } from 'react'
import { LeafletMapRefCapture } from './LeafletMapRefCapture'
import {
  Circle,
  GeoJSON,
  MapContainer,
  Marker,
  TileLayer,
  useMap,
} from 'react-leaflet'
import type { Feature, GeoJsonObject } from 'geojson'
import type { LocationRow } from '../types/location'
import {
  buildCaseMarkerIconWithCaseNameLabel,
  buildCaseMarkerIconWithExportIndex,
  getCaseMarkerIcon,
} from '../utils/caseMarkerLeafletIcon'
import { colorForMigrationType } from '../utils/migrationTypeShadowColors'
import { isAmapAdminPolygonLevel } from '../utils/amapAdminLevel'
import { amapLeafletTileUrl } from '../utils/amapLeafletTileUrl'
import { chinaBoundsGcj, wgs84ToGcjLeaflet } from '../utils/mapCoords'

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

function readAmapKey(): string {
  return (import.meta.env.VITE_ISLANDLOCATION ?? '').trim()
}

function toNum(v: number | string | null | undefined): number | null {
  if (v == null || v === '') return null
  const n = typeof v === 'number' ? v : Number(v)
  return Number.isFinite(n) ? n : null
}

/** 用于图层叠置顺序：bbox 面积（度²）越大越先渲染（在下层），小区域在上便于点击 */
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

function shadowClickSortMetric(p: {
  boundary: Feature | null
  km: number
}): number {
  if (p.boundary?.geometry) {
    const a = featureBBoxDeg2(p.boundary)
    if (a > 0) return a
  }
  const rDeg = p.km / 111
  return Math.PI * rDeg * rDeg
}

function MapViewSync({
  points,
  focusIslandCase,
  plotted,
}: {
  points: [number, number][]
  focusIslandCase?: string | null
  plotted: {
    r: LocationRow
    lat: number
    lng: number
    km: number
    boundary: Feature | null
  }[]
}) {
  const map = useMap()

  useEffect(() => {
    const fit = () => {
      map.invalidateSize({ animate: false })
      if (focusIslandCase) {
        const hit = plotted.find((p) => p.r.island_case === focusIslandCase)
        if (hit) {
          map.setView([hit.lat, hit.lng], 7)
          return
        }
      }
      if (points.length === 0) return
      if (points.length === 1) {
        map.setView(points[0], 6)
        return
      }
      const b = L.latLngBounds(points.map(([lat, lng]) => [lat, lng]))
      map.fitBounds(b, { padding: [48, 48], maxZoom: 6 })
    }

    fit()
    const t1 = setTimeout(fit, 120)
    const t2 = setTimeout(fit, 400)
    const onResize = () => fit()
    window.addEventListener('resize', onResize)
    return () => {
      clearTimeout(t1)
      clearTimeout(t2)
      window.removeEventListener('resize', onResize)
    }
  }, [map, points, focusIslandCase, plotted])

  return null
}

function mapLegendEntries(
  rows: LocationRow[],
  indexByName: Record<string, number> | null | undefined,
): { num: number; name: string; color: string }[] {
  if (!indexByName) return []
  return rows
    .filter((r) => indexByName[r.island_case] != null)
    .map((r) => {
      const lat = toNum(r.center_lat)
      const lng = toNum(r.center_lng)
      const has = lat != null && lng != null
      return {
        num: indexByName[r.island_case]!,
        name: has ? r.island_case : `${r.island_case}（无坐标）`,
        color: colorForMigrationType(r.migration_type),
      }
    })
    .sort((a, b) => a.num - b.num)
}

function MapContent({
  rows,
  onShadowClick,
  amapKey,
  focusIslandCase,
  caseExportIndexByName,
  markerShowCaseNames,
}: {
  rows: LocationRow[]
  onShadowClick?: (row: LocationRow) => void
  amapKey: string
  focusIslandCase?: string | null
  /** 多案导出：个案名 → 序号（1-based），针标与图例显示序号 */
  caseExportIndexByName?: Record<string, number> | null
  /** 导出截图：无序号时也必须在针标上显示个案名 */
  markerShowCaseNames?: boolean
}) {
  const plotted = useMemo(() => {
    const base = rows
      .map((r) => {
        const latW = toNum(r.center_lat)
        const lngW = toNum(r.center_lng)
        if (latW == null || lngW == null) return null
        const km = toNum(r.uncertainty_km) ?? 70
        const parsed = parseBoundaryFeature(r.boundary_geojson)
        const boundary =
          parsed?.geometry &&
          isAmapAdminPolygonLevel(
            (parsed.properties as { level?: string } | undefined)?.level,
          ) ?
            parsed
          : null

        const [lat, lng] = wgs84ToGcjLeaflet(latW, lngW)
        return {
          r,
          lat,
          lng,
          km,
          boundary,
        }
      })
      .filter(Boolean) as {
      r: LocationRow
      lat: number
      lng: number
      km: number
      boundary: Feature | null
    }[]
    return [...base].sort(
      (a, b) => shadowClickSortMetric(b) - shadowClickSortMetric(a),
    )
  }, [rows])

  const points = useMemo(
    () => plotted.map((p) => [p.lat, p.lng] as [number, number]),
    [plotted],
  )

  if (plotted.length === 0) {
    return (
      <div
        style={{
          height: '100%',
          minHeight: 360,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          background: '#f5f5f5',
        }}
      >
        <Typography.Text type="secondary">
          暂无有效经纬度（请同步 location 表）
        </Typography.Text>
      </div>
    )
  }

  const handleClick = (row: LocationRow) => {
    onShadowClick?.(row)
  }

  const gaodeUrl = amapLeafletTileUrl(amapKey)

  return (
    <>
      <TileLayer
        attribution='&copy; <a href="https://lbs.amap.com/">高德地图</a>'
        url={gaodeUrl}
        subdomains={['1', '2', '3', '4']}
        maxZoom={18}
        maxNativeZoom={18}
      />
      <MapViewSync
        points={points}
        focusIslandCase={focusIslandCase}
        plotted={plotted}
      />
      {plotted.map((p) => {
        const fill = colorForMigrationType(p.r.migration_type)
        const geoData = p.boundary as GeoJsonObject | null
        return (
          <Fragment key={p.r.island_case}>
            {geoData ?
              <GeoJSON
                data={geoData}
                style={{
                  color: fill,
                  weight: 2,
                  opacity: 0.95,
                  fillColor: fill,
                  fillOpacity: 0.32,
                }}
                eventHandlers={{
                  click: () => handleClick(p.r),
                }}
              />
            : (
              <Circle
                center={[p.lat, p.lng]}
                radius={p.km * 1000}
                pathOptions={{
                  color: fill,
                  weight: 1.5,
                  fillColor: fill,
                  fillOpacity: 0.28,
                  interactive: true,
                }}
                eventHandlers={{
                  click: () => handleClick(p.r),
                }}
              />
            )}
          </Fragment>
        )
      })}
      {plotted.map((p) => {
        const fill = colorForMigrationType(p.r.migration_type)
        const expIdx = caseExportIndexByName?.[p.r.island_case]
        const icon =
          expIdx != null
            ? buildCaseMarkerIconWithExportIndex(fill, p.r.island_case, expIdx)
            : markerShowCaseNames
              ? buildCaseMarkerIconWithCaseNameLabel(fill, p.r.island_case)
              : getCaseMarkerIcon(fill, p.r.island_case)
        return (
          <Marker
            key={`marker-${p.r.island_case}`}
            position={[p.lat, p.lng]}
            icon={icon}
            zIndexOffset={800}
            eventHandlers={{
              click: () => handleClick(p.r),
            }}
          />
        )
      })}
    </>
  )
}

export function IslandLocationMap({
  rows,
  onShadowClick,
  emptyDatasetHint,
  focusIslandCase,
  leafletMapRef,
  caseExportIndexByName,
  markerShowCaseNames,
}: {
  rows: LocationRow[]
  onShadowClick?: (row: LocationRow) => void
  emptyDatasetHint?: string | null
  /** 与 `LocationRow.island_case` 一致时，优先缩放到该个案针标（外链深链用） */
  focusIslandCase?: string | null
  /** 导出 PDF 等场景：拿到地图实例以便在截图前同步尺寸，减轻瓦片错位 */
  leafletMapRef?: MutableRefObject<L.Map | null>
  /** 多案导出：个案名 → 序号，针标旁与左下角图例一致 */
  caseExportIndexByName?: Record<string, number> | null
  /** 导出截图：针标上显示个案名（多案时与序号样式并存） */
  markerShowCaseNames?: boolean
}) {
  const amapKey = useMemo(() => readAmapKey(), [])

  const coordCount = useMemo(
    () =>
      rows.filter((r) => toNum(r.center_lat) != null && toNum(r.center_lng) != null)
        .length,
    [rows],
  )

  const mapCenter = useMemo(
    () => wgs84ToGcjLeaflet(35, 105),
    [],
  )

  const maxBounds = useMemo(
    () => chinaBoundsGcj() as L.LatLngBoundsExpression,
    [],
  )

  const legendEntries = useMemo(
    () => mapLegendEntries(rows, caseExportIndexByName),
    [rows, caseExportIndexByName],
  )

  if (rows.length === 0) {
    return (
      <div className="island-location-map-wrap island-location-map-empty">
        <Typography.Text type="secondary">
          {emptyDatasetHint ??
            '当前筛选下无个案，请调整省份或移民类型条件。'}
        </Typography.Text>
      </div>
    )
  }

  if (coordCount === 0) {
    return (
      <div className="island-location-map-wrap island-location-map-empty">
        <Typography.Text type="secondary">
          当前列表无有效经纬度：请放宽筛选，或确认已建 location 表且后端已根据个案源表完成同步（刷新空间页会触发自动同步）。
        </Typography.Text>
      </div>
    )
  }

  if (!amapKey) {
    return (
      <div className="island-location-map-wrap island-location-map-empty">
        <Typography.Text type="secondary">
          未配置高德 Key：请在项目根目录 .env 中设置 VITE_ISLANDLOCATION=你的
          Web 端（JS API）Key，保存后重启 Vite（npm run dev）。
        </Typography.Text>
      </div>
    )
  }

  return (
    <div className="island-location-map-wrap">
      <MapContainer
        center={mapCenter}
        zoom={4}
        minZoom={3}
        maxBounds={maxBounds}
        maxBoundsViscosity={0.65}
        /** Canvas 绘制面/圆，html2canvas 导出 PDF 时才能带上阴影区；纯 SVG 易被截成只剩针标 */
        preferCanvas
        style={{ width: '100%', height: '100%' }}
        scrollWheelZoom
      >
        {leafletMapRef ?
          <LeafletMapRefCapture mapRef={leafletMapRef} />
        : null}
        <MapContent
          rows={rows}
          onShadowClick={onShadowClick}
          amapKey={amapKey}
          focusIslandCase={focusIslandCase}
          caseExportIndexByName={caseExportIndexByName}
          markerShowCaseNames={markerShowCaseNames}
        />
      </MapContainer>
      {legendEntries.length > 0 ?
        <div className="spatial-map-case-legend">
          <div className="spatial-map-case-legend__title">图例（序号 = 地图上针标）</div>
          {legendEntries.map((e) => (
            <div key={e.name} className="spatial-map-case-legend__row">
              <span
                className="spatial-map-case-legend__swatch"
                style={{ background: e.color }}
              />
              <span className="spatial-map-case-legend__num">{e.num}</span>
              <span className="spatial-map-case-legend__name">{e.name}</span>
            </div>
          ))}
        </div>
      : null}
    </div>
  )
}
