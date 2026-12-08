// 숫자로 비교 필터 (2026-11-25) — 생애주기 · 크기 · 빼고 볼 원료. 모르는 칸은 「정보 없음」으로 남기고, 숨기기를 켜면 뺀다
import { describe, expect, it } from 'vitest'
import { COMPARE_ITEMS, filterCompare, filterMatch, parseCompareItem, proteinOptions, sortCompare, type CompareItem } from '@shared/compare'

const base: CompareItem = {
  id: '', kind: 'feed', productName: '', brand: '브랜드', prescription: false,
  crudeProtein: null, crudeFat: null, moisture: null, dmProtein: null, dmFat: null,
  kcalPerKg: null, pricePerKg: null, pricePer1000kcal: null,
  priceSource: { url: 'https://example.com', date: '2026-10-30', packSize: '1kg', price: 1000 },
  nutritionSource: { url: 'https://example.com' }, meets: null, note: '',
  popularity: { rank: null, source: '네이버플러스 스토어 많이 구매한 BEST (주간)', date: '2026-11-23', checkedAt: '2026-11-25', url: null },
  lifeStage: null, size: null, mainProteins: null, ingredientsSource: null, buy: null,
}
const item = (name: string, o: Partial<CompareItem> = {}): CompareItem => ({ ...base, ...o, id: `feed_${name}`, productName: name })
const names = (xs: CompareItem[]) => xs.map(x => x.productName)

const adultSmall = item('성견소형', { lifeStage: ['adult'], size: ['small'], mainProteins: ['닭', '오리'] })
const allAll = item('전연령', { lifeStage: ['all'], size: ['all'], mainProteins: ['양'] })
const senior = item('시니어', { lifeStage: ['senior'], size: null, mainProteins: [] })
const unknown = item('모름')
const xs = [adultSmall, allAll, senior, unknown]

describe('filterMatch', () => {
  it('조건이 없으면 모두 맞음', () => {
    expect(xs.map(x => filterMatch(x, {}).match)).toEqual(['yes', 'yes', 'yes', 'yes'])
  })
  it('「all」(전연령 · 전견종)은 어느 칸을 골라도 맞음', () => {
    expect(filterMatch(allAll, { lifeStage: 'puppy', size: 'large' }).match).toBe('yes')
  })
  it('모르는 칸만 「모름」으로, 어떤 칸이 모르는지 알려 준다', () => {
    expect(filterMatch(unknown, { lifeStage: 'adult', size: 'small', exclude: ['닭'] })).toEqual({ match: 'unknown', unknown: ['lifeStage', 'size', 'protein'] })
    expect(filterMatch(senior, { lifeStage: 'senior', size: 'small' })).toEqual({ match: 'unknown', unknown: ['size'] })
  })
  it('안 맞는 칸이 하나라도 있으면 다른 칸을 몰라도 「안 맞음」', () => {
    expect(filterMatch(senior, { lifeStage: 'puppy', size: 'small' }).match).toBe('no')
  })
  it('빼고 볼 원료가 하나라도 들어 있으면 안 맞음 · [](고기 · 생선 없음)은 맞음', () => {
    expect(filterMatch(adultSmall, { exclude: ['오리'] }).match).toBe('no')
    expect(filterMatch(adultSmall, { exclude: ['양', '소'] }).match).toBe('yes')
    expect(filterMatch(senior, { exclude: ['닭'] }).match).toBe('yes')
  })
})

describe('filterCompare', () => {
  it('모르는 제품은 남기고, 숨기기를 켜면 뺀다 — 순서는 그대로', () => {
    expect(names(filterCompare(xs, { lifeStage: 'adult' }))).toEqual(['성견소형', '전연령', '모름'])
    expect(names(filterCompare(xs, { lifeStage: 'adult', hideUnknown: true }))).toEqual(['성견소형', '전연령'])
  })
  it('닭 빼기 + 소형', () => {
    expect(names(filterCompare(xs, { size: 'small', exclude: ['닭'] }))).toEqual(['전연령', '시니어', '모름'])
    expect(names(filterCompare(xs, { size: 'small', exclude: ['닭'], hideUnknown: true }))).toEqual(['전연령'])
  })
  it('줄 세우기와 같이 써도 줄 세운 순서를 지킨다', () => {
    const a = item('가', { pricePerKg: 3000, lifeStage: ['adult'] })
    const b = item('나', { pricePerKg: 1000, lifeStage: ['senior'] })
    const c = item('다', { pricePerKg: 2000, lifeStage: ['all'] })
    expect(names(filterCompare(sortCompare([a, b, c], 'feed', 'pricePerKg'), { lifeStage: 'adult' }))).toEqual(['다', '가'])
    expect(names(filterCompare(sortCompare([a, b, c], 'feed', 'pricePerKg', { dir: 'desc' }), { lifeStage: 'adult' }))).toEqual(['가', '다'])
  })
})

describe('proteinOptions', () => {
  it('그 종류의 원료 합집합 — 많이 나온 것부터, 같으면 가나다순, null 은 건너뜀', () => {
    const ys = [item('a', { mainProteins: ['연어', '닭'] }), item('b', { mainProteins: ['닭'] }), item('c'), { ...item('d', { mainProteins: ['소'] }), kind: 'treat' as const }]
    expect(proteinOptions(ys, 'feed')).toEqual(['닭', '연어'])
    expect(proteinOptions(ys, 'treat')).toEqual(['소'])
  })
})

describe('parseCompareItem — 생애주기 · 크기 · 원료', () => {
  const row = {
    kind: 'feed', productName: '테스트 사료', brand: '브랜드', prescription: false, crudeProtein: 25, crudeFat: 12,
    moisture: 10, dmProtein: 27.8, dmFat: 13.3, kcalPerKg: 3600, pricePerKg: 5000, pricePer1000kcal: 1389,
    priceSource: { url: 'https://example.com', date: '2026-10-30', packSize: '1kg', price: 5000 },
    nutritionSource: { url: 'https://example.com' }, meets: { aafcoAdult: true, fediafAdult: true }, note: '',
    popularity: { rank: null, source: '네이버플러스 스토어 많이 구매한 BEST (주간)', date: '2026-11-23' },
    lifeStage: ['adult', 'senior'], size: ['all'], mainProteins: ['닭', '연어'],
    ingredientsSource: { url: 'https://maker.example.com/p', checkedAt: '2026-11-25' },
  }
  it('맞는 값은 그대로 읽는다', () => {
    const errors: string[] = []
    const got = parseCompareItem(row, errors)
    expect(errors).toEqual([])
    expect(got?.lifeStage).toEqual(['adult', 'senior'])
    expect(got?.size).toEqual(['all'])
    expect(got?.mainProteins).toEqual(['닭', '연어'])
    expect(got?.ingredientsSource).toEqual({ url: 'https://maker.example.com/p', checkedAt: '2026-11-25' })
  })
  it('칸이 없으면 모름(null) — 예전 파일도 읽힌다', () => {
    const { lifeStage, size, mainProteins, ingredientsSource, ...old } = row
    void lifeStage; void size; void mainProteins; void ingredientsSource
    const errors: string[] = []
    const got = parseCompareItem(old, errors)
    expect(errors).toEqual([])
    expect([got?.lifeStage, got?.size, got?.mainProteins, got?.ingredientsSource]).toEqual([null, null, null, null])
  })
  it.each([
    ['lifeStage', []],
    ['lifeStage', ['kitten']],
    ['lifeStage', ['all', 'adult']],
    ['size', ['small', 'small']],
    ['size', 'small'],
    ['mainProteins', ['닭', '닭']],
    ['mainProteins', ['']],
    ['ingredientsSource', { url: 'ftp://x', checkedAt: '2026-11-25' }],
    ['ingredientsSource', { url: 'https://x.com', checkedAt: '2026-13-01' }],
  ])('%s = %j 이면 뺀다', (k, v) => {
    const errors: string[] = []
    expect(parseCompareItem({ ...row, [k]: v }, errors)).toBeNull()
    expect(errors.join()).toMatch(new RegExp(k))
  })
  it('[] 원료는 「고기 · 생선 없음」으로 읽는다 (모름과 다르다)', () => {
    const errors: string[] = []
    expect(parseCompareItem({ ...row, mainProteins: [] }, errors)?.mainProteins).toEqual([])
  })
})

describe('실제 데이터 (11/25 조사)', () => {
  it('37개 모두 확인한 페이지(ingredientsSource)가 있다', () => {
    expect(COMPARE_ITEMS).toHaveLength(37)
    expect(COMPARE_ITEMS.every(i => i.ingredientsSource && /^\d{4}-\d{2}-\d{2}$/.test(i.ingredientsSource.checkedAt))).toBe(true)
  })
  it('사료에는 고를 원료 칩이 있다', () => {
    expect(proteinOptions(COMPARE_ITEMS, 'feed').length).toBeGreaterThan(0)
  })
})
