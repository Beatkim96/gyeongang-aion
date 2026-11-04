// 조건으로 찾기 (2026-10-27 기능 2차 2-b) — 순수 함수라 시험하기 쉽다.
// 🔴 이름순만. 「좋은 순」으로 줄 세우지 않는다 (추천이 된다). 사람 음식과 내가 숨긴 제품은 뺀다.
import type { Food } from '@shared/types'

export type FindKind = 'all' | 'feed' | 'treat'
export type FindCond = { kind: FindKind; minProtein: number | null; maxFat: number | null; kcalOnly: boolean }
type Findable = Pick<Food, 'kind' | 'productName' | 'crudeProtein' | 'crudeFat' | 'kcalPerKg' | 'kcalEstimated'> & { id: string }

export function findFoods<T extends Findable>(foods: readonly T[], cond: FindCond, hiddenIds: readonly string[] = []): T[] {
  const hidden = new Set(hiddenIds)
  return foods
    .filter(f => f.kind !== 'human' && !hidden.has(f.id))
    .filter(f => cond.kind === 'all' || f.kind === cond.kind)
    // 숫자 조건을 걸었으면 그 숫자가 없는 제품은 뺀다 (모르는 걸 조건에 맞는다고 보여주지 않는다)
    .filter(f => cond.minProtein == null || (typeof f.crudeProtein === 'number' && f.crudeProtein >= cond.minProtein))
    .filter(f => cond.maxFat == null || (typeof f.crudeFat === 'number' && f.crudeFat <= cond.maxFat))
    .filter(f => !cond.kcalOnly || (f.kcalPerKg ?? f.kcalEstimated) != null)
    .sort((a, b) => a.productName.localeCompare(b.productName, 'ko') || a.id.localeCompare(b.id))
}
