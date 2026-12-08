// 하루 기준 열량 — 병원에서 받은 양이 있으면 그 양의 열량, 없으면(또는 그 제품 열량을 모르면) 권장 열량.
// 2026-11-16 인터뷰 근거 기능 1 · 진기 결정: 병원 양을 적어 두면 자동으로 기준이 바뀐다. 「계산 근거 보기」에는 권장 열량도 남긴다.
import { useEffect, useState } from 'react'
import { doc, getDoc } from 'firebase/firestore'
import { dailyKcalDetail, vetPlanKcal } from '@shared/nutrition'
import type { Dog, Food } from '@shared/types'
import { db } from '../firebase'

export type DailyBase = {
  kcal: number
  /** 'vet' = 병원 양 · 'recommended' = 권장 열량 */
  source: 'vet' | 'recommended'
  /** 권장 열량 (병원 양을 쓸 때도 비교용으로) */
  recommended: number
  /** 병원 양이 적혀 있으면 그 내용 — 제품 열량을 몰라 기준으로 못 쓴 경우도 여기 남는다 */
  vet?: { foodId: string; amountG: number; productName: string; kcal: number | null; estimated: boolean }
}

type VetFood = Pick<Food, 'productName' | 'kcalPerKg' | 'kcalEstimated'>

/** 순수 계산 — 시험용 */
export function dailyBase(dog: Pick<Dog, 'birthYm' | 'weightKg' | 'neutered' | 'walkMinPerDay' | 'expectedAdultKg' | 'vetPlan'>, food: VetFood | null | undefined): DailyBase {
  const recommended = dailyKcalDetail(dog).kcal
  const plan = dog.vetPlan
  if (!plan || !food) return { kcal: recommended, source: 'recommended', recommended }
  const kcal = vetPlanKcal(plan.amountG, food)
  const vet = { foodId: plan.foodId, amountG: plan.amountG, productName: food.productName, kcal, estimated: !(food.kcalPerKg != null && food.kcalPerKg > 0) }
  return kcal == null ? { kcal: recommended, source: 'recommended', recommended, vet } : { kcal, source: 'vet', recommended, vet }
}

/** 병원 양 제품을 한 번 읽어 기준을 돌려준다. 읽는 중·실패하면 권장 열량 (화면이 멈추지 않게) */
export function useDailyBase(dog: (Parameters<typeof dailyBase>[0]) | null | undefined): DailyBase | null {
  const foodId = dog?.vetPlan?.foodId
  const [food, setFood] = useState<{ id: string; data: VetFood | null } | null>(null)
  useEffect(() => {
    if (!foodId) return
    let active = true
    getDoc(doc(db, 'foods', foodId))
      .then(snap => { if (active) setFood({ id: foodId, data: snap.exists() ? snap.data() as Food : null }) })
      .catch(e => { console.error('병원 양 제품을 읽지 못했어요', e); if (active) setFood({ id: foodId, data: null }) })
    return () => { active = false }
  }, [foodId])
  if (!dog) return null
  return dailyBase(dog, foodId && food?.id === foodId ? food.data : null)
}
