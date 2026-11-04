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
