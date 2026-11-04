import { describe, expect, it } from 'vitest'
import { findFoods, type FindCond } from './findFoods'

const ALL: FindCond = { kind: 'all', minProtein: null, maxFat: null, kcalOnly: false }
const foods = [
  { id: '1', kind: 'feed' as const, productName: '하 사료', crudeProtein: 30, crudeFat: 12, kcalPerKg: 3600 },
  { id: '2', kind: 'treat' as const, productName: '가 간식', crudeProtein: 20, crudeFat: 5, kcalPerKg: null, kcalEstimated: 3100 },
  { id: '3', kind: 'feed' as const, productName: '나 사료', crudeProtein: 24, crudeFat: 18, kcalPerKg: null },
  { id: '4', kind: 'human' as const, productName: '고구마', kcalPerKg: null },
  { id: '5', kind: 'treat' as const, productName: 'A 간식', kcalPerKg: 3000 },
]

describe('findFoods', () => {
  it('조건이 없으면 사람 음식만 빼고 이름순 (한글 가나다 뒤에 영문)', () => {
    expect(findFoods(foods, ALL).map(f => f.id)).toEqual(['2', '3', '1', '5'])
  })
  it('목록이 비면 빈 목록', () => {
    expect(findFoods([], ALL)).toEqual([])
  })
  it('종류', () => {
    expect(findFoods(foods, { ...ALL, kind: 'treat' }).map(f => f.id)).toEqual(['2', '5'])
    expect(findFoods(foods, { ...ALL, kind: 'feed' }).map(f => f.id)).toEqual(['3', '1'])
  })
  it('조단백 이상 · 조지방 이하 — 경계값 포함, 숫자가 없는 제품은 빠진다', () => {
    expect(findFoods(foods, { ...ALL, minProtein: 24 }).map(f => f.id)).toEqual(['3', '1'])
    expect(findFoods(foods, { ...ALL, maxFat: 12 }).map(f => f.id)).toEqual(['2', '1'])
    expect(findFoods(foods, { ...ALL, minProtein: 0 }).map(f => f.id)).toEqual(['2', '3', '1'])
  })
  it('열량 정보 있는 것만 — 추정도 열량 정보로 본다', () => {
    expect(findFoods(foods, { ...ALL, kcalOnly: true }).map(f => f.id)).toEqual(['2', '1', '5'])
  })
  it('내가 숨긴 제품은 빠진다', () => {
    expect(findFoods(foods, ALL, ['1', '5']).map(f => f.id)).toEqual(['2', '3'])
  })
})
