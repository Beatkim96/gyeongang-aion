// 체중 꺾은선 좌표 (2026-10-27 기능 2차 C) — 순수 함수. 숫자만 그린다: 좋다·나쁘다 구간이나 색을 넣지 않는다.
export type ChartPoint = { x: number; y: number; kg: number }

/**
 * 오래된 것부터 받은 kg 목록 → SVG 좌표. 값이 하나뿐이거나 모두 같으면 가운데 높이.
 * 세로 폭은 최소 「가운데 값의 20%」 — 8.4 → 8.1 같은 0.3 kg 차이가 화면 끝에서 끝까지 꺾여
 * 큰 변화처럼 보이지 않게 한다 (2026-10-27 화면 확인 때 고침)
 */
export function weightChart(kgs: number[], width: number, height: number, pad: number): ChartPoint[] {
  if (kgs.length === 0) return []
  const lo = Math.min(...kgs)
  const hi = Math.max(...kgs)
  const mid = (hi + lo) / 2
  const span = Math.max(hi - lo, mid * 0.2)
  const base = mid - span / 2
  const innerW = width - pad * 2
  const innerH = height - pad * 2
  return kgs.map((kg, i) => ({
    kg,
    x: kgs.length === 1 ? width / 2 : pad + (innerW * i) / (kgs.length - 1),
    y: hi === lo ? height / 2 : pad + innerH * (1 - (kg - base) / span),
  }))
}
