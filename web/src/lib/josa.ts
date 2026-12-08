// 이름 뒤에 붙는 말 고르기 (2026-12-04 — 「관리자는 보호자이에요」가 나왔다)
// 마지막 글자에 받침이 있으면 「이에요」, 없으면 「예요」. 한글이 아니면(영문 · 숫자 · 기호) 「이에요」로 둔다

/** 마지막 글자에 받침이 있나 — 한글 음절이 아니면 null */
export function hasFinalConsonant(word: string): boolean | null {
  const last = word.trim().at(-1)
  if (!last) return null
  const code = last.charCodeAt(0)
  if (code < 0xac00 || code > 0xd7a3) return null
  return (code - 0xac00) % 28 !== 0
}

/** 「○○이에요 / ○○예요」의 뒤쪽 */
export function copula(word: string): '이에요' | '예요' {
  return hasFinalConsonant(word) === false ? '예요' : '이에요'
}

/** 「○○은 / ○○는」 — 한글이 아니면(영문 · 숫자 · 기호) 「는」으로 둔다 */
export function topic(word: string): '은' | '는' {
  return hasFinalConsonant(word) ? '은' : '는'
}
