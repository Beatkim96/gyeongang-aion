import { describe, expect, it } from 'vitest'
import { treatFits } from './treatFit'

type F = Parameters<typeof treatFits>[2] extends ReadonlyMap<string, infer V> ? V : never
const treat = (productName: string, over: Partial<F> = {}): F => ({ kind: 'treat', productName, kcalPerKg: 3150, ...over })

describe('treatFits', () => {
  const foods = new Map<string, F>([
    ['roll', treat('치킨 고구마말이', { gramsPerPiece: 9 })],
    ['feed', treat('사료', { kind: 'feed' })],
    ['human', treat('삶은 고구마', { kind: 'human' })],
    ['nokcal', treat('열량 모름 간식', { kcalPerKg: null })],
    ['est', treat('추정 간식', { kcalPerKg: null, kcalEstimated: 3000 })],
    ['tiny', treat('큰 간식', { gramsPerPiece: 100 })],
    ['plain', treat('개 무게 없는 간식')],
  ])
  it('설계 예시 — 120 kcal 남으면 약 38 g, 1개 9 g 이면 약 4개', () => {
    expect(treatFits(120, ['roll'], foods)).toEqual([{ foodId: 'roll', name: '치킨 고구마말이', grams: 38, pieces: 4, estimated: false }])
  })
  it('남은 열량이 0 이하면 빈 목록', () => {
    expect(treatFits(0, ['roll'], foods)).toEqual([])
    expect(treatFits(-50, ['roll'], foods)).toEqual([])
  })
  it('간식·열량 있는 것만 — 사료·사람 음식·열량 모름·문서 없음은 빠진다', () => {
    expect(treatFits(120, ['feed', 'human', 'nokcal', 'gone', 'roll'], foods).map(f => f.foodId)).toEqual(['roll'])
  })
  it('추정 열량도 쓰고 표시한다', () => {
    expect(treatFits(90, ['est'], foods)).toEqual([{ foodId: 'est', name: '추정 간식', grams: 30, pieces: null, estimated: true }])
  })
  it('1개 미만이면 소수 첫째 자리 — 0개로 보이지 않게', () => {
    expect(treatFits(120, ['tiny'], foods)[0].pieces).toBe(0.4)
  })
  it('버튼 순서 그대로 최대 3개', () => {
    expect(treatFits(120, ['plain', 'est', 'roll', 'tiny'], foods).map(f => f.foodId)).toEqual(['plain', 'est', 'roll'])
  })
})
