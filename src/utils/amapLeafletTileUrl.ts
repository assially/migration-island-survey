/**
 * 高德瓦片（Leaflet XYZ）地址。
 * 须使用 wprd 系列主机；旧版 webrd 域名易失效导致底图仅灰底无瓦片。
 * @see https://lbs.amap.com/ 控制台申请的 Web 端（JS API）Key
 */
export function amapLeafletTileUrl(amapKey: string): string {
  return `https://wprd0{s}.is.autonavi.com/appmaptile?lang=zh_cn&size=1&scl=1&style=7&x={x}&y={y}&z={z}&key=${encodeURIComponent(amapKey.trim())}`
}
