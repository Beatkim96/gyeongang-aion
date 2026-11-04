// 남은 열량 안의 간식 (2026-10-27 기능 2차 2-a) — 순수 함수라 시험하기 쉽다.
// 「남은 열량을 이 간식 하나로 채우면 몇 g · 몇 개」 계산값일 뿐 권하는 말이 아니다. 화면 문구에 「주세요」「추천」 없음.
// 대상: 자주 주는 것 버튼 순서 그대로, 간식(kind=treat) 이면서 열량을 아는 것만, 최대 3개.
import type { Food } from '@shared/types'

export type TreatFit = { foodId: string; name: string; grams: number; pieces: number | null; estimated: boolean }

/** 1개 이상이면 정수, 1개 미만이면 소수 첫째 자리 (0개로 보이지 않게) */
const roundPieces = (n: number) => n >= 1 ? Math.round(n) : Math.round(n * 10) / 10

export function treatFits(remainingKcal: number, foodIds: readonly string[], foods: ReadonlyMap<string, Pick<Food, 'kind' | 'productName' | 'kcalPerKg' | 'kcalEstimated' | 'gramsPerPiece'>>, max = 3): TreatFit[] {
  if (!(remainingKcal > 0)) return []
  const out: TreatFit[] = []
  for (const foodId of foodIds) {
    if (out.length >= max) break
    const food = foods.get(foodId)
    if (!food || food.kind !== 'treat') continue
    const energy = food.kcalPerKg ?? food.kcalEstimated
    if (energy == null || !(energy > 0)) continue
    const exact = remainingKcal / energy * 1000
    const perPiece = food.gramsPerPiece
    out.push({ foodId, name: food.productName, grams: Math.round(exact), pieces: perPiece && perPiece > 0 ? roundPieces(exact / perPiece) : null, estimated: food.kcalPerKg == null })
  }
  return out
}
