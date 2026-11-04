// 내 음식 설정 — 「자주 주는 것」(users/{uid}.frequentFoodIds) 과 「내 목록에서 숨기기」(users/{uid}.hiddenFoodIds).
// 둘 다 사람마다 다른 값이라 공용 foods 가 아니라 내 users 문서에 둔다. 규칙: users 는 본인만 쓴다.
import { useEffect, useState } from 'react'
import { arrayRemove, arrayUnion, doc, onSnapshot, setDoc } from 'firebase/firestore'
import type { Food } from '@shared'
import { db } from '../firebase'
import { useAuth } from './auth'
import { friendlyError } from './errors'
import { idList } from './hiddenFoods'

export type SavedFood = Food & { id: string }

type State = { uid: string; ids: string[]; hiddenIds: string[]; foods: SavedFood[]; loading: boolean; error: string }

// 자주 주는 것은 급여 횟수와 무관하게 사용자가 직접 고른 목록이다.
export function useSavedFoods() {
  const { user } = useAuth()
  const uid = user?.uid
  const [state, setState] = useState<State | null>(null)
  useEffect(() => {
    if (!uid) return
    let stops: (() => void)[] = []
    const stop = onSnapshot(doc(db, 'users', uid), profile => {
      stops.forEach(unsubscribe => unsubscribe())
      const hiddenIds = idList(profile.data()?.hiddenFoodIds)
      // 숨긴 음식은 자주 주는 것에도 안 보인다 (숨길 때 같이 빼지만, 예전 값이 남아 있을 수 있어서 한 번 더 거른다)
      const ids = idList(profile.data()?.frequentFoodIds).filter(id => !hiddenIds.includes(id))
      const found = new Map<string, SavedFood>()
      const waiting = new Set(ids)
      const publish = (error = '') => setState({ uid, ids, hiddenIds, foods: ids.flatMap(id => found.has(id) ? [found.get(id)!] : []), loading: waiting.size > 0, error })
      publish()
      stops = ids.map(id => onSnapshot(doc(db, 'foods', id), snap => {
        waiting.delete(id)
        if (snap.exists()) found.set(id, { ...snap.data() as Food, id })
        else found.delete(id)
        publish()
      }, e => { waiting.delete(id); publish(friendlyError(e)) }))
    }, e => setState({ uid, ids: [], hiddenIds: [], foods: [], loading: false, error: friendlyError(e) }))
    return () => { stop(); stops.forEach(unsubscribe => unsubscribe()) }
  }, [uid])
  const current = state?.uid === uid ? state : null
  return { ids: current?.ids ?? [], hiddenIds: current?.hiddenIds ?? [], foods: current?.foods ?? [], loading: Boolean(uid) && (!current || current.loading), error: current?.error ?? '' }
}

export function setSavedFood(uid: string, foodId: string, saved: boolean) {
  return setDoc(doc(db, 'users', uid), { frequentFoodIds: saved ? arrayUnion(foodId) : arrayRemove(foodId) }, { merge: true })
}

/** 내 목록에서 숨기기 / 다시 보이기. 숨기면 자주 주는 것에서도 뺀다. 공용 foods 문서는 건드리지 않는다 */
export function setHiddenFood(uid: string, foodId: string, hidden: boolean) {
  return setDoc(doc(db, 'users', uid), hidden
    ? { hiddenFoodIds: arrayUnion(foodId), frequentFoodIds: arrayRemove(foodId) }
    : { hiddenFoodIds: arrayRemove(foodId) }, { merge: true })
}
