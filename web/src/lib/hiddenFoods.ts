// 「내 목록에서 숨기기」 거르기. 순수 함수라 시험하기 쉽다.
// foods 는 모두가 같이 쓰는 공용 목록이라 한 사람이 지우면 다른 사람 검색에서도 사라졌다 (2026-10-14 찬보 커밋의 「삭제」).
// 2026-10-17 진기 결정: 지우지 않고, 숨긴 사람의 users/{uid}.hiddenFoodIds 에만 적는다 → 다른 사람에게는 그대로 보인다.
export function withoutHidden<T>(items: T[], hiddenIds: readonly string[], idOf: (item: T) => string): T[] {
  if (hiddenIds.length === 0) return items
  const hidden = new Set(hiddenIds)
  return items.filter(item => !hidden.has(idOf(item)))
}

/** users 문서의 배열 칸을 안전하게 읽는다 — 없거나 모양이 틀리면 빈 배열, 같은 id 는 한 번만 */
export function idList(raw: unknown): string[] {
  return Array.isArray(raw) ? [...new Set(raw.filter((id): id is string => typeof id === 'string'))] : []
}
