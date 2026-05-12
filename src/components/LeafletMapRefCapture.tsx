import L from 'leaflet'
import { useEffect, type MutableRefObject } from 'react'
import { useMap } from 'react-leaflet'

/** 将 Leaflet 实例挂到 ref，供导出前 invalidateSize（减轻 html2canvas 瓦片错位） */
export function LeafletMapRefCapture({
  mapRef,
}: {
  mapRef: MutableRefObject<L.Map | null>
}) {
  const map = useMap()
  useEffect(() => {
    mapRef.current = map
    return () => {
      mapRef.current = null
    }
  }, [map, mapRef])
  return null
}
