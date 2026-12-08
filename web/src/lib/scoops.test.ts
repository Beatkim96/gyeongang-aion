import { describe, expect, it } from 'vitest'
import { gramsToUnits, unitsToGrams, validScoopGrams } from './scoops'

describe('숟가락 환산', () => {
  it('숟가락 수 × 무게, 소수 둘째 자리', () => {
    expect(unitsToGrams(2, 12.3)).toBe(24.6)
    expect(unitsToGrams(3, 4.7)).toBe(14.1)
    expect(unitsToGrams(0.5, 12)).toBe(6)
  })
  it('g → 숟가락 수, 소수 첫째 자리', () => {
    expect(gramsToUnits(36, 12)).toBe(3)
    expect(gramsToUnits(40, 12)).toBe(3.3)
  })
  it('1회 무게는 0.1~500 g', () => {
    expect(validScoopGrams(0.1)).toBe(true)
    expect(validScoopGrams(500)).toBe(true)
    expect(validScoopGrams(0.09)).toBe(false)
    expect(validScoopGrams(501)).toBe(false)
    expect(validScoopGrams(Number.NaN)).toBe(false)
  })
})
