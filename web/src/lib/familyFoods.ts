// 「가족과 같이 쓰는 음식」 (2026-11-26 점검 B2 · 10/18 점검 M3).
// 음식 관리는 내가 등록한 음식(createdBy == 나)만 보여서, 가족이 등록한 사료를 매일 줘도 「자주 주는 것」에 고정할 길이 없었다.
// → 내 강아지들에게 최근 준 음식 · 자동 급여 · 병원 하루 양 제품 · 이미 고정한 것 중 내가 등록하지 않은 것을 따로 모아 보여 준다.
// 공용 foods 는 누구나 읽을 수 있고, 고정은 내 users 문서에만 적으니(savedFoods.ts) 규칙은 바꿀 필요가 없다.
import { useEffect, useState } from 'react'
import { collection, doc, getDoc, getDocs, limit, orderBy, query, where } from 'firebase/firestore'
import type { FeedRecord, Food } from '@shared/types'
import { db } from '../firebase'
import type { OwnedDog } from './dogs'

/** 최근 며칠 기록을 볼지 · 강아지마다 기록 몇 개까지 — 자주 주는 것(14일 · 60개)보다 조금 넓게 */
export const FAMILY_DAYS = 30
const PER_DOG = 100

/**
 * 보여 줄 제품 id 순서 — 고정한 것 → 자동 급여·병원 양 → 최근 준 것(최근 순). 같은 id 는 한 번, 내가 등록한 것은 뺀다
 * (그건 위 「내가 등록한 음식」 목록에 이미 있다). 순수 함수라 시험하기 쉽다.
 */
export function familyFoodIds(input: { saved: readonly string[]; planned: readonly string[]; recent: readonly string[]; mine: ReadonlySet<string> }): string[] {
  const out: string[] = []
  const seen = new Set<string>()
  for (const id of [...input.saved, ...input.planned, ...input.recent]) {
    if (!id || seen.has(id) || input.mine.has(id)) continue
    seen.add(id); out.push(id)
  }
  return out
}

export type FamilyFood = Food & { id: string }

/** 내 강아지들의 최근 기록 + 설정에서 제품 id 를 모아, 내가 등록하지 않은 제품 문서를 읽는다. 하나가 실패해도 나머지는 보인다 */
export function useFamilyFoods(dogs: readonly OwnedDog[], savedIds: readonly string[], mine: ReadonlySet<string> | null) {
  const [state, setState] = useState<{ foods: FamilyFood[] } | null>(null)
  const dogKey = dogs.map(d => `${d.id}:${d.dailyFeed?.foodId ?? ''}:${d.vetPlan?.foodId ?? ''}`).join(',')
  const key = `${dogKey}|${savedIds.join(',')}|${mine ? [...mine].sort().join(',') : '-'}`
  useEffect(() => {
    if (!mine) return // 내 음식 목록을 아직 못 읽었으면 기다린다 (내 것이 「가족」 쪽에 잠깐 섞이지 않게)
    let active = true
    const since = new Date(Date.now() - FAMILY_DAYS * 24 * 60 * 60 * 1000)
    ;(async () => {
      const recentByDog = await Promise.all(dogs.map(dog =>
        getDocs(query(collection(db, 'dogs', dog.id, 'records'), where('at', '>=', since), orderBy('at', 'desc'), limit(PER_DOG)))
          .then(snap => snap.docs.map(d => (d.data() as FeedRecord).foodId))
          .catch(e => { console.error('가족 음식 — 기록을 못 읽었어요', e); return [] as string[] })))
      const planned = dogs.flatMap(d => [d.dailyFeed?.foodId, d.vetPlan?.foodId].filter((id): id is string => Boolean(id)))
      const ids = familyFoodIds({ saved: savedIds, planned, recent: recentByDog.flat(), mine })
      const docs = await Promise.all(ids.map(id => getDoc(doc(db, 'foods', id)).then(s => s.exists() ? { ...s.data() as Food, id } : null).catch(() => null)))
      if (active) setState({ foods: docs.filter((f): f is FamilyFood => f !== null) })
    })()
    return () => { active = false }
  }, [key]) // key 가 dogs · savedIds · mine 을 모두 담는다
  // 다시 읽는 동안엔 지난 목록을 그대로 둔다 — 하트를 누를 때마다 목록이 사라졌다 나타나지 않게
  return state ? state.foods : null
}
