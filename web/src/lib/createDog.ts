// 강아지 만들기 + 내 목록(users.dogs)에 붙이기를 한 번에 (2026-11-29 합친 결과 검토 #5).
// 🔴 트랜잭션을 쓰는 이유: 오프라인 캐시를 켠 뒤로 addDoc 은 끊겨 있어도 대기열에 남았다가 나중에 올라간다.
//    그런데 다음 줄(목록 붙이기)은 새로고침하면 실행된 적이 없어서, 아무 목록에도 없는 강아지가 남고 또 등록하게 됐다.
//    트랜잭션은 대기열에 안 들어간다 → 서버가 둘 다 받거나, 둘 다 안 되고 바로 오류가 난다.
//    규칙(firestore.rules validDogsChange)은 getAfter 로 쓰기 뒤 상태를 봐서 한 번에 해도 통과한다
import { arrayUnion, collection, doc, onSnapshot, runTransaction, serverTimestamp } from 'firebase/firestore'
import { db } from '../firebase'

/**
 * 내 목록(users.dogs)에 그 강아지가 들어온 걸 이 화면이 알 때까지 기다린다 (길어도 waitMs).
 * 트랜잭션과 서버 함수(joinDog)는 이 기기 캐시를 바로 바꾸지 않는다. 안 기다리고 /today?dog=새강아지 로 가면
 * 「목록에 없는 주소」로 보고 첫째 강아지로 바뀌어서(TodayPage B19), 기록이 다른 강아지에 들어갈 수 있다
 */
export function waitForMyDog(uid: string, dogId: string, waitMs = 5000): Promise<void> {
  return new Promise(resolve => {
    let stop: (() => void) | null = null
    let done = false
    const finish = () => { if (done) return; done = true; clearTimeout(timer); stop?.(); resolve() }
    const timer = setTimeout(finish, waitMs)
    stop = onSnapshot(doc(db, 'users', uid), snap => {
      if ((snap.data()?.dogs as string[] | undefined)?.includes(dogId)) finish()
    }, finish)
    if (done) stop()
  })
}

export async function createDog(uid: string, data: Record<string, unknown>): Promise<string> {
  const ref = doc(collection(db, 'dogs'))
  await runTransaction(db, async tx => {
    tx.set(ref, { ...data, members: [uid], createdAt: serverTimestamp() })
    tx.update(doc(db, 'users', uid), { dogs: arrayUnion(ref.id) })
  })
  await waitForMyDog(uid, ref.id)
  return ref.id
}
