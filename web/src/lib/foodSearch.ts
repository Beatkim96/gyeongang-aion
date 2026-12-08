// 공용 foods 에서 이름으로 사료·간식 찾기 (사람 음식은 뺀다). 기록 화면 · 하루 양 · 병원 양 고르기가 같이 쓴다 — 2글자 이상, 0.3초 쉬었다가.
// 두 갈래를 합친다 (2026-11-25):
//   ① nameKey 앞부분 — 이름 첫머리부터 친 검색 (예전 방식. nameTokens 가 없는 옛 문서도 이걸로 잡힌다)
//   ② nameTokens array-contains — 이름 중간 낱말(「덴티」)로 친 검색
// ①을 앞에, ②에서 새로 나온 것만 뒤에 붙인다.
import { useEffect, useState } from 'react'
import { collection, getDocs, limit, query, where } from 'firebase/firestore'
import { foodKeyRange, foodTokenQuery, mergeById, type Food } from '@shared'
import { db } from '../firebase'
import { friendlyError } from './errors'

export type FoundFood = Food & { id: string }

/** ② 쪽 최대 개수 — 「어덜트」처럼 흔한 낱말이 수백 개를 끌어오지 않게 */
const TOKEN_LIMIT = 30

/** 검색어로 찾기. 2글자 미만이면 빈 목록 */
export async function searchFoods(search: string): Promise<FoundFood[]> {
  const range = foodKeyRange(search)
  if (!range) return []
  const token = foodTokenQuery(search)
  const foods = collection(db, 'foods')
  const [byPrefix, byToken] = await Promise.all([
    getDocs(query(foods, where('nameKey', '>=', range.lo), where('nameKey', '<=', range.hi))),
    token ? getDocs(query(foods, where('nameTokens', 'array-contains', token), limit(TOKEN_LIMIT))) : Promise.resolve(null),
  ])
  const rows = (snap: typeof byPrefix | null) => snap ? snap.docs.map(item => ({ ...item.data() as Food, id: item.id })) : []
  return mergeById(rows(byPrefix), rows(byToken)).filter(item => item.kind !== 'human')
}

export function useFoodSearch(search: string) {
  const [state, setState] = useState<{ results: FoundFood[]; searched: boolean; searching: boolean; error: string }>({ results: [], searched: false, searching: false, error: '' })
  useEffect(() => {
    let active = true
    const range = foodKeyRange(search)
    setState({ results: [], searched: false, searching: Boolean(range), error: '' })
    if (!range) return
    const timer = window.setTimeout(async () => {
      try {
        const results = await searchFoods(search)
        if (active) setState({ results, searched: true, searching: false, error: '' })
      } catch (e) { if (active) setState({ results: [], searched: false, searching: false, error: friendlyError(e) }) }
    }, 300)
    return () => { active = false; window.clearTimeout(timer) }
  }, [search])
  return state
}
