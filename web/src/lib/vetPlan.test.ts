import { describe, expect, it } from 'vitest'
import { dailyBase } from './vetPlan'

const dog = { birthYm: '2020-01', weightKg: 4.5, neutered: true, walkMinPerDay: 20 }
describe('dailyBase', () => {
  it('병원 양이 없으면 권장 열량', () => {
    const b = dailyBase(dog, null)
    expect(b.source).toBe('recommended')
    expect(b.kcal).toBe(b.recommended)
    expect(b.vet).toBeUndefined()
  })
  it('병원 양 + 봉투 열량 → 그 양의 열량이 기준', () => {
    const b = dailyBase({ ...dog, vetPlan: { foodId: 'f1', amountG: 40 } }, { productName: '사료A', kcalPerKg: 3800 })
    expect(b).toMatchObject({ source: 'vet', kcal: 152, vet: { productName: '사료A', amountG: 40, kcal: 152, estimated: false } })
    expect(b.recommended).toBeGreaterThan(0)
  })
  it('봉투 열량이 없으면 추정값으로, 추정 표시', () => {
    const b = dailyBase({ ...dog, vetPlan: { foodId: 'f1', amountG: 40 } }, { productName: '사료A', kcalPerKg: null, kcalEstimated: 3500 })
    expect(b).toMatchObject({ source: 'vet', kcal: 140, vet: { estimated: true } })
  })
  it('제품 열량을 모르면 권장 열량 그대로 + 병원 양 내용은 남긴다', () => {
    const b = dailyBase({ ...dog, vetPlan: { foodId: 'f1', amountG: 40 } }, { productName: '사료A', kcalPerKg: null })
    expect(b.source).toBe('recommended')
    expect(b.kcal).toBe(b.recommended)
    expect(b.vet).toMatchObject({ kcal: null })
  })
  it('제품을 아직 못 읽었으면 권장 열량', () => {
    expect(dailyBase({ ...dog, vetPlan: { foodId: 'f1', amountG: 40 } }, null).source).toBe('recommended')
  })
})
