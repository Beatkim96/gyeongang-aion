import { describe, expect, it } from 'vitest'
import { lastAmounts, lastPieces, mergeFrequent, pickFrequent, type FrequentItem } from './frequentFoods'

const item = (foodId: string, amountG: number, atMs: number, extra: Partial<FrequentItem> = {}): FrequentItem => ({ foodId, amountG, atMs, kind: 'feed', ...extra })

describe('pickFrequent', () => {
  it('기록이 0개면 빈 목록', () => {
    expect(pickFrequent([])).toEqual([])
  })
  it('전부 사람 음식이면 빈 목록', () => {
    expect(pickFrequent([item('h1', 20, 1, { kind: 'human' }), item('h2', 30, 2, { kind: 'human' })])).toEqual([])
  })
  it('전부 취소면 빈 목록', () => {
    expect(pickFrequent([item('a', 45, 1, { cancelled: true }), item('b', 30, 2, { cancelled: true })])).toEqual([])
  })
  it('많이 준 순서로, 양은 가장 최근 것', () => {
    const out = pickFrequent([item('a', 40, 1), item('b', 10, 2, { kind: 'treat' }), item('a', 45, 3), item('a', 50, 4), item('b', 12, 5, { kind: 'treat' })])
    expect(out).toEqual([{ foodId: 'a', amountG: 50 }, { foodId: 'b', amountG: 12 }])
  })
  it('입력 순서와 상관없이 가장 최근 양을 쓴다', () => {
    expect(pickFrequent([item('a', 50, 4), item('a', 40, 1)])).toEqual([{ foodId: 'a', amountG: 50 }])
  })
  it('같은 횟수면 더 최근에 준 것이 앞', () => {
    const out = pickFrequent([item('a', 10, 1), item('b', 20, 2), item('c', 30, 3)])
    expect(out.map(o => o.foodId)).toEqual(['c', 'b', 'a'])
  })
  it('취소한 기록은 횟수와 양에서 모두 빠진다', () => {
    const out = pickFrequent([item('a', 40, 1), item('a', 99, 5, { cancelled: true }), item('b', 20, 2), item('b', 25, 3)])
    expect(out).toEqual([{ foodId: 'b', amountG: 25 }, { foodId: 'a', amountG: 40 }])
  })
  it('최대 4개', () => {
    const out = pickFrequent(['a', 'b', 'c', 'd', 'e', 'f'].map((id, i) => item(id, 10, i)))
    expect(out).toHaveLength(4)
  })
})

describe('lastAmounts', () => {
  it('제품마다 가장 최근 양, 취소는 빼고, 사람 음식도 포함', () => {
    const last = lastAmounts([item('a', 40, 1), item('a', 45, 3), item('a', 99, 5, { cancelled: true }), item('h', 25, 2, { kind: 'human' })])
    expect(last.get('a')).toBe(45)
    expect(last.get('h')).toBe(25)
  })
  it('기록이 없으면 빈 지도', () => {
    expect(lastAmounts([]).size).toBe(0)
  })
})

describe('mergeFrequent', () => {
  const last = new Map([['a', 45], ['p', 30]])
  it('직접 고른 것이 앞, 자동이 뒤, 같은 제품은 한 번만', () => {
    const out = mergeFrequent(['p', 'a'], [{ foodId: 'a', amountG: 45 }, { foodId: 'b', amountG: 10 }], last)
    expect(out).toEqual([
      { foodId: 'p', amountG: 30, pinned: true },
      { foodId: 'a', amountG: 45, pinned: true },
      { foodId: 'b', amountG: null, pinned: false },
    ])
  })
  it('준 적 없는 직접 고른 것은 양이 null', () => {
    expect(mergeFrequent(['new'], [], last)).toEqual([{ foodId: 'new', amountG: null, pinned: true }])
  })
  it('숨긴 제품은 직접 고른 것에서도 자동에서도 빠진다', () => {
    expect(mergeFrequent(['p'], [{ foodId: 'a', amountG: 45 }], last, ['p', 'a'])).toEqual([])
  })
  it('합쳐서 최대 4개 — 직접 고른 게 많으면 자동은 안 들어온다', () => {
    const out = mergeFrequent(['1', '2', '3', '4', '5'], [{ foodId: 'a', amountG: 45 }], last)
    expect(out.map(o => o.foodId)).toEqual(['1', '2', '3', '4'])
  })
  it('둘 다 비면 빈 목록', () => {
    expect(mergeFrequent([], [], new Map())).toEqual([])
  })
})

describe('lastPieces', () => {
  it('마지막 기록이 개로 적혔을 때만 그 개수, 취소는 건너뛴다', () => {
    const out = lastPieces([
      item('a', 15, 3, { pieces: 3 }), item('a', 10, 1, { pieces: 2 }),
      item('b', 20, 5), item('b', 15, 2, { pieces: 3 }),          // 마지막이 g → 없음
      item('c', 50, 9, { pieces: 10, cancelled: true }), item('c', 5, 4, { pieces: 1 }),
    ])
    expect(out.get('a')).toBe(3)
    expect(out.has('b')).toBe(false)
    expect(out.get('c')).toBe(1)
  })
  it('기록이 없으면 빈 지도', () => {
    expect(lastPieces([]).size).toBe(0)
  })
})
