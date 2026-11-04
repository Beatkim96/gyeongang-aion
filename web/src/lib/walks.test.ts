import { describe, expect, it } from 'vitest'
import { validWalkMinutes, walkDays } from './walks'
import { weekDays } from './weekStats'

describe('validWalkMinutes', () => {
  it('0 초과 600 이하만', () => {
    expect(validWalkMinutes(0)).toBe(false)
    expect(validWalkMinutes(-5)).toBe(false)
    expect(validWalkMinutes(0.5)).toBe(true)
    expect(validWalkMinutes(600)).toBe(true)
    expect(validWalkMinutes(601)).toBe(false)
    expect(validWalkMinutes(Number.NaN)).toBe(false)
  })
})

describe('walkDays', () => {
  const days = weekDays('2026-10-28')
  it('기록이 0개면 7일 모두 0분', () => {
    const out = walkDays([], days)
    expect(out).toHaveLength(7)
    expect(out.every(d => d.minutes === 0)).toBe(true)
  })
  it('같은 날은 더하고, 7일 밖은 버린다', () => {
    const out = walkDays([
      { day: '2026-10-28', minutes: 20 },
      { day: '2026-10-28', minutes: 25 },
      { day: '2026-10-22', minutes: 30 },
      { day: '2026-10-21', minutes: 999 },
    ], days)
    expect(out.at(-1)).toEqual({ day: '2026-10-28', minutes: 45 })
    expect(out[0]).toEqual({ day: '2026-10-22', minutes: 30 })
    expect(out.reduce((s, d) => s + d.minutes, 0)).toBe(75)
  })
})
