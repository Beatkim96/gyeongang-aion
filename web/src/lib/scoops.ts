// 숟가락 단위 (2026-11-16 인터뷰 근거 기능 2) — dogs/{dogId}/scoops/{foodId} = { grams, by, at }.
// 숟가락은 집마다 달라서 공용 foods 가 아니라 강아지(= 가족) 아래에 둔다. 가족 누구나 다시 잴 수 있다(덮어쓰기). 규칙: 0.1~500 g.
import { useEffect, useState } from 'react'
import { doc, getDoc, serverTimestamp, setDoc } from 'firebase/firestore'
import { db } from '../firebase'

export const SCOOP_MIN = 0.1
export const SCOOP_MAX = 500
export const validScoopGrams = (g: number) => Number.isFinite(g) && g >= SCOOP_MIN && g <= SCOOP_MAX

/** 숟가락 수(또는 개수) × 1회 무게 → g. 2 × 12.3 이 24.600000000000001 이 되지 않게 소수 둘째 자리로 */
export const unitsToGrams = (count: number, perUnit: number) => Math.round(count * perUnit * 100) / 100
/** g → 숟가락 수(또는 개수), 소수 첫째 자리 — 단위를 바꿀 때 적어 둔 숫자를 남기려고 */
export const gramsToUnits = (grams: number, perUnit: number) => Math.round(grams / perUnit * 10) / 10

/** 그 강아지·제품의 숟가락 1회 무게. grams: 숫자 = 있음 · null = 없음 · undefined = 읽는 중 */
export function useScoop(dogId: string, foodId: string | null | undefined) {
  const [state, setState] = useState<{ key: string; grams: number | null } | null>(null)
  const key = dogId && foodId ? `${dogId}/${foodId}` : ''
  useEffect(() => {
    if (!key) return
    let active = true
    getDoc(doc(db, 'dogs', dogId, 'scoops', foodId!))
      .then(snap => { if (active) setState({ key, grams: snap.exists() && typeof snap.data().grams === 'number' ? snap.data().grams : null }) })
      .catch(e => { console.error('숟가락 무게를 읽지 못했어요', e); if (active) setState({ key, grams: null }) })
    return () => { active = false }
  }, [key])
  // 강아지를 아직 못 읽었으면(dogId 빈 값) 「없음」이 아니라 「읽는 중」 — 없음으로 주면 「2숟가락」으로 온 기록이 g 으로 되돌아갔다 (2026-11-29)
  const grams = !foodId ? null : !key ? undefined : state?.key === key ? state.grams : undefined
  async function save(next: number, uid: string) {
    if (!key || !validScoopGrams(next)) throw new Error(`숟가락 무게는 ${SCOOP_MIN}~${SCOOP_MAX} g 이에요.`)
    await setDoc(doc(db, 'dogs', dogId, 'scoops', foodId!), { grams: next, by: uid, at: serverTimestamp() })
    setState({ key, grams: next })
  }
  return { grams, save }
}
