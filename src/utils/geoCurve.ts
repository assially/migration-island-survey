/** Catmull-Rom（开放折线），用于地图上多点迁徙的平滑曲线 */

function catmull1D(
  t: number,
  p0: number,
  p1: number,
  p2: number,
  p3: number,
): number {
  const t2 = t * t
  const t3 = t2 * t
  return (
    0.5 *
    (2 * p1 +
      (-p0 + p2) * t +
      (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 +
      (-p0 + 3 * p1 - 3 * p2 + p3) * t3)
  )
}

/**
 * @param points [lat, lng][]
 * @returns 加密后的点列，仍 [lat, lng]（GCJ 或 WGS 均可，勿混用）
 */
export function catmullRomLatLngOpen(
  points: [number, number][],
  subdivisionsPerSegment = 14,
): [number, number][] {
  if (points.length === 0) return []
  if (points.length === 1) return [[points[0][0], points[0][1]]]
  const out: [number, number][] = []
  const pad = (i: number): [number, number] => {
    const k = Math.max(0, Math.min(points.length - 1, i))
    return [points[k][0], points[k][1]]
  }
  for (let i = 0; i < points.length - 1; i++) {
    const p0 = pad(i - 1)
    const p1 = pad(i)
    const p2 = pad(i + 1)
    const p3 = pad(i + 2)
    const startJ = i === 0 ? 0 : 1
    for (let j = startJ; j <= subdivisionsPerSegment; j++) {
      const t = j / subdivisionsPerSegment
      out.push([
        catmull1D(t, p0[0], p1[0], p2[0], p3[0]),
        catmull1D(t, p0[1], p1[1], p2[1], p3[1]),
      ])
    }
  }
  return dedupeClosePoints(out, 1e-5)
}

function dedupeClosePoints(
  pts: [number, number][],
  eps: number,
): [number, number][] {
  const r: [number, number][] = []
  for (const p of pts) {
    const last = r[r.length - 1]
    if (
      last &&
      Math.abs(last[0] - p[0]) < eps &&
      Math.abs(last[1] - p[1]) < eps
    ) {
      continue
    }
    r.push(p)
  }
  return r
}
