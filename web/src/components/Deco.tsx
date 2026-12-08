// 장식 조각 (2026-11-04 개편, 찬보 시안) — 노란 반짝임 · 하트 · 발바닥. 전부 aria-hidden, 색은 토큰.
// 🐶 색은 강아지가 보는 계열만 (노랑·파랑) — tokens.css 참고
import type { CSSProperties } from 'react'

/** 노란 선 세 개 「✧」 — 시안에서 사료통·버튼 옆에 붙던 반짝임 */
export function Sparkle({ className = '', style }: { className?: string; style?: CSSProperties }) {
  return <svg className={`deco spark ${className}`} style={style} viewBox="0 0 40 40" fill="none" stroke="currentColor" strokeWidth="5" strokeLinecap="round" aria-hidden="true">
    <path d="M20 6v9" /><path d="M8 13l6 6" /><path d="M32 13l-6 6" />
  </svg>
}

/** 파란 하트 외곽선 */
export function Heart({ className = '', style }: { className?: string; style?: CSSProperties }) {
  return <svg className={`deco heart ${className}`} style={style} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinejoin="round" aria-hidden="true">
    <path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z" />
  </svg>
}

/** 발바닥 — 칩·제목 옆 작은 표시 */
export function Paw({ className = '' }: { className?: string }) {
  return <svg className={`deco paw ${className}`} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
    <ellipse cx="12" cy="15.5" rx="5" ry="4.2" /><circle cx="5.5" cy="10.5" r="2.2" /><circle cx="9.5" cy="6.5" r="2.2" /><circle cx="14.5" cy="6.5" r="2.2" /><circle cx="18.5" cy="10.5" r="2.2" />
  </svg>
}
