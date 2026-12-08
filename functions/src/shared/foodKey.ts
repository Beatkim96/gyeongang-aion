// 「같은 제품」 판단 키 — 한 번 읽은 제품을 다시 AI 돌리지 않고 재사용하기 위한 것 (2026-10-05, 스펙 3절 「foods 는 공용·재사용」)
//
// 왜 키가 필요한가: AI 가 같은 봉투를 읽어도 제품명이 「웰츠 독 어덜트」 / 「Wealtz 독 어덜트 (2.1kg)」 처럼 조금씩 다르다.
// 문자열 그대로 비교하면 거의 안 겹친다. 그래서 대소문자·공백·기호를 다 걷어낸 키로 비교한다.
//
// 🔴 규칙이 단순한 이유: Firestore 규칙(firestore.rules)에서도 똑같이 계산해 검사한다. 규칙 언어는 lower()·replace() 정도만 있어서
//    여기 로직이 복잡해지면 규칙과 어긋난다. 바꾸면 firestore.rules 의 foodKey() 도 같이 바꿀 것.
//
// 안 한 것(의도적): 용량(2kg) 떼기, 괄호 안 떼기, 오타 허용. 키가 달라도 nameKey 앞부분 검색(prefix)으로 후보가 뜨고
// 최종 선택은 사용자가 하므로, 완벽히 같을 필요는 없다.

/** 제품명 → 비교용 키. 영문 소문자·숫자·한글만 남긴다. 빈 문자열이면 키 없음 */
export function foodNameKey(productName: string | null | undefined): string {
  if (!productName) return "";
  return productName.toLowerCase().replace(/[^a-z0-9가-힣]/g, "");
}

/** nameKey 로 앞부분 검색할 때 쓰는 범위 — where("nameKey", ">=", lo).where("nameKey", "<=", hi) */
export function foodKeyRange(query: string): { lo: string; hi: string } | null {
  const lo = foodNameKey(query);
  if (lo.length < 2) return null; // 한 글자로는 후보가 너무 많다
  return { lo, hi: lo + "" };
}

// ── 낱말 검색용 칸 nameTokens (2026-11-25 진기 승인) ──────────────────────────────
// 왜: 공식 제품 이름 앞에 브랜드를 붙여서(「로얄캐닌 덴티 …」) nameKey 앞부분 검색으로는 「덴티」 같은 라인명이 안 잡혔다.
// 어떻게: 제품명·브랜드를 낱말로 나누고, 「그 낱말부터 끝까지 붙인 키」의 앞부분(2~12글자)을 전부 넣어 둔다.
//   → 「덴티」「덴티스몰」(=「덴티 스몰」)「스몰」처럼 낱말 경계에서 시작하는 검색어면 array-contains 한 번으로 잡힌다.
//   중간 글자(「티스」)는 일부러 안 넣었다 — 개수가 너무 많아지고, 엉뚱한 결과가 섞인다.
// 🔴 규칙 언어로는 이 계산을 다시 못 한다(반복문이 없다). firestore.rules 는 「문자열 목록 · 최대 NAME_TOKENS_MAX 개」만 본다.

/** 앞부분 하나의 최대 길이 — 이보다 긴 검색어는 nameKey 앞부분 검색으로만 찾는다 */
export const NAME_TOKEN_MAX_LEN = 12;
/** 한 제품의 최대 개수 — firestore.rules validFood 와 같은 숫자 */
export const NAME_TOKENS_MAX = 200;

/** 이름 → 낱말 목록. 공백·기호에서 끊고, 한글과 영문·숫자가 붙은 곳(「독adult」)에서도 끊는다 */
function nameWords(text: string | null | undefined): string[] {
  if (!text) return [];
  return text.toLowerCase()
    .replace(/([가-힣])([a-z0-9])/g, "$1 $2").replace(/([a-z0-9])([가-힣])/g, "$1 $2")
    .split(/[^a-z0-9가-힣]+/).filter(Boolean);
}

/** 제품명 + 브랜드 → nameTokens. 짧은 앞부분부터 채워서, 개수 제한에 걸려도 낱말마다 짧은 검색은 남는다 */
export function foodNameTokens(productName: string | null | undefined, brand?: string | null): string[] {
  // 낱말 i 부터 끝까지 붙인 키들 (제품명·브랜드 따로 — 둘을 이어 붙인 검색어는 nameKey 쪽이 맡는다)
  const tails: string[] = [];
  for (const words of [nameWords(productName), nameWords(brand)]) {
    for (let i = 0; i < words.length; i++) tails.push(words.slice(i).join(""));
  }
  const out = new Set<string>();
  for (let len = 2; len <= NAME_TOKEN_MAX_LEN; len++) {
    for (const tail of tails) {
      if (tail.length < len) continue;
      out.add(tail.slice(0, len));
      if (out.size >= NAME_TOKENS_MAX) return [...out];
    }
  }
  return [...out];
}

/** 검색어 → nameTokens 에서 찾을 값. 2글자 미만이거나 너무 길면 null (그땐 nameKey 앞부분 검색만) */
export function foodTokenQuery(query: string): string | null {
  const key = foodNameKey(query);
  return key.length >= 2 && key.length <= NAME_TOKEN_MAX_LEN ? key : null;
}

/** 두 검색 결과 합치기 — 앞 목록 순서 그대로, 뒤 목록에서 처음 보는 id 만 덧붙인다 */
export function mergeById<T extends { id: string }>(first: readonly T[], second: readonly T[]): T[] {
  const seen = new Set(first.map((item) => item.id));
  return [...first, ...second.filter((item) => !seen.has(item.id) && (seen.add(item.id), true))];
}
