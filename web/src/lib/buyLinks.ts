// 구매처 제휴 링크 글자 (A7, 2026-11-27) — 화면은 components/BuyLinks.tsx. 근거 docs/research/2026-11-27_제휴링크_정책.md
import type { BuyPlatform } from '@shared/compare'

export const BUY_LABEL: Record<BuyPlatform, string> = { coupang: '쿠팡', naver: '네이버' }

/** 플랫폼이 요구하는 고지 문구. 쿠팡은 파트너스 대시보드 안내 원문 그대로 (「아래 문구를 반드시 기재해 주세요」).
 *  네이버는 공식 원문을 못 찾아 공정위 심사지침(확정적 표현 · 조건부 표현 금지)에 맞춰 같은 꼴로 쓴 문장 — 가입 뒤 공식 안내로 바꾼다 */
export const BUY_DISCLOSURE: Record<BuyPlatform, string> = {
  coupang: '이 포스팅은 쿠팡 파트너스 활동의 일환으로, 이에 따른 일정액의 수수료를 제공받습니다.',
  naver: '이 포스팅은 네이버 쇼핑 커넥트 활동의 일환으로, 판매 발생 시 수수료를 제공받습니다.',
}
