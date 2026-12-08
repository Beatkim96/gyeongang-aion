import { describe, expect, it } from 'vitest'
import { weekDays, weekStats } from './weekStats'

describe('weekDays', () => {
  it('오늘 포함 7일, 오래된 날부터', () => {
    expect(weekDays('2026-10-27')).toEqual(['2026-10-21', '2026-10-22', '2026-10-23', '2026-10-24', '2026-10-25', '2026-10-26', '2026-10-27'])
  })
  it('달·해가 바뀌는 주', () => {
    expect(weekDays('2026-01-02')).toEqual(['2025-12-27', '2025-12-28', '2025-12-29', '2025-12-30', '2025-12-31', '2026-01-01', '2026-01-02'])
  })
})

describe('weekStats', () => {
  const days = weekDays('2026-10-27')
  it('기록이 0개면 7일 모두 0', () => {
    const out = weekStats([], days)
    expect(out.days).toHaveLength(7)
    expect(out.days.every(d => d.kcal === 0 && d.unknown === 0)).toBe(true)
    expect(out.people).toEqual([])
    expect(out.unknown).toBe(0)
  })
  it('날마다 더하고, 취소는 모두 빠지고, 열량 모름은 횟수에만 센다', () => {
    const out = weekStats([
      { day: '2026-10-27', by: 'a', kcal: 100.4 },
      { day: '2026-10-27', by: 'b', kcal: 50.3 },
      { day: '2026-10-27', by: 'a', kcal: 999, cancelled: true },
      { day: '2026-10-21', by: 'a', kcal: null },
      { day: '2026-10-20', by: 'a', kcal: 300 }, // 7일 밖
    ], days)
    // count = 취소 안 한 기록 수 (11/16 개편 — 0 이면 「기록 없음」). 열량 모름 기록도 센다
    expect(out.days.at(-1)).toEqual({ day: '2026-10-27', kcal: 151, unknown: 0, count: 2 })
    expect(out.days[0]).toEqual({ day: '2026-10-21', kcal: 0, unknown: 1, count: 1 })
    expect(out.unknown).toBe(1)
    expect(out.people).toEqual([{ by: 'a', count: 2, kcal: 100 }, { by: 'b', count: 1, kcal: 50 }])
  })
  it('전부 취소면 사람 목록도 비어 있다', () => {
    expect(weekStats([{ day: '2026-10-27', by: 'a', kcal: 10, cancelled: true }], days).people).toEqual([])
  })
})
