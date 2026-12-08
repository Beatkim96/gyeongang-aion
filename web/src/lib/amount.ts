// 기록 양 칸 (2026-11-29 점검 B9) — 「1,5」를 type=number 칸에 치면 크롬이 쉼표를 조용히 빼서 15 g 으로 저장됐다.
// 그래서 글자 칸(inputMode=decimal) + 여기서 읽는다: 쉼표 하나는 소수점으로, 숫자·점 말고 다른 글자(-, e, 공백 사이 글자)는 숫자가 아님(NaN)
export function parseAmount(raw: string): number {
  const t = raw.trim().replace(',', '.')
  if (t === '' || t === '.' || !/^\d*\.?\d*$/.test(t)) return NaN
  return Number(t)
}
/** 기록 한 줄의 최소 무게 — 0.04 g 같은 값은 입력 실수다 */
export const MIN_GRAMS = 0.1
