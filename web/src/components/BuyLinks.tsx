// 구매처 제휴 링크 (A7, 2026-11-27) — 비교 화면(/foods/compare) 제품 줄에만 쓴다.
// 🔴 CLAUDE.md 제휴 링크 조건: 「광고」 표기 · 플랫폼이 요구하는 고지 문구 · 정렬 · 강조 영향 0 · 모든 제품 같은 모양.
//    건강 정보 · 증상 · 위험 식품 · 성분 설명 화면에는 넣지 않는다 (효과 문장 옆 제휴 링크 금지 — 표시광고법).
//    클릭을 세거나 저장하지 않는다 (넣으면 개인정보처리방침을 같이 고쳐야 함).
// 고지 문구 · 이름: lib/buyLinks.ts (근거 docs/research/2026-11-27_제휴링크_정책.md)
import { buyLinksOf, buyPlatformsIn, type CompareItem } from '@shared/compare'
import { BUY_DISCLOSURE, BUY_LABEL } from '../lib/buyLinks'

/** 목록 맨 위 고지 — 지금 보이는 제품 중 링크가 있는 플랫폼 것만. 하나도 없으면 아무것도 안 그린다 */
export function BuyDisclosure({ items }: { items: readonly Pick<CompareItem, 'buy'>[] }) {
  const platforms = buyPlatformsIn(items)
  if (platforms.length === 0) return null
  return <div className="buy-disclosure small" role="note" aria-label="광고 안내">
    {platforms.map(p => <p key={p}><span className="buy-ad">광고</span> {BUY_DISCLOSURE[p]}</p>)}
    <p className="muted">구매처 링크는 순서와 고르기에 쓰지 않아요. 링크가 있든 없든 같은 기준으로 줄 세워요.</p>
  </div>
}

/** 제품 한 줄의 「구매처」 버튼 줄 — 링크가 없으면 아무것도 안 그린다. 모든 제품이 같은 순서 · 같은 모양 */
export function BuyRow({ item }: { item: Pick<CompareItem, 'buy' | 'productName'> }) {
  const links = buyLinksOf(item)
  if (links.length === 0) return null
  return <p className="buy-row small">
    <span className="buy-ad">광고</span> <span className="muted">구매처</span>
    {links.map(({ platform, url }) => <a key={platform} className="buy-link" href={url} target="_blank" rel="sponsored noopener noreferrer"
      aria-label={`${item.productName} ${BUY_LABEL[platform]}에서 보기 (광고 · 새 창)`}>{BUY_LABEL[platform]}</a>)}
  </p>
}
