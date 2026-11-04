// 공용 foods 에서 이름 앞부분으로 사료·간식 찾기 (사람 음식은 뺀다). 기록 화면과 같은 방식 — 2글자 이상, 0.3초 쉬었다가.
import { useEffect, useState } from 'react'
import { collection, getDocs, query, where } from 'firebase/firestore'
import { foodKeyRange, type Food } from '@shared'
import { db } from '../firebase'
import { friendlyError } from './errors'

export type FoundFood = Food & { id: string }

export function useFoodSearch(search: string) {
  const [state, setState] = useState<{ results: FoundFood[]; searched: boolean; searching: boolean; error: string }>({ results: [], searched: false, searching: false, error: '' })
  useEffect(() => {
    let active = true
    const range = foodKeyRange(search)
    setState({ results: [], searched: false, searching: Boolean(range), error: '' })
    if (!range) return
    const timer = window.setTimeout(async () => {
      try {
        const snap = await getDocs(query(collection(db, 'foods'), where('nameKey', '>=', range.lo), where('nameKey', '<=', range.hi)))
        if (active) setState({ results: snap.docs.map(item => ({ ...item.data() as Food, id: item.id })).filter(item => item.kind !== 'human'), searched: true, searching: false, error: '' })
      } catch (e) { if (active) setState({ results: [], searched: false, searching: false, error: friendlyError(e) }) }
    }, 300)
    return () => { active = false; window.clearTimeout(timer) }
  }, [search])
  return state
}
