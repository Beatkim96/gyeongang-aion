// 숫자로 비교 정렬 (2026-11-25) — 인기순 순위 밖은 어느 방향이든 맨 뒤 · 건물 기준 · 방향 이름
import { describe, expect, it } from 'vitest'
import { COMPARE_ITEMS, COMPARE_WARNINGS, DEFAULT_DIR, DIR_LABEL, parseCompareItem, sortCompare, type CompareItem } from '@shared/compare'

const base: CompareItem = {
  id: '', kind: 'feed', productName: '', brand: '브랜드', prescription: false,
  crudeProtein: null, crudeFat: null, moisture: null, dmProtein: null, dmFat: null,
  kcalPerKg: null, pricePerKg: null, pricePer1000kcal: null,
  priceSource: { url: 'https://example.com', date: '2026-10-30', packSize: '1kg', price: 1000 },
  nutritionSource: { url: 'https://example.com' }, meets: null, note: '',
  popularity: { rank: null, source: '네이버플러스 스토어 많이 구매한 BEST (주간)', date: '2026-11-23', checkedAt: '2026-11-25', url: null },
  lifeStage: null, size: null, mainProteins: null, ingredientsSource: null, buy: null,
}
const item = (name: string, o: Partial<CompareItem> = {}, rank: number | null = null): CompareItem =>
  ({ ...base, ...o, id: `feed_${name}`, productName: name, popularity: { ...base.popularity, rank } })
const names = (xs: CompareItem[]) => xs.map(x => x.productName)

describe('sortCompare — 인기순', () => {
  const xs = [item('다', {}, 3), item('가'), item('나', {}, 1), item('라', {}, 20)]
  it('기본은 순위 높은 순(1위부터), 순위 밖은 맨 뒤', () => {
    expect(DEFAULT_DIR.popularity).toBe('asc')
    expect(names(sortCompare(xs, 'feed', 'popularity'))).toEqual(['나', '다', '라', '가'])
  })
  it('내림차순이어도 순위 밖은 맨 뒤', () => {
    expect(names(sortCompare(xs, 'feed', 'popularity', { dir: 'desc' }))).toEqual(['라', '다', '나', '가'])
  })
})

describe('sortCompare — 방향', () => {
  const xs = [item('가', { pricePerKg: 3000 }), item('나', { pricePerKg: 1000 }), item('다')]
  it('가격은 기본 낮은 순, 내림차순이면 높은 순 — 모르는 값은 둘 다 맨 뒤', () => {
    expect(names(sortCompare(xs, 'feed', 'pricePerKg'))).toEqual(['나', '가', '다'])
    expect(names(sortCompare(xs, 'feed', 'pricePerKg', { dir: 'desc' }))).toEqual(['가', '나', '다'])
  })
  it('열량 미표기끼리는 고른 방향 그대로 kg당 가격으로', () => {
    expect(names(sortCompare(xs, 'feed', 'pricePer1000kcal'))).toEqual(['나', '가', '다'])
    expect(names(sortCompare(xs, 'feed', 'pricePer1000kcal', { dir: 'desc' }))).toEqual(['가', '나', '다'])
  })
  it('방향 이름에 「싼 순」은 없다', () => {
    expect(JSON.stringify(DIR_LABEL)).not.toMatch(/싼/)
  })
})

describe('sortCompare — 건물 기준', () => {
  // 습식: 봉투 10% 지만 수분 80% → 건물 기준 50%. 건식: 봉투 25% · 수분 10% → 27.8%
  const wet = item('습식', { crudeProtein: 10, moisture: 80, dmProtein: 50 })
  const dry = item('건식', { crudeProtein: 25, moisture: 10, dmProtein: 27.8 })
  const unknown = item('가 모름', { crudeProtein: 30 })
  const xs = [wet, dry, unknown]
  it('봉투 그대로면 봉투 숫자로', () => {
    expect(names(sortCompare(xs, 'feed', 'crudeProtein'))).toEqual(['가 모름', '건식', '습식'])
  })
  it('수분 뺀 값이면 건물 기준으로 — 수분을 모르면 어느 방향이든 맨 뒤', () => {
    expect(names(sortCompare(xs, 'feed', 'crudeProtein', { basis: 'dm' }))).toEqual(['습식', '건식', '가 모름'])
    expect(names(sortCompare(xs, 'feed', 'crudeProtein', { basis: 'dm', dir: 'asc' }))).toEqual(['건식', '습식', '가 모름'])
  })
})

describe('parseCompareItem — popularity · 수분', () => {
  const row = {
    kind: 'treat', productName: '테스트 간식', brand: '브랜드', prescription: false, crudeProtein: 10, crudeFat: 2,
    moisture: null, dmProtein: 12, dmFat: 3, kcalPerKg: null, pricePerKg: 1000, pricePer1000kcal: null,
    priceSource: { url: 'https://example.com', date: '2026-10-30', packSize: '1kg', price: 1000 },
    nutritionSource: { url: 'https://example.com' }, meets: null, note: '',
    popularity: { rank: 5, source: '네이버플러스 스토어 많이 구매한 BEST (주간)', date: '2026-11-23', checkedAt: '2026-11-25', url: 'https://snxbest.naver.com/x' },
  }
  it('수분을 모르면 파일에 건물 기준 숫자가 있어도 null', () => {
    const errors: string[] = []
    const got = parseCompareItem(row, errors)
    expect(errors).toEqual([])
    expect(got?.dmProtein).toBeNull()
    expect(got?.popularity.rank).toBe(5)
  })
  it('popularity 가 없거나 순위가 정수가 아니면 뺀다', () => {
    const e1: string[] = []
    expect(parseCompareItem({ ...row, popularity: undefined }, e1)).toBeNull()
    const e2: string[] = []
    expect(parseCompareItem({ ...row, popularity: { ...row.popularity, rank: 2.5 } }, e2)).toBeNull()
    expect(e2.join()).toMatch(/popularity/)
  })
  it('실제 데이터 37개(사료 24 · 간식 13, 11/25)가 경고 없이 읽히고, 모두 순위 정보가 있다', () => {
    expect(COMPARE_WARNINGS).toEqual([])
    expect(COMPARE_ITEMS).toHaveLength(37)
    expect(COMPARE_ITEMS.every(i => i.popularity.source.length > 0 && /^\d{4}-\d{2}-\d{2}$/.test(i.popularity.date))).toBe(true)
  })
})
