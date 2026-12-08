import { describe, expect, it, vi } from 'vitest'
vi.mock('../firebase', () => ({ db: {} }))
import { SAMPLE_DOG, yearsAgoYm } from './sampleDog'

describe('예시 강아지', () => {
  it('3살 = 서울 기준 3년 전 같은 달', () => {
    expect(yearsAgoYm(3, new Date('2026-11-19T02:00:00Z'))).toBe('2023-11')
    // 서울은 이미 다음 달 (UTC 12/31 16:00 = 서울 1/1 01:00)
    expect(yearsAgoYm(3, new Date('2026-12-31T16:00:00Z'))).toBe('2024-01')
  })
  it('진기가 정한 값', () => {
    expect(SAMPLE_DOG).toMatchObject({ breed: '포메라니안', sex: 'male', neutered: true, weightKg: 4.5, ageYears: 3 })
  })
})
