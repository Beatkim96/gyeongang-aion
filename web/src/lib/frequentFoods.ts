// 「자주 주는 것」 고르기 — 최근 기록에서 많이 준 사료·간식 순서대로. 순수 함수라 시험하기 쉽다.
export type FrequentItem = {
  foodId: string
  amountG: number
  /** 기록 시각(ms). 같은 횟수일 때 누가 앞인지, 그리고 「가장 최근 양」을 정하는 데 쓴다 */
  atMs: number
  cancelled?: boolean
  /** 「개」로 적은 기록이면 그 개수 (2026-10-27 기능 2차 D) */
  pieces?: number
  /** 「숟가락」으로 적은 기록이면 그 숟가락 수 (2026-11-16 인터뷰 근거 기능 2) */
  scoops?: number
  /** 제품 문서의 kind. 사람 음식은 빠른 기록에 넣지 않는다 (위험 식품이 한 번에 눌리지 않게) */
  kind: 'feed' | 'treat' | 'human'
}
export type Frequent = { foodId: string; amountG: number }

export function pickFrequent(items: FrequentItem[], max = 4): Frequent[] {
  // 최근 것이 앞으로 — 처음 만난 기록이 그 제품의 가장 최근 양이다
  const recent = items.filter(i => !i.cancelled && i.kind !== 'human').sort((a, b) => b.atMs - a.atMs)
  const stats = new Map<string, { count: number; amountG: number; order: number }>()
  recent.forEach((item, order) => {
    const found = stats.get(item.foodId)
    if (found) found.count += 1
    else stats.set(item.foodId, { count: 1, amountG: item.amountG, order })
  })
  // 많이 준 순서, 같으면 더 최근에 준 것이 앞 (order 가 작을수록 최근)
  return [...stats.entries()]
    .sort(([, a], [, b]) => b.count - a.count || a.order - b.order)
    .slice(0, max)
    .map(([foodId, s]) => ({ foodId, amountG: s.amountG }))
}

/** 제품마다 이 강아지에게 마지막으로 준 양 (취소한 기록은 빼고). 사람 음식도 포함 — 직접 고른 사람 음식에도 양을 채운다 */
export function lastAmounts(items: FrequentItem[]): Map<string, number> {
  const out = new Map<string, number>()
  for (const item of [...items].filter(i => !i.cancelled).sort((a, b) => b.atMs - a.atMs)) {
    if (!out.has(item.foodId)) out.set(item.foodId, item.amountG)
  }
  return out
}

/** 제품마다 마지막 기록(취소 제외)이 「개」로 적혔으면 그 개수. 마지막이 g 이면 넣지 않는다 — 버튼이 「3개」로 보일지 정한다 */
export function lastPieces(items: FrequentItem[], unit: 'pieces' | 'scoops' = 'pieces'): Map<string, number> {
  const out = new Map<string, number>()
  const seen = new Set<string>()
  for (const item of [...items].filter(i => !i.cancelled).sort((a, b) => b.atMs - a.atMs)) {
    if (seen.has(item.foodId)) continue
    seen.add(item.foodId)
    const n = item[unit]
    if (n != null) out.set(item.foodId, n)
  }
  return out
}
/** 마지막 기록이 「숟가락」이면 그 숟가락 수 (2026-11-16 인터뷰 근거 기능 2) — lastPieces 와 같은 규칙 */
export const lastScoops = (items: FrequentItem[]) => lastPieces(items, 'scoops')

export type FrequentButton = { foodId: string; amountG: number | null; pinned: boolean }

/**
 * 「자주 주는 것」 버튼 고르기 (2026-10-17 진기 결정 — 직접 고른 것과 자동을 섞는다)
 * ① 직접 고른 것(pinned) 이 맨 앞, 그 뒤에 자동(최근 많이 준 것) — 같은 제품은 한 번만, 합쳐서 최대 max 개
 * ② 양은 그 제품을 마지막으로 준 양. 준 적이 없으면 null (기록 화면에서 빈 칸)
 * ③ 숨긴 제품은 둘 다에서 뺀다. 사람 음식은 자동에 안 들어온다 (pickFrequent 가 이미 뺀다)
 */
export function mergeFrequent(pinnedIds: readonly string[], auto: Frequent[], last: Map<string, number>, hiddenIds: readonly string[] = [], max = 4): FrequentButton[] {
  const hidden = new Set(hiddenIds)
  const out: FrequentButton[] = []
  const seen = new Set<string>()
  const add = (foodId: string, pinned: boolean) => {
    if (out.length >= max || seen.has(foodId) || hidden.has(foodId)) return
    seen.add(foodId)
    out.push({ foodId, amountG: last.get(foodId) ?? null, pinned })
  }
  pinnedIds.forEach(id => add(id, true))
  auto.forEach(f => add(f.foodId, false))
  return out
}
