// 산책 기록 합계 (2026-10-28 기능 3차 3) — 순수 함수라 시험하기 쉽다.
// 🔴 숫자만: 많다/적다·부족하다를 계산하지 않는다. 권장 열량 계산에도 쓰지 않는다 (계산은 개 정보의 「하루 산책 시간」).
export type WalkDayInput = { day: string; minutes: number }
export const WALK_MAX_MINUTES = 600

/** 분 입력이 저장 가능한지 — 규칙과 같은 범위 (0 초과 600 이하) */
export function validWalkMinutes(value: number) {
  return Number.isFinite(value) && value > 0 && value <= WALK_MAX_MINUTES
}

/** 날마다 산책 합계(분). days 순서 그대로, 범위 밖 날은 버린다 */
export function walkDays(walks: WalkDayInput[], days: string[]) {
  const sums = new Map(days.map(day => [day, 0]))
  for (const w of walks) {
    const sum = sums.get(w.day)
    if (sum == null) continue
    sums.set(w.day, sum + w.minutes)
  }
  return days.map(day => ({ day, minutes: Math.round(sums.get(day)!) }))
}
