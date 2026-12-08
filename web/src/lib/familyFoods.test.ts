import { describe, expect, it } from 'vitest'
import { familyFoodIds } from './familyFoods'

describe('familyFoodIds — 가족이 등록한 음식도 고정할 수 있게 (2026-11-26 점검 B2)', () => {
  it('고정 → 자동 급여·병원 양 → 최근 기록 순서, 같은 id 한 번', () => {
    expect(familyFoodIds({ saved: ['s'], planned: ['p', 's'], recent: ['r1', 'p', 'r2', 'r1'], mine: new Set() })).toEqual(['s', 'p', 'r1', 'r2'])
  })
  it('내가 등록한 음식은 뺀다 — 위 목록에 이미 있다', () => {
    expect(familyFoodIds({ saved: ['mine1'], planned: [], recent: ['fam', 'mine2'], mine: new Set(['mine1', 'mine2']) })).toEqual(['fam'])
  })
  it('기록이 없으면 빈 목록 (0번 도는 경우)', () => {
    expect(familyFoodIds({ saved: [], planned: [], recent: [], mine: new Set() })).toEqual([])
  })
  it('빈 문자열 id 는 버린다', () => {
    expect(familyFoodIds({ saved: [''], planned: [], recent: ['a'], mine: new Set() })).toEqual(['a'])
  })
})
