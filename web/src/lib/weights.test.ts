import { describe, expect, it } from 'vitest'
import { dogKgAfter, validWeightKg } from './weights'

describe('validWeightKg', () => {
  it('0 초과 120 미만만', () => {
    expect(validWeightKg(0)).toBe(false)
    expect(validWeightKg(-1)).toBe(false)
    expect(validWeightKg(0.5)).toBe(true)
    expect(validWeightKg(119.9)).toBe(true)
    expect(validWeightKg(120)).toBe(false)
    expect(validWeightKg(Number.NaN)).toBe(false)
  })
})

describe('dogKgAfter', () => {
  // 최신순
  const rows = [{ id: 'c', kg: 9 }, { id: 'b', kg: 8.5 }, { id: 'a', kg: 8 }]
  it('최근 기록을 고치면 그 값', () => {
    expect(dogKgAfter(rows, 'c', 9.3)).toBe(9.3)
  })
  it('최근 기록을 지우면 그다음 기록의 값', () => {
    expect(dogKgAfter(rows, 'c', null)).toBe(8.5)
  })
  it('지난 기록을 고치거나 지우면 개 체중은 그대로 (null)', () => {
    expect(dogKgAfter(rows, 'b', 7)).toBeNull()
    expect(dogKgAfter(rows, 'a', null)).toBeNull()
  })
  it('하나뿐인 기록을 지우면 그대로 (null) · 빈 목록도 null', () => {
    expect(dogKgAfter([{ id: 'x', kg: 5 }], 'x', null)).toBeNull()
    expect(dogKgAfter([], 'x', 5)).toBeNull()
  })
})
