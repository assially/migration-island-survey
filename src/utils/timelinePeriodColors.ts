/**
 * 同一个案内各历史时段在地图上的可区分色（针标、行政区阴影、段间连线）。
 * 与「移民类型」色独立，便于看「不同时期分布」而非仅类型。
 */
const TIMELINE_PERIOD_PALETTE = [
  '#a8071a',
  '#d48806',
  '#2378ff',
  '#389e0d',
  '#531dab',
  '#08979c',
  '#c41d7f',
  '#d4380d',
  '#10239e',
  '#7cb305',
] as const

export function colorForTimelinePeriod(segmentIndex: number): string {
  return TIMELINE_PERIOD_PALETTE[segmentIndex % TIMELINE_PERIOD_PALETTE.length]!
}
