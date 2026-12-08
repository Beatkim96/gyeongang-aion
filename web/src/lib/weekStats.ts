// 주간 통계 계산 (2026-10-27 기능 2차 B) — 순수 함수라 시험하기 쉽다.
// 서울 날짜 기준 오늘 포함 7일. 취소한 기록은 모두 빠지고, 열량 모르는 기록은 열량 합계에서만 빠진다 (횟수에는 센다).
// 🔴 판정 없음 — 많다/적다를 계산하지 않는다. 숫자만 낸다.
import { seoulDate, seoulDayStart } from './today'

const DAY_MS = 24 * 60 * 60 * 1000

/** 오늘 포함 7일, 오래된 날부터. 서울은 서머타임이 없어 하루 = 24시간 */
export function weekDays(today: string): string[] {
  const start = seoulDayStart(today).getTime()
  return Array.from({ length: 7 }, (_, i) => seoulDate(new Date(start - (6 - i) * DAY_MS)))
}

export type StatRecord = { day: string; by: string; kcal: number | null; cancelled?: boolean }
export type DayStat = { day: string; kcal: number; unknown: number; count: number } // count: 취소 안 한 기록 수 — 0 이면 「기록 없음」(0 kcal 과 구분)
export type PersonStat = { by: string; count: number; kcal: number }

export function weekStats(records: StatRecord[], days: string[]) {
  const byDay = new Map(days.map(day => [day, { day, kcal: 0, unknown: 0, count: 0 }]))
  const people = new Map<string, PersonStat>()
  for (const r of records) {
    const day = byDay.get(r.day)
    if (!day || r.cancelled) continue
    const person = people.get(r.by) ?? { by: r.by, count: 0, kcal: 0 }
    person.count += 1
    day.count += 1
    if (r.kcal == null) day.unknown += 1
    else { day.kcal += r.kcal; person.kcal += r.kcal }
    people.set(r.by, person)
  }
  const dayStats: DayStat[] = [...byDay.values()].map(d => ({ ...d, kcal: Math.round(d.kcal) }))
  return {
    days: dayStats,
    unknown: dayStats.reduce((sum, d) => sum + d.unknown, 0),
    // 많이 준 사람이 앞 — 순서만, 평가하지 않는다. 같으면 uid 순 (화면이 매번 같은 순서로 보이게)
    people: [...people.values()].map(p => ({ ...p, kcal: Math.round(p.kcal) })).sort((a, b) => b.count - a.count || a.by.localeCompare(b.by)),
  }
}
