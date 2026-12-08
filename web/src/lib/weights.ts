// 체중 기록 고치기·지우기 (2026-11-25) — 순수 함수라 시험하기 쉽다.
// 「우리 강아지」의 weightKg 는 가장 최근 기록을 따라간다 → 최근 기록을 고치거나 지우면 개 체중도 같이 바꾼다.

/** 체중 입력이 저장 가능한지 — 규칙과 같은 범위 (0 초과 120 미만) */
export function validWeightKg(value: number) {
  return Number.isFinite(value) && value > 0 && value < 120
}

/**
 * 기록 하나를 고치거나(newKg 숫자) 지운(newKg null) 뒤 개의 weightKg 로 쓸 값.
 * rows 는 최신순(at 내림차순). 바꿀 필요가 없으면 null —
 * 고친·지운 기록이 최근 것이 아니거나, 지워서 남은 기록이 없을 때 (그때는 weightKg 를 그대로 둔다).
 */
export function dogKgAfter(rows: { id: string; kg: number }[], id: string, newKg: number | null): number | null {
  if (rows.length === 0 || rows[0].id !== id) return null
  if (newKg != null) return newKg
  return rows[1]?.kg ?? null
}
