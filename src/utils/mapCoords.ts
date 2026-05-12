import ct from 'coordtransform'

/**
 * 数据库中的经纬度按 WGS84 存储；高德底图为 GCJ-02（国测局火星坐标），
 * 叠图时需转换，否则在中国境内会有数百米级偏移。
 */
export function wgs84ToGcjLeaflet(lat: number, lng: number): [number, number] {
  const [glng, glat] = ct.wgs84togcj02(lng, lat)
  return [glat, glng]
}

export function wgsBoundsToGcjLeafletBounds(
  south: number,
  west: number,
  north: number,
  east: number,
): [[number, number], [number, number]] {
  const sw = wgs84ToGcjLeaflet(south, west)
  const ne = wgs84ToGcjLeaflet(north, east)
  return [sw, ne]
}

/** 中国范围角点 WGS84 → GCJ-02，用于 maxBounds */
export function chinaBoundsGcj(): [[number, number], [number, number]] {
  return wgsBoundsToGcjLeafletBounds(17.8, 73.4, 53.7, 135.2)
}
