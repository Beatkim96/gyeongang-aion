// 구매처 제휴 링크 (A7, 2026-11-27) — 링크 없으면 안 보임 · 「광고」 · rel=sponsored · 모든 제품 같은 모양 · 정렬 영향 0
// 🔴 시험 값은 가짜 주소 (진짜 파트너 링크 아님)
import { describe, expect, it } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { COMPARE_ITEMS, sortCompare, type CompareItem, type CompareSort } from '@shared/compare'
import { BuyDisclosure, BuyRow } from './BuyLinks'
import { BUY_DISCLOSURE } from '../lib/buyLinks'

const C = 'https://link.coupang.com/a/TEST01'
const N = 'https://naver.me/TEST02'
const one = (buy: CompareItem['buy'], productName = '사료 가') => ({ buy, productName })

describe('BuyRow', () => {
  it('링크가 없으면 아무것도 안 그린다', () => {
    expect(renderToStaticMarkup(<BuyRow item={one(null)} />)).toBe('')
  })
  it('「광고」 · 새 창 · rel=sponsored noopener noreferrer', () => {
    const html = renderToStaticMarkup(<BuyRow item={one({ coupang: C, naver: N })} />)
    expect(html).toContain('광고')
    expect(html.match(/rel="sponsored noopener noreferrer"/g)).toHaveLength(2)
    expect(html.match(/target="_blank"/g)).toHaveLength(2)
    expect(html.indexOf('쿠팡')).toBeLessThan(html.indexOf('네이버')) // 순서 고정
  })
  it('모든 제품 같은 모양 — 이름 · 주소만 다르다', () => {
    const shape = (h: string) => h.replace(/href="[^"]*"/g, '').replace(/aria-label="[^"]*"/g, '')
    expect(shape(renderToStaticMarkup(<BuyRow item={one({ coupang: C }, '가')} />)))
      .toBe(shape(renderToStaticMarkup(<BuyRow item={one({ coupang: 'https://link.coupang.com/a/OTHER' }, '나나나')} />)))
  })
})

describe('BuyDisclosure', () => {
  it('링크 있는 제품이 없으면 안 그린다', () => {
    expect(renderToStaticMarkup(<BuyDisclosure items={[one(null), one(null)]} />)).toBe('')
  })
  it('있는 플랫폼의 고지 문구만', () => {
    const html = renderToStaticMarkup(<BuyDisclosure items={[one(null), one({ coupang: C })]} />)
    expect(html).toContain(BUY_DISCLOSURE.coupang)
    expect(html).not.toContain(BUY_DISCLOSURE.naver)
  })
  it('고지 문구는 확정적 표현 — 「받을 수 있」 같은 조건부 표현 금지 (공정위 심사지침)', () => {
    for (const t of Object.values(BUY_DISCLOSURE)) { expect(t).toMatch(/제공받습니다/); expect(t).not.toMatch(/수 있/) }
  })
})

describe('정렬 영향 0', () => {
  it('지금 데이터에 링크를 붙여도 순서가 같다', () => {
    const withBuy = COMPARE_ITEMS.map((i, n) => ({ ...i, buy: n % 2 ? { coupang: C } : null }))
    const noBuy = COMPARE_ITEMS.map(i => ({ ...i, buy: null }))
    for (const by of ['popularity', 'pricePer1000kcal', 'pricePerKg', 'crudeProtein', 'crudeFat'] as CompareSort[]) for (const kind of ['feed', 'treat'] as const) {
      expect(sortCompare(withBuy, kind, by).map(i => i.id)).toEqual(sortCompare(noBuy, kind, by).map(i => i.id))
    }
  })
})
