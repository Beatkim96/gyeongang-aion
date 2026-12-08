// 2026-11-29 점검 B10 — 「다 크면 몇 kg?」 칸은 성장기인 동안 보인다
import { describe, expect, it } from 'vitest'
import { showExpectedAdult } from './DogForm'

const now = new Date(2026, 10, 15) // 2026-11
describe('showExpectedAdult', () => {
  it('12개월 미만은 항상', () => expect(showExpectedAdult('2026-01', 5, null, now)).toBe(true))
  it('14개월 중형견(15개월까지 성장기)은 보인다 — 예전엔 안 보였다', () => expect(showExpectedAdult('2025-09', 15, 20, now)).toBe(true))
  it('14개월 소형견(12개월까지)은 안 보인다', () => expect(showExpectedAdult('2025-09', 4, 5, now)).toBe(false))
  it('생년월이 없으면 안 보인다', () => expect(showExpectedAdult('', 5, null, now)).toBe(false))
})
