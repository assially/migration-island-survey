/** Leaflet 使用 [lat, lng] */

/**
 * 时段代表点之间的迁徙路径：二次贝塞尔弧（经纬平面近似），相邻弧左右交替鼓起更自然。
 */
export function curveBetweenLatLng(
  a: [number, number],
  b: [number, number],
  options?: {
    segments?: number
    /** 拱高相对弦长的比例，约 0.18–0.32 */
    bulgeFactor?: number
    side?: 1 | -1
  },
): [number, number][] {
  const dLat = b[0] - a[0]
  const dLng = b[1] - a[1]
  const chord = Math.hypot(dLat, dLng)
  if (chord < 1e-12) return [a]

  const segs = options?.segments ?? Math.min(72, Math.max(28, Math.round(32 + chord * 420)))
  const bulge = options?.bulgeFactor ?? 0.27
  const side = options?.side ?? 1

  const mid: [number, number] = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]
  const nx = (-dLng / chord) * side
  const ny = (dLat / chord) * side
  const ctrl: [number, number] = [
    mid[0] + nx * chord * bulge,
    mid[1] + ny * chord * bulge,
  ]

  const out: [number, number][] = []
  for (let i = 0; i <= segs; i++) {
    const t = i / segs
    const omt = 1 - t
    const lat = omt * omt * a[0] + 2 * omt * t * ctrl[0] + t * t * b[0]
    const lng = omt * omt * a[1] + 2 * omt * t * ctrl[1] + t * t * b[1]
    out.push([lat, lng])
  }
  return out
}

export function dedupeConsecutiveLatLng(
  path: [number, number][],
): [number, number][] {
  const out: [number, number][] = []
  for (const p of path) {
    const last = out[out.length - 1]
    if (
      last &&
      Math.abs(last[0] - p[0]) < 1e-12 &&
      Math.abs(last[1] - p[1]) < 1e-12
    ) {
      continue
    }
    out.push(p)
  }
  return out
}

/**
 * 闭合 Catmull-Rom 样条环（经纬度平面近似），用于多地点时段「曲线围圈」。
 * 返回含收尾闭合点的 LatLng 序列，供 Leaflet Polygon 单环使用。
 */
export function smoothClosedLoopPositions(
  knots: [number, number][],
  subdivisionsPerEdge = 14,
): [number, number][] {
  if (knots.length < 2) return []

  if (knots.length === 2) {
    const a = knots[0]!
    const b = knots[1]!
    const dLat = b[0] - a[0]
    const dLng = b[1] - a[1]
    const dist = Math.hypot(dLat, dLng)
    if (dist < 1e-12) return []
    const nx = -dLng / dist
    const ny = dLat / dist
    const bump = Math.max(0.004, Math.min(0.08, dist * 0.38))
    const mid: [number, number] = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]
    const side1: [number, number] = [mid[0] + nx * bump, mid[1] + ny * bump]
    const side2: [number, number] = [mid[0] - nx * bump, mid[1] - ny * bump]
    return smoothClosedLoopPositions(
      [a, side1, b, side2],
      subdivisionsPerEdge,
    )
  }

  const n = knots.length
  const pts: [number, number][] = []
  for (let i = 0; i < n; i++) {
    const p0 = knots[(i - 1 + n) % n]!
    const p1 = knots[i]!
    const p2 = knots[(i + 1) % n]!
    const p3 = knots[(i + 2) % n]!
    for (let j = 0; j < subdivisionsPerEdge; j++) {
      const t = j / subdivisionsPerEdge
      const t2 = t * t
      const t3 = t2 * t
      const lat =
        0.5 *
        (2 * p1[0] +
          (-p0[0] + p2[0]) * t +
          (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 +
          (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3)
      const lng =
        0.5 *
        (2 * p1[1] +
          (-p0[1] + p2[1]) * t +
          (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 +
          (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3)
      pts.push([lat, lng])
    }
  }
  if (pts.length > 0) pts.push(pts[0]!)
  return pts
}
